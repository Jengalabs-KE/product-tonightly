/**
 * A clock tests can move. Fakes schedule replies and callbacks on it, so a
 * test can jump 45 minutes and see the "no reply" timer fire, with no real
 * waiting.
 */
export class FakeClock {
  private t: number;
  private queue: { at: number; seq: number; run: () => void }[] = [];
  private seq = 0;

  constructor(start: Date | string | number = "2027-02-05T09:00:00.000Z") {
    this.t = new Date(start).getTime();
  }

  now(): Date {
    return new Date(this.t);
  }

  iso(): string {
    return this.now().toISOString();
  }

  /** Run `fn` when the clock reaches now + `ms`. */
  after(ms: number, fn: () => void): void {
    this.queue.push({ at: this.t + ms, seq: this.seq++, run: fn });
    this.queue.sort((a, b) => a.at - b.at || a.seq - b.seq);
  }

  /** Move forward, running everything due on the way, in order. */
  advance(ms: number): void {
    const target = this.t + ms;
    for (;;) {
      const next = this.queue[0];
      if (!next || next.at > target) break;
      this.queue.shift();
      this.t = next.at;
      next.run();
    }
    this.t = target;
  }

  advanceMinutes(min: number): void {
    this.advance(min * 60_000);
  }

  /** How many scheduled jobs have not run yet. */
  pending(): number {
    return this.queue.length;
  }
}
