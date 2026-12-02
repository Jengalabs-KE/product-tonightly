import type { PhoneHash } from '../privacy/hash.js';
import type { Session } from './types.js';

/**
 * Plan sessions of the 1:1 flow, in memory, as plain JSON rows. A host that keeps state in a database
 * saves `exportRows()` and loads it back with `importRows()` (apps/api/src/modules/whatsapp/people.ts).
 * No message text is kept, only what the plan needs: who is in, who picked what, what was sent how often.
 */
const DAY = 24 * 3_600_000;

export class PeopleStore {
  private readonly sessions = new Map<string, Session>();
  private readonly byCodeMap = new Map<string, string>();
  /** The session a person last acted in, so a typed "can't make it" has a plan to apply to. */
  private readonly touched = new Map<PhoneHash, string[]>();

  get(id: string): Session | undefined {
    return this.sessions.get(id);
  }

  byCode(code: string): Session | undefined {
    const id = this.byCodeMap.get(code.toUpperCase());
    return id ? this.sessions.get(id) : undefined;
  }

  put(s: Session): void {
    this.sessions.set(s.id, s);
    this.byCodeMap.set(s.code.toUpperCase(), s.id);
  }

  all(): Session[] {
    return [...this.sessions.values()];
  }

  /** The person was active in this session now: it becomes their current plan. */
  touch(who: PhoneHash, id: string): void {
    const list = (this.touched.get(who) ?? []).filter((x) => x !== id);
    list.push(id);
    this.touched.set(who, list.slice(-12));
  }

  /** The person's current plan: the one they last acted in that is still going, else the newest one they are in. */
  currentFor(who: PhoneHash): Session | undefined {
    const live = (s: Session | undefined) => (s && s.participants[who] && s.status !== 'cancelled' && s.status !== 'closed' ? s : undefined);
    const list = this.touched.get(who) ?? [];
    for (let i = list.length - 1; i >= 0; i--) {
      const s = live(this.sessions.get(list[i]!));
      if (s) return s;
    }
    const mine = this.all().filter((s) => live(s)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return mine[0];
  }

  /** Plans this person started since `since` (the free plan allows 4 a month). */
  organisedSince(who: PhoneHash, since: Date): number {
    return this.all().filter((s) => s.organiser === who && new Date(s.createdAt) >= since).length;
  }

  /** Everything this person is in. */
  sessionsOf(who: PhoneHash): Session[] {
    return this.all().filter((s) => s.participants[who]);
  }

  /**
   * Retention (docs/legal C-WAC): the plan is kept 12 months after it ends, the chat 30 days. No text is kept,
   * so what ages out at 30 days is the organiser's first name. Returns how many plans and names were removed.
   */
  sweep(now: Date): { plans: number; names: number } {
    let plans = 0;
    let names = 0;
    for (const s of this.all()) {
      const ref = new Date(s.startsAt ?? s.createdAt).getTime();
      if (now.getTime() - ref > 365 * DAY) {
        this.sessions.delete(s.id);
        this.byCodeMap.delete(s.code.toUpperCase());
        plans++;
        continue;
      }
      if (now.getTime() - ref > 30 * DAY) {
        for (const p of Object.values(s.participants)) {
          if (p.firstName) {
            delete p.firstName;
            names++;
          }
        }
      }
    }
    return { plans, names };
  }

  /** Account deletion or a forget request: this person leaves every plan; plans they started are cancelled and emptied of names. */
  forget(who: PhoneHash): string[] {
    const changed: string[] = [];
    for (const s of this.all()) {
      const p = s.participants[who];
      if (!p) continue;
      if (s.organiser === who) {
        if (s.status !== 'closed') s.status = 'cancelled';
        for (const q of Object.values(s.participants)) delete q.firstName;
      }
      delete s.participants[who];
      changed.push(s.id);
    }
    this.touched.delete(who);
    return changed;
  }

  exportRows(): Map<string, unknown> {
    return new Map(this.all().map((s) => [s.id, JSON.parse(JSON.stringify(s)) as unknown]));
  }

  importRows(rows: Map<string, unknown>): void {
    for (const raw of rows.values()) this.put(raw as Session);
  }
}
