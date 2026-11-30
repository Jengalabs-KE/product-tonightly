import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import type { ConsentWords } from "./consents";

/**
 * Records one consent answer with the exact wording version (docs/legal/07 rule 8) and tracks it
 * (the type only). `surface` is "<platform>.<where>", e.g. "ios.onboarding" or "android.explore".
 */
export async function answerConsent(d: { api: Client; analytics: Analytics; surface: string }, words: ConsentWords, granted: boolean): Promise<void> {
  await d.api.call("recordConsent", { body: { type: words.type, granted, wordingVersion: words.version, surface: d.surface } });
  d.analytics.track(granted ? "consent_given" : "consent_declined", { type: words.type });
}
