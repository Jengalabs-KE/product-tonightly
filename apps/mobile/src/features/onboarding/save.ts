import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import type { Kv } from "@/src/shell/kv";
import type { ConsentWords } from "./consents";
import { C_SEN } from "./consents";
import { sensitiveBody, spendMinor, type BudgetKey, type Draft } from "./model";

export interface SaveDeps {
  api: Client;
  analytics: Analytics;
  kv: Kv;
  /** consents.surface, e.g. "ios.onboarding" (docs/legal/07 rule 8). */
  surface: string;
}

const LOCAL = "tonightly.onboarding.local";

/**
 * Answers the API has no route for yet, kept on the phone (in the keychain) until it does:
 * start areas (needs B09's listAreas to turn slugs into area IDs), taste picks (needs a taste
 * route), and the budget when the person did not agree to keep their profile.
 */
export interface LocalAnswers {
  areas: string[];
  tastes: string[];
  budget: BudgetKey | null;
}

export async function readLocalAnswers(kv: Kv): Promise<LocalAnswers | null> {
  try {
    const raw = await kv.get(LOCAL);
    return raw ? (JSON.parse(raw) as LocalAnswers) : null;
  } catch {
    return null;
  }
}

/** Records one consent answer, with the exact wording version, and tracks it (type only). */
export async function answerConsent(d: SaveDeps, words: ConsentWords, granted: boolean): Promise<void> {
  await d.api.call("recordConsent", { body: { type: words.type, granted, wordingVersion: words.version, surface: d.surface } });
  d.analytics.track(granted ? "consent_given" : "consent_declined", { type: words.type });
}

/** Step 1: persona, on the public profile. */
export async function savePersona(d: SaveDeps, draft: Draft): Promise<void> {
  if (!draft.persona) return;
  await d.api.call("updateMyProfile", { body: { persona: draft.persona } });
}

/**
 * Step 2: allergies, diet and faith. Saved only after the separate C-SEN tick; "Skip" records a
 * no and keeps nothing (docs/legal/07: explicit consent needs the tick, not just Save).
 */
export async function saveDiet(d: SaveDeps, draft: Draft): Promise<void> {
  const granted = draft.sensitiveConsent === true;
  await answerConsent(d, C_SEN, granted);
  if (!granted) return;
  await d.api.call("putMySensitive", { body: sensitiveBody(draft) });
  // Only that an allergy was set, never which (packages/analytics).
  d.analytics.track("allergy_set", { has_any: draft.allergies.length > 0 });
}

/**
 * Step 3: budget, areas and taste picks. The budget goes into the private profile when the person
 * agreed to keep it; areas and taste picks stay on the phone until their routes exist.
 */
export async function saveNight(d: SaveDeps, draft: Draft): Promise<void> {
  const spend = spendMinor(draft.budget);
  const budgetSaved = draft.sensitiveConsent === true && spend !== null;
  if (budgetSaved) {
    await d.api.call("putMySensitive", { body: { usualSpendMinor: spend, currency: "KES" } });
  }
  const local: LocalAnswers = { areas: draft.areas, tastes: draft.tastes, budget: budgetSaved ? null : draft.budget };
  await d.kv.set(LOCAL, JSON.stringify(local)).catch(() => undefined);
  if (draft.tastes.length > 0) d.analytics.track("taste_picked", { count: draft.tastes.length });
}
