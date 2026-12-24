import type { Kv } from "./kv";

export const FIRST_OPEN_KEY = "tonightly.first-open-seen";
export const PENDING_KEY = "tonightly.onboarding-pending";
/** A link waiting for sign-in or sign-up to finish (arrival.ts). */
export const RETURN_KEY = "plansy.return-to";

/** Keys for answers kept on the phone, one set per account, so a second person never sees them. */
export const accountKeys = {
  onboardingDraft: (userId: string) => `tonightly.onboarding.draft.${userId}`,
  localAnswers: (userId: string) => `tonightly.onboarding.local.${userId}`,
  /** Written by older versions only: no screen asks an age now. Kept so sign-out still clears it. */
  ageLater: (userId: string) => `plansy.age-later.${userId}`,
};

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
      return (await store.get(FIRST_OPEN_KEY).catch(() => null)) === "1";
    },
    async markFirstOpenSeen() {
      await store.set(FIRST_OPEN_KEY, "1").catch(() => undefined);
    },
    async onboardingPendingFor() {
      return store.get(PENDING_KEY).catch(() => null);
    },
    async setOnboardingPending(userId) {
      if (userId) await store.set(PENDING_KEY, userId).catch(() => undefined);
      else await store.remove(PENDING_KEY).catch(() => undefined);
    },
  };
}
