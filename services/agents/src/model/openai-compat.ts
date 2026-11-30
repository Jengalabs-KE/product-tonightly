/**
 * OpenAI-compatible adapter: one provider for every host that speaks the
 * `/v1/chat/completions` shape. That covers the open-model hosts in plan/03
 * section 1a (DeepInfra, Together, Groq, Fireworks, OpenRouter, Cerebras) and
 * our own server (llama.cpp `llama-server`, vLLM, Ollama).
 *
 * Each tier has its own endpoint: base URL, model, key and price. So tier S
 * can run on one host and tier L on another, and images can go to a vision
 * model. Moving a tier to another host is a config change (decision #33).
 *
 * What it handles that hosts differ on:
 * - JSON: `response_format: json_object` by default. A host that rejects it
 *   (HTTP 400 naming response_format) is retried once without it, and that
 *   tier then stays in "prompt" mode. The JSON is still checked by the caller.
 * - Reasoning models: `<think>...</think>` blocks are removed from the reply;
 *   a separate `reasoning_content` field is ignored.
 * - Content as an array of parts is joined into one string.
 * - 429 and 5xx: retried with backoff (Retry-After honoured, capped).
 * - No key: allowed, for a local server. Keys come from the environment at
 *   run time and are never logged or stored in recordings.
 */
import {
  DEFAULT_PRICES,
  ModelError,
  estimateTokens,
  priceCall,
  type ModelProvider,
  type ModelRequest,
  type ModelResponse,
  type ModelTier,
  type TierPrice,
} from './provider.js';

export type JsonMode = 'json_object' | 'prompt';

export interface CompatEndpoint {
  /** For example "https://api.deepinfra.com/v1/openai" or "http://127.0.0.1:8080/v1". */
  baseUrl: string;
  model: string;
  /** Optional: a local server needs none. */
  apiKey?: string;
  price?: TierPrice;
  /** Default "json_object". "prompt" sends no response_format and relies on the prompt. */
  jsonMode?: JsonMode;
  /** Does this model take images? Default false. */
  vision?: boolean;
  /** Extra body fields the host needs, for example {"reasoning_effort":"low"} or OpenRouter routing. */
  extraBody?: Record<string, unknown>;
  /** Extra headers (never a key; use apiKey). */
  headers?: Record<string, string>;
}

export interface OpenAICompatConfig {
  tiers: Record<ModelTier, CompatEndpoint>;
  /** Endpoint for requests that carry images. Defaults to the request's tier if that tier has vision. */
  vision?: CompatEndpoint;
  timeoutMs?: number;
  /** Retries after a 429, a 5xx or a network error. Default 2. */
  retries?: number;
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Name shown in reports, for example "deepinfra" or "local-llama". */
  name?: string;
}

interface ChatChoice {
  message?: { content?: string | { type?: string; text?: string }[] | null; reasoning_content?: string };
  finish_reason?: string;
}
interface ChatResponse {
  choices?: ChatChoice[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  model?: string;
  error?: { message?: string } | string;
}

const RETRY_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504]);
const MAX_RETRY_WAIT_MS = 10_000;

export class OpenAICompatProvider implements ModelProvider {
  readonly name: string;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  /** Tiers whose host refused response_format; remembered so we stop sending it. */
  private readonly promptJson = new Set<string>();

  constructor(private readonly cfg: OpenAICompatConfig) {
    for (const [tier, ep] of Object.entries(cfg.tiers)) checkEndpoint(ep, tier);
    if (cfg.vision) checkEndpoint(cfg.vision, 'vision');
    this.name = cfg.name ?? 'openai-compat';
    this.fetchImpl = cfg.fetchImpl ?? fetch;
    this.sleep = cfg.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** The endpoint a request goes to. Images go to the vision endpoint when there is one. */
  endpointFor(req: Pick<ModelRequest, 'tier' | 'images'>): CompatEndpoint {
    const tierEp = this.cfg.tiers[req.tier];
    if (!req.images?.length) return tierEp;
    if (this.cfg.vision) return this.cfg.vision;
    if (tierEp.vision) return tierEp;
    throw new ModelError(`No vision model is set for tier ${req.tier}`, 'config');
  }

  async complete(req: ModelRequest): Promise<ModelResponse> {
    const ep = this.endpointFor(req);
    const epKey = `${ep.baseUrl}|${ep.model}`;
    let useJsonFormat = req.json && (ep.jsonMode ?? 'json_object') === 'json_object' && !this.promptJson.has(epKey);

    for (let attempt = 0; ; attempt++) {
      const body = this.body(req, ep, useJsonFormat);
      const res = await this.post(ep, body);
      if (res.ok) {
        const data = (await res.json()) as ChatResponse;
        return this.toResponse(req, ep, data);
      }
      const errText = await safeText(res);
      // Host does not take response_format: retry once in prompt mode, and remember.
      if (res.status === 400 && useJsonFormat && /response_format|json_object|json mode/i.test(errText)) {
        this.promptJson.add(epKey);
        useJsonFormat = false;
        continue;
      }
      if (RETRY_STATUS.has(res.status) && attempt < (this.cfg.retries ?? 2)) {
        await this.sleep(retryWait(res, attempt));
        continue;
      }
      throw new ModelError(`Model request failed with HTTP ${res.status}${errText ? `: ${errText.slice(0, 200)}` : ''}`, 'http');
    }
  }

  private body(req: ModelRequest, ep: CompatEndpoint, jsonFormat: boolean): Record<string, unknown> {
    const system = req.json && !jsonFormat ? `${req.system}\nReply with one JSON object only, no other text.` : req.system;
    const user: unknown = req.images?.length
      ? [{ type: 'text', text: req.prompt }, ...req.images.map((i) => ({ type: 'image_url', image_url: { url: i.url } }))]
      : req.prompt;
    const body: Record<string, unknown> = {
      ...ep.extraBody,
      model: ep.model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: req.maxOutputTokens ?? 800,
      temperature: 0,
      stream: false,
    };
    if (jsonFormat) body.response_format = { type: 'json_object' };
    return body;
  }

  private async post(ep: CompatEndpoint, body: Record<string, unknown>): Promise<Response> {
    const headers: Record<string, string> = { ...ep.headers, 'content-type': 'application/json' };
    if (ep.apiKey) headers.authorization = `Bearer ${ep.apiKey}`;
    const retries = this.cfg.retries ?? 2;
    let lastError = 'unknown error';
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs ?? 30_000);
      try {
        return await this.fetchImpl(`${ep.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: controller.signal,
        });
      } catch (e) {
        lastError = controller.signal.aborted ? 'timed out' : (e as Error).message;
      } finally {
        clearTimeout(timer);
      }
      if (attempt < retries) await this.sleep(backoff(attempt));
    }
    throw new ModelError(`Model request failed: ${lastError}`, 'http');
  }

  private toResponse(req: ModelRequest, ep: CompatEndpoint, data: ChatResponse): ModelResponse {
    const raw = data.choices?.[0]?.message?.content;
    const joined = Array.isArray(raw) ? raw.map((p) => p.text ?? '').join('') : (raw ?? '');
    const text = stripThinking(joined);
    const usage = {
      inputTokens: data.usage?.prompt_tokens ?? estimateTokens(req.system + req.prompt),
      outputTokens: data.usage?.completion_tokens ?? estimateTokens(joined),
    };
    return {
      text,
      usage,
      model: data.model ?? ep.model,
      tier: req.tier,
      costUsd: priceCall(usage, ep.price ?? DEFAULT_PRICES[req.tier]),
    };
  }
}

/** Remove reasoning blocks some open models put before the answer. */
export function stripThinking(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^[\s\S]*?<\/think>/i, '') // opening tag sent in the prompt template, only the close in the reply
    .trim();
}

function checkEndpoint(ep: CompatEndpoint | undefined, label: string): void {
  if (!ep?.baseUrl || !ep.model) throw new ModelError(`OpenAI-compatible ${label} endpoint needs a base URL and a model`, 'config');
  if (!/^https?:\/\//.test(ep.baseUrl)) throw new ModelError(`OpenAI-compatible ${label} base URL must start with http(s)://`, 'config');
  if (ep.headers && Object.keys(ep.headers).some((h) => h.toLowerCase() === 'authorization')) {
    throw new ModelError('Put the key in apiKey, not in headers', 'config');
  }
}

function backoff(attempt: number): number {
  return Math.min(MAX_RETRY_WAIT_MS, 500 * 2 ** attempt);
}

function retryWait(res: Response, attempt: number): number {
  const ra = res.headers.get('retry-after');
  const secs = ra ? Number(ra) : NaN;
  return Number.isFinite(secs) && secs >= 0 ? Math.min(MAX_RETRY_WAIT_MS, secs * 1000) : backoff(attempt);
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}
