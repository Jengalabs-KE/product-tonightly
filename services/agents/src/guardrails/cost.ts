/**
 * Cost ledger: every model and paid tool call in a request is logged with its cost and the
 * service it is billed to (plan/03 section 7), so the breakers and `agent_runs` can add it up.
 */
import type { Service, SpendLine } from '../finder/limits.js';
import type { ModelResponse, ModelTier } from '../model/provider.js';
import { roundUsd } from '../util/text.js';

export interface CostLine {
  item: string; // "model:finder.classify", "tool:web.search"
  usd: number;
  level?: 1 | 2 | 3;
  service?: Service;
  tokensIn?: number;
  tokensOut?: number;
}

/** Plan/03 tier S is the small model; tier L covers the medium and large ones. */
export function serviceForTier(t: ModelTier): Service {
  return t === 'small' ? 'tier_s' : 'tier_l';
}

export class CostLedger {
  readonly lines: CostLine[] = [];
  add(item: string, usd: number, level?: 1 | 2 | 3, service?: Service): void {
    this.lines.push({ item, usd, level, service });
  }
  addModel(item: string, r: ModelResponse, level?: 1 | 2 | 3): void {
    this.lines.push({ item, usd: r.costUsd, level, service: serviceForTier(r.tier), tokensIn: r.usage.inputTokens, tokensOut: r.usage.outputTokens });
  }
  total(): number {
    return roundUsd(this.lines.reduce((s, l) => s + l.usd, 0));
  }
  byLevel(level: 1 | 2 | 3): number {
    return roundUsd(this.lines.filter((l) => l.level === level).reduce((s, l) => s + l.usd, 0));
  }
  /** Spend per service for the lines added since `from` (an index into `lines`). */
  spendSince(from = 0): SpendLine[] {
    return this.lines.slice(from).filter((l): l is CostLine & { service: Service } => l.service !== undefined).map((l) => ({ service: l.service, usd: l.usd }));
  }
  tokens(): { in: number; out: number } {
    return this.lines.reduce((t, l) => ({ in: t.in + (l.tokensIn ?? 0), out: t.out + (l.tokensOut ?? 0) }), { in: 0, out: 0 });
  }
  summary(): { totalUsd: number; lines: CostLine[] } {
    return { totalUsd: this.total(), lines: [...this.lines] };
  }
}
