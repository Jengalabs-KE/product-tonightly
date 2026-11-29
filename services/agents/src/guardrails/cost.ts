/**
 * Cost ledger: every model and paid tool call in a request is logged with its cost (doc 07, rule 7).
 */
import { roundUsd } from '../util/text.js';

export interface CostLine {
  item: string; // "model:finder.classify", "tool:web.search"
  usd: number;
  level?: 1 | 2 | 3;
}

export class CostLedger {
  readonly lines: CostLine[] = [];
  add(item: string, usd: number, level?: 1 | 2 | 3): void {
    this.lines.push({ item, usd, level });
  }
  total(): number {
    return roundUsd(this.lines.reduce((s, l) => s + l.usd, 0));
  }
  byLevel(level: 1 | 2 | 3): number {
    return roundUsd(this.lines.filter((l) => l.level === level).reduce((s, l) => s + l.usd, 0));
  }
  summary(): { totalUsd: number; lines: CostLine[] } {
    return { totalUsd: this.total(), lines: [...this.lines] };
  }
}
