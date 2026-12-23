import type { Kv } from "./kv";

/** What there is to clear (shell/phoneKeys.ts). Passed in, so this file and the session store load no screen. */
export interface PhoneData {
  /** Removes everything kept for one account; throws when some of it may be left. */
  forgetAccount(kv: Kv, userId: string): Promise<void>;
  /** Keys with no account in their name that the last person may have left. */
  sharedKeys(): string[];
}
const NOTHING: PhoneData = { forgetAccount: async () => undefined, sharedKeys: () => [] };

/** Written before anything is cleared and removed when all of it is gone, so a clearing cut short is finished later. */
export const LEAVING_KEY = "tonightly.leaving";

/**
 * The phone's store, with one more rule: what an account left behind is never read or written again once its session
 * has ended here, even while (or if) some of it could not be removed yet. It opens again when that account signs in.
 */
export class LeavingKv implements Kv {
  /** Accounts whose session ended here. A late write of theirs (a slow save, a vote on its way) is dropped. */
  private readonly gone = new Set<string>();
  /** Of those, the accounts not fully cleared yet. */
  private readonly ids = new Set<string>();
  /** Keys with no account in their name, not removed yet. */
  private readonly hidden = new Set<string>();

  private constructor(private readonly base: Kv, private readonly data: PhoneData) {}

  /** The app always passes `data` (Shell.tsx `bootShell`); without it only the sign-in itself is cleared. */
  static of(kv: Kv, data: PhoneData = NOTHING): LeavingKv {
    return kv instanceof LeavingKv ? kv : new LeavingKv(kv, data);
  }

  private closed = (key: string) => key.split(".").some((part) => this.gone.has(part));

  async get(key: string): Promise<string | null> {
    return this.hidden.has(key) || this.closed(key) ? null : this.base.get(key);
  }

  async set(key: string, value: string): Promise<void> {
    if (this.closed(key)) return;
    await this.base.set(key, value);
    // The next person's own value now: it must not be cleared with the last one's.
    if (this.hidden.delete(key)) await this.note();
  }

  async remove(key: string): Promise<void> {
    await this.base.remove(key);
    if (this.hidden.delete(key)) await this.note();
  }

  /** Something from an earlier session is still to be cleared. */
  get unfinished(): boolean {
    return this.ids.size > 0 || this.hidden.size > 0;
  }

  hasLeft(userId: string): boolean {
    return this.gone.has(userId);
  }

  /** At app start: what an earlier run did not finish. */
  async load(): Promise<void> {
    try {
      const v = JSON.parse((await this.base.get(LEAVING_KEY)) ?? "{}") as { ids?: unknown; keys?: unknown };
      const words = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);
      for (const id of words(v.ids)) {
        this.ids.add(id);
        this.gone.add(id);
      }
      for (const key of words(v.keys)) this.hidden.add(key);
    } catch {
      // Unreadable: nothing to go by.
    }
  }

  /** This account is leaving: from here on its data reads as gone. */
  async begin(userId: string): Promise<void> {
    this.gone.add(userId);
    this.ids.add(userId);
    for (const key of this.data.sharedKeys()) this.hidden.add(key);
    await this.note();
  }

  /** Clears what is left. What cannot be removed now stays noted, for the next sign-in or app start. */
  async finish(): Promise<void> {
    await Promise.all([
      ...[...this.hidden].map((key) => this.base.remove(key).then(() => this.hidden.delete(key), () => false)),
      ...[...this.ids].map((id) => this.data.forgetAccount(this.base, id).then(() => this.ids.delete(id), () => false)),
    ]);
    await this.note();
  }

  /** The account signed in again: what is still here is its own. */
  async back(userId: string): Promise<void> {
    this.gone.delete(userId);
    if (this.ids.delete(userId)) await this.note();
  }

  private async note(): Promise<void> {
    const left = JSON.stringify({ ids: [...this.ids], keys: [...this.hidden] });
    await (this.unfinished ? this.base.set(LEAVING_KEY, left) : this.base.remove(LEAVING_KEY)).catch(() => undefined);
  }
}
