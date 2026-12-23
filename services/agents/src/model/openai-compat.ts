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
 *   (HTTP 400 naming response_format) is asked once more without it, and that
 *   tier then stays in "prompt" mode. So that one booked call sends two requests;
 *   hosts do not normally bill a 400. The JSON is still checked by the caller.
 * - Reasoning models: `<think>...</think>` blocks are removed from the reply;
 *   a separate `reasoning_content` field is ignored.
 * - Content as an array of parts is joined into one string.
 * - 429 and 5xx: not retried by default. Every caller books one call against the budgets before it
 *   asks, and a host may bill each attempt, so a retry would pass the budget. Nothing sleeps: the error
 *   carries the status, Retry-After and whether it was a quota refusal, and the caller (or the free-host
 *   chain in fallback-provider.ts) decides. `retries` turns on backoff where no budget is at stake
 *   (the bake-off on free hosts).
 * - No key: allowed, for a local server. Keys come from the environment at
 *   run time and are never logged or stored in recordings.
 */
import {
  DEFAULT_PRICES,
  ModelError,
  estimateTokens,
  priceCall,
  refuseBookingReply,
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
  /** Retries after a 429, a 5xx or a network error. Default 0: each attempt may be billed, the caller books one. The JSON-mode step down (a 400) is not counted. */
  retries?: number;
  /** Injected for tests. */
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** Name shown in reports, for example "deepinfra" or "local-llama". */
  name?: string;
  /** False: this host has not passed the booking-reply rules, so it is never sent a booking reply. */
  bookingReplies?: boolean;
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
    if (this.cfg.bookingReplies === false) refuseBookingReply(req);
    const ep = this.endpointFor(req);
    const epKey = `${ep.baseUrl}|${ep.model}`;
    let useJsonFormat = req.json && (ep.jsonMode ?? 'json_object') === 'json_object' && !this.promptJson.has(epKey);
    const retries = this.cfg.retries ?? 0;

    // One attempt budget for every kind of retry (network, timeout, 429, 5xx). The JSON-mode fallback does not use it.
    for (let attempt = 0; ; attempt++) {
      const out = await this.post(ep, this.body(req, ep, useJsonFormat));
      if (out.kind === 'network') {
        if (attempt < retries) {
          await this.sleep(backoff(attempt));
          continue;
        }
        const err = new ModelError(`Model request failed: ${out.error}`, 'http');
        err.unreachable = true;
        throw err;
      }
      const { status, text, retryAfter } = out;
      if (status >= 200 && status < 300) {
        let data: ChatResponse;
        try {
          data = JSON.parse(text) as ChatResponse;
        } catch {
          throw new ModelError('Model host sent a reply that was not JSON', 'bad_json');
        }
        return this.toResponse(req, ep, data);
      }
      const errText = this.scrub(ep, text);
      // Host does not take response_format: retry once in prompt mode, and remember.
      if (status === 400 && useJsonFormat && /response_format|json_object|json mode/i.test(errText)) {
        this.promptJson.add(epKey);
        useJsonFormat = false;
        attempt--;
        continue;
      }
      if (RETRY_STATUS.has(status) && attempt < retries) {
        await this.sleep(retryWait(retryAfter, attempt));
        continue;
      }
      // Some hosts echo the key on auth errors: never pass their text on for 401 or 403.
      const detail = status === 401 || status === 403 ? '' : errText ? `: ${errText.slice(0, 200)}` : '';
      const err = new ModelError(`Model request failed with HTTP ${status}${detail}`, 'http');
      err.status = status;
      const wait = retryAfterMs(retryAfter);
      if (wait !== undefined) err.retryAfterMs = wait;
      // A quota refusal some hosts send as a 400 or 403: the fallback chain reads this to rest the host.
      if (/quota|rate.?limit|resource.?exhausted|too many requests/i.test(errText)) err.limited = true;
      throw err;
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

  /** One HTTP attempt. The timeout covers the whole exchange, body included. */
  private async post(
    ep: CompatEndpoint,
    body: Record<string, unknown>,
  ): Promise<{ kind: 'http'; status: number; text: string; retryAfter: string | null } | { kind: 'network'; error: string }> {
    const headers: Record<string, string> = { ...ep.headers, 'content-type': 'application/json' };
    if (ep.apiKey) headers.authorization = `Bearer ${ep.apiKey}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs ?? 30_000);
    try {
      const res = await this.fetchImpl(`${ep.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await res.text();
      return { kind: 'http', status: res.status, text, retryAfter: res.headers.get('retry-after') };
    } catch (e) {
      return { kind: 'network', error: controller.signal.aborted ? 'timed out' : this.scrub(ep, (e as Error).message) };
    } finally {
      clearTimeout(timer);
    }
  }

  /** Removes the key from any text that could end up in a log or report. */
  private scrub(ep: CompatEndpoint, text: string): string {
    const flat = text.replace(/\s+/g, ' ').trim();
    return ep.apiKey ? flat.split(ep.apiKey).join('[key]') : flat;
  }

  private toResponse(req: ModelRequest, ep: CompatEndpoint, data: ChatResponse): ModelResponse {
    const choice = data.choices?.[0];
    const raw = choice?.message?.content;
    const joined = Array.isArray(raw) ? raw.map((p) => p.text ?? '').join('') : (raw ?? '');
    // A JSON reply cut off at the token limit is not trusted, even if a JSON-looking part survives.
    const text = req.json && choice?.finish_reason === 'length' ? '' : stripThinking(joined);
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
    .replace(/<think>[\s\S]*$/i, '') // never closed (cut off mid-thought): nothing after it is an answer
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

function retryWait(ra: string | null, attempt: number): number {
  const secs = ra ? Number(ra) : NaN;
  return Number.isFinite(secs) && secs >= 0 ? Math.min(MAX_RETRY_WAIT_MS, secs * 1000) : backoff(attempt);
}

/** Retry-After as milliseconds: seconds or an HTTP date. Undefined when missing or unreadable. */
export function retryAfterMs(ra: string | null, now: number = Date.now()): number | undefined {
  if (!ra) return undefined;
  const secs = Number(ra);
  if (Number.isFinite(secs)) return secs >= 0 ? secs * 1000 : undefined;
  const at = Date.parse(ra);
  return Number.isFinite(at) ? Math.max(0, at - now) : undefined;
}
