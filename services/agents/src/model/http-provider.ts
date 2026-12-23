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

export interface HttpChatConfig {
  /** Base URL of a chat-completions endpoint, for example "https://gateway.example/v1". */
  baseUrl: string;
  apiKey: string;
  models: Record<ModelTier, string>;
  prices?: Record<ModelTier, TierPrice>;
  timeoutMs?: number;
  /** Injected for tests. Defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** False: this host has not passed the booking-reply rules, so it is never sent a booking reply. */
  bookingReplies?: boolean;
}

/**
 * Generic HTTP adapter for the widely used `/chat/completions` request shape
 * (messages in, choices[0].message.content out). Most model vendors and
 * gateways accept this shape, so one adapter covers many providers.
 *
 * A vendor with a different shape gets its own small adapter that implements
 * ModelProvider; nothing else in the service changes.
 */
export class HttpChatProvider implements ModelProvider {
  readonly name = 'http-chat';
  private readonly fetchImpl: typeof fetch;
  private readonly prices: Record<ModelTier, TierPrice>;

  constructor(private readonly cfg: HttpChatConfig) {
    if (!cfg.baseUrl || !cfg.apiKey) throw new ModelError('HTTP provider needs a base URL and an API key', 'config');
    this.fetchImpl = cfg.fetchImpl ?? fetch;
    this.prices = cfg.prices ?? DEFAULT_PRICES;
  }

  async complete(req: ModelRequest): Promise<ModelResponse> {
    if (this.cfg.bookingReplies === false) refuseBookingReply(req);
    const model = this.cfg.models[req.tier];
    const body: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.prompt },
      ],
      max_tokens: req.maxOutputTokens ?? 800,
      temperature: 0,
    };
    if (req.json) body.response_format = { type: 'json_object' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs ?? 20_000);
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.cfg.apiKey}` },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (e) {
      throw new ModelError(`Model request failed: ${(e as Error).message}`, 'http');
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new ModelError(`Model request failed with HTTP ${res.status}`, 'http');

    let raw: unknown;
    try {
      raw = await res.json();
    } catch {
      // A 200 that is not JSON (a proxy's page): a failed call, never a crash.
      throw new ModelError('Model host answered with something that is not JSON', 'http');
    }
    const data = raw as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
      model?: string;
    };
    const text = data.choices?.[0]?.message?.content ?? '';
    const usage = {
      inputTokens: data.usage?.prompt_tokens ?? estimateTokens(req.system + req.prompt),
      outputTokens: data.usage?.completion_tokens ?? estimateTokens(text),
    };
    return {
      text,
      usage,
      model: data.model ?? model,
      tier: req.tier,
      costUsd: priceCall(usage, this.prices[req.tier]),
    };
  }
}
