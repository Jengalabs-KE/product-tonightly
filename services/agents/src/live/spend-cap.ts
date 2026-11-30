/**
 * A hard spend cap for live runs (the weekly live evaluation: $5 a run, plan/03 section 6).
 *
 * Every paid call goes through one meter. Before a call, the meter refuses if the money already
 * spent plus a safety margin for this call would pass the cap; after it, the real cost is added.
 * So a run stops just under the cap instead of just over it. The provider's own key limit (set by
 * the founder) stays the last line.
 */
import { ModelError, type ModelProvider, type ModelRequest, type ModelResponse } from '../model/provider.js';
import type { Costed, ExtractedPage, PageExtract, WebResult, WebSearch } from '../tools/interfaces.js';
import type { SpeechToText, Transcript } from './stt.js';

export class SpendMeter {
  spentUsd = 0;
  calls = 0;
  refused = 0;
  constructor(
    readonly capUsd: number,
    /** Room kept for the next call (a long reply on tier L is about $0.002). */
    private readonly marginUsd = 0.01,
  ) {
    if (!(capUsd > 0)) throw new ModelError('A live run needs a spend cap above $0', 'config');
  }
  check(what: string): void {
    // A spend that is not a number (a broken price) must stop the run, not switch the cap off.
    if (!Number.isFinite(this.spentUsd) || this.spentUsd + this.marginUsd > this.capUsd) {
      this.refused++;
      throw new ModelError(`Spend cap of $${this.capUsd.toFixed(2)} reached before ${what} ($${this.spentUsd.toFixed(4)} spent)`, 'budget');
    }
  }
  add(usd: number): void {
    this.calls++;
    this.spentUsd += Number.isFinite(usd) && usd >= 0 ? usd : Number.NaN;
  }
}

export function cappedModel(inner: ModelProvider, meter: SpendMeter): ModelProvider {
  return {
    name: `capped(${inner.name})`,
    async complete(req: ModelRequest): Promise<ModelResponse> {
      meter.check(req.task);
      const r = await inner.complete(req);
      meter.add(r.costUsd);
      return r;
    },
  };
}

export function cappedWeb(inner: WebSearch, meter: SpendMeter): WebSearch {
  return {
    async search(q): Promise<Costed<WebResult[]>> {
      meter.check('web search');
      const r = await inner.search(q);
      meter.add(r.costUsd);
      return r;
    },
  };
}

export function cappedPages(inner: PageExtract, meter: SpendMeter): PageExtract {
  return {
    async fetch(url, opts): Promise<Costed<ExtractedPage>> {
      meter.check('page read');
      const r = await inner.fetch(url, opts);
      meter.add(r.costUsd);
      return r;
    },
  };
}

export function cappedStt(inner: SpeechToText, meter: SpendMeter): SpeechToText {
  return {
    name: `capped(${inner.name})`,
    async transcribe(input): Promise<Costed<Transcript>> {
      meter.check('speech-to-text');
      const r = await inner.transcribe(input);
      meter.add(r.costUsd);
      return r;
    },
  };
}
