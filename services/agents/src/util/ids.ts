/**
 * Id maker. Deterministic in tests (a counter per prefix), so audit logs and
 * evaluation output are stable from run to run.
 */
export interface IdMaker {
  next(prefix: string): string;
}

export class CounterIds implements IdMaker {
  private counts = new Map<string, number>();
  next(prefix: string): string {
    const n = (this.counts.get(prefix) ?? 0) + 1;
    this.counts.set(prefix, n);
    return `${prefix}_${String(n).padStart(4, '0')}`;
  }
}

export class RandomIds implements IdMaker {
  next(prefix: string): string {
    return `${prefix}_${crypto.randomUUID()}`;
  }
}
