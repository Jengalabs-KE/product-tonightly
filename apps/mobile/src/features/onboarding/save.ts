import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { answerConsent } from "@/src/shell/consent";
import { C_SEN } from "@/src/shell/consents";
import type { Kv } from "@/src/shell/kv";
import { accountKeys } from "@/src/shell/prefs";
import { mergeNeeds, sensitiveBody, type BudgetKey, type Draft, type SpendCapKey } from "./model";

export interface SaveDeps {
  api: Client;
  analytics: Analytics;
  kv: Kv;
  /** consents.surface, e.g. "ios.onboarding" (docs/legal/07 rule 8). */
  surface: string;
  /** The signed-in account; answers kept on the phone are filed under it and wiped at sign-out. */
  userId: string;
}

export { answerConsent };

/**
 * Answers the API has no place for yet, kept on the phone under the account until it does: start
 * areas (B09's listAreas turns slugs into area IDs), the usual spend and the most I'll spend (no
 * consent wording covers money yet; C-SEN v1 names allergies, diet and faith only), and the areas I
 * can't travel to. The taste picks are kept here too, for Settings, and also go to the API.
 */
export interface LocalAnswers {
  areas: string[];
  tastes: string[];
  budget: BudgetKey | null;
  spendCap?: SpendCapKey | null;
  avoid?: string[];
}

export async function readLocalAnswers(kv: Kv, userId: string): Promise<LocalAnswers | null> {
  try {
    const raw = await kv.get(accountKeys.localAnswers(userId));
    return raw ? (JSON.parse(raw) as LocalAnswers) : null;
  } catch {
    return null;
  }
}

async function keepLocal(d: SaveDeps, patch: Partial<LocalAnswers>): Promise<void> {
  const cur = (await readLocalAnswers(d.kv, d.userId)) ?? { areas: [], tastes: [], budget: null };
  await d.kv.set(accountKeys.localAnswers(d.userId), JSON.stringify({ ...cur, ...patch })).catch(() => undefined);
}

/**
 * The taste pick (v3 `taste`): the tiles go to PUT /me/taste, the starting taste profile the
 * suggestion engine reads (only while the C-PER answer is yes: the API checks). Spend and areas stay
 * on the phone. No tiles picked: nothing is sent.
 */
export async function saveTaste(d: SaveDeps, draft: Pick<Draft, "tastes" | "budget" | "areas">): Promise<void> {
  await keepLocal(d, { tastes: draft.tastes, budget: draft.budget, areas: draft.areas });
  if (draft.tastes.length === 0) return;
  await d.api.call("putMyTaste", { body: { tiles: draft.tastes } });
  d.analytics.track("taste_picked", { count: draft.tastes.length });
}

/** The health-facts answer (v3 `health-consent`), with the exact C-SEN words and version. */
export async function answerFoodNeeds(d: SaveDeps, granted: boolean): Promise<void> {
  await answerConsent(d, C_SEN, granted);
}

/**
 * Three quick taps (v3 `taste-needs`): food needs are saved only after the C-SEN yes; without it
 * nothing about them is sent (docs/legal/07: explicit consent). The cap and travel limits stay on
 * the phone.
 */
export async function saveNeeds(d: SaveDeps, draft: Pick<Draft, "needs" | "sensitiveConsent" | "spendCap" | "avoid">): Promise<void> {
  await keepLocal(d, { spendCap: draft.spendCap, avoid: draft.avoid });
  if (draft.sensitiveConsent !== true) return;
  const { sensitive } = await d.api.call("getMySensitive");
  const next = mergeNeeds(sensitive, draft.needs);
  await d.api.call("putMySensitive", { body: sensitiveBody(next) });
  // Only that an allergy was set, never which (packages/analytics).
  d.analytics.track("allergy_set", { has_any: next.allergies.length > 0 });
}
