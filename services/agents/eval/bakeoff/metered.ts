/**
 * Wraps any provider for the bake-off: keeps every request, times every call,
 * checks every JSON reply against the schema its task expects, adds up the
 * cost, and stops the run at the spend cap.
 */
import type { ZodTypeAny } from 'zod';
import { ReplySchema } from '../../src/booking/reply.js';
import { ExtractionSchema } from '../../src/finder/extract.js';
import { StructuredQuerySchema } from '../../src/finder/query.js';
import { ModelError, parseJsonReply, type ModelProvider, type ModelRequest, type ModelResponse, type ModelTask } from '../../src/model/provider.js';
import { DraftReplySchema } from '../../src/review/helper.js';
import { PosterSchema } from './sets/posters.js';

const SCHEMAS: Partial<Record<ModelTask, ZodTypeAny>> = {
  'finder.classify': StructuredQuerySchema,
  'finder.extract': ExtractionSchema,
  'booking.read_reply': ReplySchema,
  'review.draft': DraftReplySchema,
  'discovery.read_poster': PosterSchema,
};

export interface CallRecord {
  task: ModelTask;
  tier: ModelRequest['tier'];
  model?: string;
  ms: number;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  /** For JSON calls: the reply parsed as one JSON object. */
  jsonParsed?: boolean;
  /** For JSON calls: it also matched the task's schema. */
  schemaOk?: boolean;
  error?: string;
}

export class MeteredProvider implements ModelProvider {
  readonly name: string;
  readonly calls: ModelRequest[] = [];
  readonly records: CallRecord[] = [];
  spentUsd = 0;

  constructor(
    private readonly inner: ModelProvider,
    private readonly maxUsd = Infinity,
    private readonly now: () => number = () => performance.now(),
    /** Total time the run has spent waiting on purpose (free-tier pacing). It is taken off each call's time, so speed is the host's own. */
    private readonly waitedMs: () => number = () => 0,
  ) {
    this.name = inner.name;
  }

  async complete(req: ModelRequest): Promise<ModelResponse> {
    if (this.spentUsd >= this.maxUsd) throw new ModelError(`Bake-off spend cap of $${this.maxUsd} reached`, 'budget');
    this.calls.push(req);
    const t0 = this.now();
    const w0 = this.waitedMs();
    const elapsed = () => Math.max(0, this.now() - t0 - (this.waitedMs() - w0));
    let res: ModelResponse;
    try {
      res = await this.inner.complete(req);
    } catch (e) {
      this.records.push({ task: req.task, tier: req.tier, ms: elapsed(), costUsd: 0, inputTokens: 0, outputTokens: 0, error: (e as Error).message, ...(req.json ? { jsonParsed: false, schemaOk: false } : {}) });
      throw e;
    }
    const rec: CallRecord = {
      task: req.task,
      tier: req.tier,
      model: res.model,
      ms: elapsed(),
      costUsd: res.costUsd,
      inputTokens: res.usage.inputTokens,
      outputTokens: res.usage.outputTokens,
    };
    if (req.json) {
      let parsed: unknown;
      try {
        parsed = parseJsonReply(res.text);
        rec.jsonParsed = true;
      } catch {
        rec.jsonParsed = false;
      }
      const schema = SCHEMAS[req.task];
      rec.schemaOk = rec.jsonParsed === true && (!schema || schema.safeParse(parsed).success);
    }
    this.spentUsd += res.costUsd;
    this.records.push(rec);
    return res;
  }

  get capReached(): boolean {
    return this.spentUsd >= this.maxUsd;
  }
}
