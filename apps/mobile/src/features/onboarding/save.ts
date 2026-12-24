import type { Analytics } from "@tonightly/analytics";
import type { Client } from "@tonightly/contracts";
import { answerConsent } from "@/src/shell/consent";
import { C_SEN } from "@/src/shell/consents";
import type { Kv } from "@/src/shell/kv";
import { accountKeys } from "@/src/shell/prefs";
import { capMinor, needsToSensitive, otherFood, sameKeys, sensitiveBody, sensitiveToNeeds, SPEND_CAPS, type BudgetKey, type Draft, type SpendCapKey } from "./model";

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
 * Answers kept on the phone under the account: start areas and the usual spend (nothing reads them on the
 * server yet). The taste picks are kept here too, for Settings, and also go to the API.
 */
export interface LocalAnswers {
  areas: string[];
  tastes: string[];
  budget: BudgetKey | null;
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

export type Food = { diet: string[]; allergies: string[] };

const foodBody = (needs: string[], other?: Food) => {
  const n = needsToSensitive(needs);
  return sensitiveBody({ diet: [...n.diet, ...(other?.diet ?? [])], allergies: [...n.allergies, ...(other?.allergies ?? [])] });
};

/** The food needs alone, after the C-SEN yes: sent at each tap, so the account always holds what the page shows. */
export async function saveFoodNeeds(d: Pick<SaveDeps, "api">, needs: string[], other?: Food): Promise<void> {
  await d.api.call("putMySensitive", { body: foodBody(needs, other) });
}

/** Area IDs for the slugs. An area the server does not have is an error: a limit is never dropped quietly. */
async function areaIds(api: Client, slugs: string[]): Promise<string[]> {
  if (slugs.length === 0) return [];
  const { areas } = await api.call("listAreas", { query: { city: "nairobi" } });
  return slugs.map((slug) => {
    const a = areas.find((x) => x.slug === slug);
    if (!a) throw new Error("An area is missing from the server's list.");
    return a.id;
  });
}

/**
 * Three quick taps (v3 `taste-needs`). Food needs are saved only after the C-SEN yes; without it nothing
 * about them is sent (docs/legal/07: explicit consent). The spending limit and the areas are not health or
 * belief facts, so they are saved whatever that answer was. Nothing picked and nothing saved before
 * (`limitsSaved`): nothing is sent.
 */
export async function saveNeeds(
  d: SaveDeps,
  draft: Pick<Draft, "needs" | "savedNeeds" | "sensitiveConsent" | "spendCap" | "avoid" | "limitsSaved">,
  other?: Food,
): Promise<void> {
  const food = draft.sensitiveConsent === true && !(draft.savedNeeds && sameKeys(draft.savedNeeds, draft.needs));
  const cap = capMinor(draft.spendCap);
  const limits = draft.limitsSaved || cap !== null || draft.avoid.length > 0;
  if (!food && !limits) return;
  await d.api.call("putMySensitive", {
    body: {
      ...(food ? foodBody(draft.needs, other) : {}),
      ...(limits ? { maxSpendMinor: cap, ...(cap === null ? {} : { currency: "KES" }), cantTravelAreaIds: await areaIds(d.api, draft.avoid) } : {}),
    },
  });
}

/** What the account already holds for this page (sign-up closed half-way and opened again). */
export interface SavedAnswers {
  /** The C-SEN answer on the account. Null: never answered. */
  consent: boolean | null;
  /** Null without a standing C-SEN yes. */
  needs: string[] | null;
  other: Food;
  /** Null when no limit is saved, or when this page has no chip for one of them. */
  limits: { spendCap: SpendCapKey | null; avoid: string[] } | null;
}

export async function readSaved(d: Pick<SaveDeps, "api">): Promise<SavedAnswers> {
  const [{ sensitive: s }, { consents }] = await Promise.all([d.api.call("getMySensitive"), d.api.call("listConsents")]);
  const consent = consents.find((c) => c.type === C_SEN.type)?.granted ?? null;
  const yes = consent === true;
  const out: SavedAnswers = { consent, needs: s && yes ? sensitiveToNeeds(s) : null, other: s && yes ? otherFood(s) : { diet: [], allergies: [] }, limits: null };
  if (!s || (s.maxSpendMinor === null && s.cantTravelAreaIds.length === 0)) return out;
  const cap = s.maxSpendMinor === null ? null : SPEND_CAPS.find((x) => capMinor(x.key) === s.maxSpendMinor)?.key;
  const areas = s.cantTravelAreaIds.length ? (await d.api.call("listAreas", { query: { city: "nairobi" } })).areas : [];
  const avoid = s.cantTravelAreaIds.map((id) => areas.find((a) => a.id === id)?.slug);
  if (cap !== undefined && avoid.every((x): x is string => x !== undefined)) out.limits = { spendCap: cap, avoid };
  return out;
}

/** The page's answers once the account has been read: what the person changed here stands, unless the account says otherwise. */
export function withSaved(cur: Draft, s: SavedAnswers): Partial<Draft> {
  const limits: Partial<Draft> = {
    ...(s.limits && cur.spendCap === null && cur.avoid.length === 0 && !cur.limitsSaved ? s.limits : {}),
    limitsSaved: cur.limitsSaved || s.limits !== null,
  };
  // A question about food is open: its answer comes first.
  if (cur.pendingNeed !== null) return limits;
  // Turned off somewhere else (Me, Privacy). That deleted the limits too, so they are not put back.
  if (cur.sensitiveConsent === true && s.consent === false)
    return { needs: [], savedNeeds: null, sensitiveConsent: false, foodUnsure: false, spendCap: null, avoid: [], limitsSaved: false, ...(s.limits ? { ...s.limits, limitsSaved: true } : {}) };
  if (cur.foodUnsure) return { ...limits, needs: s.needs ?? [], savedNeeds: s.consent ? (s.needs ?? []) : null, sensitiveConsent: s.consent, foodUnsure: false };
  if (cur.sensitiveConsent === true) return { ...limits, savedNeeds: s.needs };
  if (cur.sensitiveConsent === null && s.needs) return { ...limits, needs: s.needs, savedNeeds: s.needs, sensitiveConsent: true };
  return limits;
}
