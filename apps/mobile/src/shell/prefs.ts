import type { Kv } from "./kv";

const FIRST_OPEN = "tonightly.first-open-seen";
const PENDING = "tonightly.onboarding-pending";

/** Small flags kept on the phone. */
export interface Prefs {
  firstOpenSeen(): Promise<boolean>;
  markFirstOpenSeen(): Promise<void>;
  /** The account that still has onboarding to finish (a new account that left half-way). */
  onboardingPendingFor(): Promise<string | null>;
  setOnboardingPending(userId: string | null): Promise<void>;
}

export function makePrefs(store: Kv): Prefs {
  return {
    async firstOpenSeen() {
      return (await store.get(FIRST_OPEN).catch(() => null)) === "1";
    },
    async markFirstOpenSeen() {
      await store.set(FIRST_OPEN, "1").catch(() => undefined);
    },
    async onboardingPendingFor() {
      return store.get(PENDING).catch(() => null);
    },
    async setOnboardingPending(userId) {
      if (userId) await store.set(PENDING, userId).catch(() => undefined);
      else await store.remove(PENDING).catch(() => undefined);
    },
  };
}
