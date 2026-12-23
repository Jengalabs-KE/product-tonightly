import type { Kv } from "./kv";

const FIRST_OPEN = "tonightly.first-open-seen";
const PENDING = "tonightly.onboarding-pending";

/** Keys for answers kept on the phone, one set per account, so a second person never sees them. */
export const accountKeys = {
  onboardingDraft: (userId: string) => `tonightly.onboarding.draft.${userId}`,
  localAnswers: (userId: string) => `tonightly.onboarding.local.${userId}`,
  /** When they said "Not now" to the 18 or older question. */
  ageLater: (userId: string) => `tonightly.age-later.${userId}`,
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

/**
 * The answers and flags kept for an account, removed when its session ends here. The night and unsent votes are cleared
 * beside it in `bootShell` (Shell.tsx): they need the phone's notifications, which must not load with these flags.
 */
export async function forgetAccount(store: Kv, userId: string): Promise<void> {
  await Promise.all([
    store.remove(accountKeys.onboardingDraft(userId)).catch(() => undefined),
    store.remove(accountKeys.localAnswers(userId)).catch(() => undefined),
    store.remove(accountKeys.ageLater(userId)).catch(() => undefined),
  ]);
  if ((await store.get(PENDING).catch(() => null)) === userId) await store.remove(PENDING).catch(() => undefined);
}
