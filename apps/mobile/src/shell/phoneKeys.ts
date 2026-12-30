/**
 * Every key this app keeps on the phone, and what happens to it when a session ends here. One list, so nothing is
 * forgotten: `phoneKeys.test.ts` fails when the code writes a key that is not in it.
 *
 * Adding a key? Put its builder here. "account" and "shared" keys then go by themselves at every sign-out. A key per
 * account and plan ("plan") also needs its feature's own index and forget function, because the keychain cannot list
 * what it holds.
 */
import { askKeys } from "@/src/features/ask/model/caps";
import { aiKey } from "@/src/features/ask/aiConsent";
import { areaKey } from "@/src/features/explore/hub/location";
import { SAVE_LINK_KEY } from "@/src/features/explore/saveLink/kept";
import { forgetNightData, nightKeys } from "@/src/features/night/data/store";
import { NOT_TOLD_KEY } from "@/src/features/night/data/notTold";
import { PHONE_SAVES_KEY } from "@/src/features/onboarding/phoneKept";
import { PHONE_PLAN_KEYS } from "@/src/features/onboarding/phonePlans";
import { termsKey } from "@/src/features/onboarding/terms";
import { forgetPlanData, outboxKeys } from "@/src/features/plan/data/outbox";
import { remindSheetKey } from "@/src/features/plan/data/remindSheet";
import { REDUCE_MOTION_KEY, THEME_KEY } from "@/src/features/settings/appearance";
import { LOW_DATA_KEY } from "@/src/features/settings/lowData";
import { afterSaveKeys } from "@/src/features/suggest/afterSave/controller";
import { todayPlanKey } from "@/src/features/tonight/planHeld";
import { DEVICE_ID_KEY } from "./device";
import { removeKeys, type Kv } from "./kv";
import { LEAVING_KEY, type PhoneData } from "./leaving";
import { accountKeys, FIRST_OPEN_KEY, PENDING_KEY, RETURN_KEY } from "./prefs";
import { PUSH_KEY, PUSH_STOP_KEY } from "./push";
import { SESSION_KEY } from "./session";

/**
 * - `account`: the account's ID is in the key. Goes.
 * - `plan`: the account's and a plan's ID are in the key. Goes, through the feature's index.
 * - `owner`: one key per phone whose value names its account. Goes when it is this account's.
 * - `told`: one key per phone whose value names its account. Stays for that person when the session ended by itself;
 *   goes when they chose to sign out, or anyone else signs in (night/data/notTold.ts).
 * - `shared`: no account in the key, but the last person left it (kept while signed out). Goes.
 * - `phone`: about the phone, not a person. Stays.
 */
export type KeyScope = "account" | "plan" | "owner" | "told" | "shared" | "phone";
export interface PhoneKey {
  scope: KeyScope;
  key: (userId: string, planId: string) => string;
  what: string;
}

/** `who` for someone signed out, as the features write it. */
const DEVICE = "device";
const OUT = "out";

/** A function, not a constant: the features above import the shell too, so nothing may be read while modules load. */
export function phoneKeys(): PhoneKey[] {
  const k = (scope: KeyScope, what: string, key: PhoneKey["key"]): PhoneKey => ({ scope, what, key });
  return [
    k("owner", "the sign-in: refresh token and account", () => SESSION_KEY),
    k("owner", "whose sign-up is not finished", () => PENDING_KEY),
    k("owner", "this phone's ID in the API's list of push addresses", () => PUSH_KEY),
    k("told", "an \"I'm home\" the crew never had: the plan and the time", () => NOT_TOLD_KEY),
    k("account", "sign-up answers so far", (u) => accountKeys.onboardingDraft(u)),
    k("account", "answers kept on this phone", (u) => accountKeys.localAnswers(u)),
    k("account", "when they said Not now to the old age question (asked no more; kept so an old value is cleared)", (u) => accountKeys.ageLater(u)),
    k("account", "the terms they accepted, and whether the API has it", (u) => termsKey(u)),
    k("account", "after-save tray on or off", (u) => afterSaveKeys.settings(u)),
    k("account", "when the after-save tray last showed", (u) => afterSaveKeys.lastTray(u)),
    k("account", "questions to Tilly today", (u) => askKeys.caps(u)),
    k("account", "microphone answer", (u) => askKeys.mic(u)),
    k("account", "AI helper answer", (u) => aiKey(u)),
    k("account", "picked area", (u) => areaKey(u)),
    k("account", "that Today had a plan card, so its room is kept while it loads", (u) => todayPlanKey(u)),
    k("account", "plans whose reminder limit was shown", (u) => remindSheetKey(u)),
    k("account", "trusted contact: name and number", (u) => nightKeys.contact(u)),
    k("account", "list of plans with night data", (u) => nightKeys.index(u)),
    k("account", "list of plans with waiting votes", (u) => outboxKeys.index(u)),
    k("plan", "night card", (u, p) => nightKeys.card(u, p)),
    k("plan", "home-safe check", (u, p) => nightKeys.homeSafe(u, p)),
    k("plan", "Square up, with its pay-to number", (u, p) => nightKeys.squareUp(u, p)),
    k("plan", "travel time", (u, p) => nightKeys.travel(u, p)),
    k("plan", "waiting votes", (u, p) => outboxKeys.votes(u, p)),
    ...PHONE_PLAN_KEYS.map((key) => k("shared", "a plan kept before there is an account", () => key)),
    k("shared", "a link and picked place waiting for sign-in", () => SAVE_LINK_KEY),
    k("shared", "saves kept before there is an account", () => PHONE_SAVES_KEY),
    k("shared", "a link waiting for sign-in: its path and when", () => RETURN_KEY),
    k("shared", "after-save tray on or off, signed out", () => afterSaveKeys.settings(DEVICE)),
    k("shared", "when the tray last showed, signed out", () => afterSaveKeys.lastTray(DEVICE)),
    k("shared", "microphone answer, signed out", () => askKeys.mic(DEVICE)),
    k("shared", "AI helper answer, signed out", () => aiKey(DEVICE)),
    k("shared", "picked area, signed out", () => areaKey(OUT)),
    k("phone", "questions today, signed out: a count, so signing out gives no new ones", () => askKeys.caps(DEVICE)),
    k("phone", "the first-open page was shown", () => FIRST_OPEN_KEY),
    k("phone", "random ID of this install, for the API's limits", () => DEVICE_ID_KEY),
    k("phone", "smaller photos", () => LOW_DATA_KEY),
    k("phone", "light or dark", () => THEME_KEY),
    k("phone", "reduce motion", () => REDUCE_MOTION_KEY),
    k("phone", "pushes still to be stopped; goes when that is done", () => PUSH_STOP_KEY),
    k("phone", "accounts still being cleared; goes when that is done", () => LEAVING_KEY),
  ];
}

/** Keys with no account in their name that the last person may have left. */
const sharedKeys = (): string[] => phoneKeys().filter((x) => x.scope === "shared").map((x) => x.key("", ""));

/**
 * Removes everything the phone keeps for one account, and its home-safe alerts. Every part is tried even when another
 * fails; it throws when anything may still be there, so the caller tries again later.
 */
async function forgetAccount(kv: Kv, userId: string): Promise<void> {
  const indexes = new Set([nightKeys.index(userId), outboxKeys.index(userId)]); // the two features remove these last
  const owned = async (key: string) => {
    const v = await kv.get(key);
    if (v !== null && v.includes(userId)) await kv.remove(key);
  };
  const all = phoneKeys();
  const done = await Promise.allSettled([
    ...all.filter((x) => x.scope === "owner").map((x) => owned(x.key(userId, ""))),
    removeKeys(kv, all.filter((x) => x.scope === "account").map((x) => x.key(userId, "")).filter((key) => !indexes.has(key))),
    forgetNightData(kv, userId),
    forgetPlanData(kv, userId),
  ]);
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
}

/** What the app's store clears when a session ends (`bootShell` hands it over). */
export const phoneData: PhoneData = { forgetAccount, sharedKeys };
