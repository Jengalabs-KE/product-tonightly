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

/** One recorded model answer. `reply` is a string, or an object that is sent back as JSON text. */
export interface Recording {
  reply: string | Record<string, unknown>;
  inputTokens?: number;
  outputTokens?: number;
}

export type RecordingSet = Record<string, Recording>;

/**
 * Plays back recorded model answers by `recordKey`. Used by every test and by
 * the evaluation set, so no key or network is needed.
 *
 * A missing recording is an error, never a silent default: a test that hits
 * an unrecorded prompt should fail loudly.
 */
export class FixtureProvider implements ModelProvider {
  readonly name = 'fixture';
  /** Every request seen, so tests can check what reached the model (for example, no personal data). */
  readonly calls: ModelRequest[] = [];
  private recordings: Map<string, Recording>;

  constructor(
    recordings: RecordingSet = {},
    private readonly prices: Record<ModelTier, TierPrice> = DEFAULT_PRICES,
  ) {
    this.recordings = new Map(Object.entries(recordings));
  }

  add(key: string, rec: Recording): void {
    this.recordings.set(key, rec);
  }

  addAll(set: RecordingSet): void {
    for (const [k, v] of Object.entries(set)) this.recordings.set(k, v);
  }

  has(key: string): boolean {
    return this.recordings.has(key);
  }

  async complete(req: ModelRequest): Promise<ModelResponse> {
    this.calls.push(req);
    const rec = this.recordings.get(req.recordKey);
    if (!rec) throw new ModelError(`No recording for "${req.recordKey}"`, 'missing_fixture');
    const text = typeof rec.reply === 'string' ? rec.reply : JSON.stringify(rec.reply);
    const usage = {
      inputTokens: rec.inputTokens ?? estimateTokens(req.system + req.prompt),
      outputTokens: rec.outputTokens ?? estimateTokens(text),
    };
    return {
      text,
      usage,
      model: `fixture-${req.tier}`,
      tier: req.tier,
      costUsd: priceCall(usage, this.prices[req.tier]),
    };
  }
}

/**
 * Wraps a real provider and saves each answer under its `recordKey`.
 * This is how fixtures are refreshed once a real key exists:
 * run the evaluation with TILLY_RECORD=1, then commit the recordings file.
 */
export class RecordingProvider implements ModelProvider {
  readonly name: string;
  readonly recorded: RecordingSet = {};
  constructor(private readonly inner: ModelProvider) {
    this.name = `recording(${inner.name})`;
  }
  async complete(req: ModelRequest): Promise<ModelResponse> {
    const res = await this.inner.complete(req);
    this.recorded[req.recordKey] = {
      reply: res.text,
      inputTokens: res.usage.inputTokens,
      outputTokens: res.usage.outputTokens,
    };
    return res;
  }
}
