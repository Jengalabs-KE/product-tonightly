/**
 * The phone's alerts for the home safe check. The phone may answer late or never, and the person taps on: the last
 * change always wins. Kept outside the pages, because the night page and the home safe page both change them.
 *
 * Every change goes to the phone at once, also while an older one is still out: "I'm home" waits for nothing. When an
 * older one ends after a newer one was made, the newest is given to the phone again, so nothing of the old one stays.
 */
import type { Kv } from "@/src/shell/kv";
import { forgetWithPerson } from "@/src/shell/personMemory";
import type { HomeSafeSettings } from "../logic/homeSafe";
import type { NightDevice } from "./device";
import { readCheck, readIndex } from "./store";

/** After this long without an answer the page says that the phone has not set the alerts. A later answer still counts. */
export const PHONE_WAIT_MS = 5_000;

export interface AlertChange {
  planId: string;
  /** When to alert. None: every alert of this plan goes. */
  times: readonly number[];
  /** What the phone keeps must be written first: a sign-out finds the alerts to cancel by it. Refused: none is set. Taking alerts away does not wait for it. */
  saved: Promise<unknown>;
  /** The same alerts once more, not a change: what is on the phone may stay if it won't take them. */
  again: boolean;
  /** False once this account has left the phone: no alert may come up for the next person. */
  here(): boolean;
}
type Given = AlertChange & { /** The phone answered, or its time is up. */ heard(): void };

interface Newest {
  change: Given | null;
  /** The last word on the newest alerts. Null while there is none. */
  word: boolean | null;
  /** The pages that show this check. Every one of them hears, whichever page the change came from. */
  pages: Set<(on: boolean) => void>;
  /** How many real changes were made. */
  changes: number;
  /** Who waits to hear whether the newest alerts are set. */
  waiting: Array<(on: boolean) => void>;
}
// By device, so nothing is shared between two of them. A plan's id says which plans the person has.
let byDevice = new WeakMap<object, Map<string, Newest>>();
forgetWithPerson(() => { byDevice = new WeakMap(); });

function newestOf(device: NightDevice, planId: string): Newest {
  let plans = byDevice.get(device);
  if (!plans) byDevice.set(device, (plans = new Map()));
  let n = plans.get(planId);
  if (!n) plans.set(planId, (n = { change: null, word: null, pages: new Set(), changes: 0, waiting: [] }));
  return n;
}

/** Goes up with every change: whoever reads the phone's storage first can see whether a tap came in between. */
export const changesMade = (device: NightDevice, planId: string): number => newestOf(device, planId).changes;

/** The last word on the newest alerts, null while there is none. */
export const alertsWord = (device: NightDevice, planId: string): boolean | null => newestOf(device, planId).word;

/** Whether the alerts are set: told for the newest change only, and again when a late answer says otherwise. */
export function onAlerts(device: NightDevice, planId: string, fn: (on: boolean) => void): () => void {
  const { pages } = newestOf(device, planId);
  pages.add(fn);
  return () => void pages.delete(fn);
}

function tell(newest: Newest, change: Given, on: boolean): void {
  change.heard();
  newest.word = on;
  if (change.times.length) newest.pages.forEach((fn) => fn(on));
  newest.waiting.splice(0).forEach((fn) => fn(on));
}

async function give(device: NightDevice, newest: Newest, change: Given): Promise<void> {
  const { planId, times } = change;
  const off = () => device.cancelAlerts(planId).catch(() => undefined);
  let on = false;
  if (times.length && change.here()) {
    on = await device.scheduleAlerts(planId, times, { title: "Home safe?", body: "Tap to let your crew know you got home.", url: `tonightly://plan/${planId}/home-safe` }).catch(() => false);
    // Signed out meanwhile: an alert must not come up for the next person.
    if (!change.here()) on = false;
    // Nor one for a time that no longer holds.
    if (!change.here() || (!on && !change.again)) await off();
  } else await off();
  if (newest.change === change) tell(newest, change, on);
  else if (newest.change) await give(device, newest, newest.change);
}

/** Gives one change to the phone. Resolves with the first word on the newest alerts: set, or not (also when no answer comes in time). */
export function changeAlerts(device: NightDevice, asked: AlertChange): Promise<boolean> {
  const newest = newestOf(device, asked.planId);
  const change: Given = { ...asked, heard: () => clearTimeout(late) };
  const late = setTimeout(() => { if (newest.change === change) tell(newest, change, false); }, PHONE_WAIT_MS);
  newest.change = change;
  newest.word = null;
  if (!asked.again) newest.changes++;
  const word = new Promise<boolean>((r) => newest.waiting.push(r));
  const go = () => (newest.change === change ? give(device, newest, change) : undefined);
  // The phone would not keep the check: no alert for it. Whoever asked gives what is kept instead.
  void (change.times.length ? change.saved : Promise.resolve()).then(go, () => undefined);
  return word;
}

/** Answered or off: no alert of this check may be left on the phone. */
export const checkDone = (s: HomeSafeSettings): boolean => !s.on || s.homeAt !== null;

/**
 * When the app opens: what the phone may still hold of a check that is answered or off is taken away once more, as a
 * phone may not have done it when it was told to. Nothing waits for the phone's answer.
 */
export async function takeAwayDone(kv: Kv, device: NightDevice, userId: string): Promise<void> {
  for (const planId of await readIndex(kv, userId).catch(() => [])) {
    const before = changesMade(device, planId);
    const s = await readCheck(kv, userId, planId);
    // A tap meanwhile knows better than what was read.
    if (s && checkDone(s) && changesMade(device, planId) === before) {
      void changeAlerts(device, { planId, times: [], saved: Promise.resolve(), again: true, here: () => false });
    }
  }
}
