/**
 * Whose plan alerts come to this phone. The API sends a person's alerts to every phone listed under their account, so
 * when a session ends here two things happen: the API is asked to take this phone off the list (`dropPush`, while the
 * session still works), and the phone itself stops taking pushes (`stopPush`). The second is noted first and tried again
 * at the next start or sign-in (`settlePush`): on Android it can need a connection.
 */
import type { Client } from "@tonightly/contracts";
import { APP_VERSION, PLATFORM } from "./config";
import type { Kv } from "./kv";
import { pushAllowed, pushToken, unregisterPush } from "./notifications";

/** This phone's ID in the API's list, and whose list: `{ userId, deviceId }`. */
export const PUSH_KEY = "tonightly.push";
/** Written before pushes are stopped, and removed once they are, or once the next person's own registration took over. */
export const PUSH_STOP_KEY = "tonightly.push-stop";
/** A step that never answers holds up the next one, and a sign-out, for this long at most. */
const WAIT_MS = 5_000;

/** Goes up whenever a session ends here, so a registration still on its way for that person is undone. */
let ends = 0;
/** One step at a time: a stop that is late must not switch off the next person's pushes. */
let line: Promise<unknown> = Promise.resolve();

const atMost = (p: Promise<unknown>): Promise<void> => {
  let t: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<void>((go) => (t = setTimeout(go, WAIT_MS)));
  return Promise.race([p.then(() => undefined, () => undefined), late]).finally(() => clearTimeout(t));
};

function next<T>(fn: () => Promise<T>): Promise<T> {
  const run = line.then(fn);
  line = atMost(run);
  return run;
}

async function register(api: Client, kv: Kv, userId: string | null, token: string, when: number): Promise<boolean> {
  if (!userId || when !== ends) return false;
  const r = await api.call("registerDevice", { body: { pushToken: token, platform: PLATFORM, appVersion: APP_VERSION } });
  const deviceId = r?.device?.id;
  if (when !== ends) {
    // They signed out while this was on its way.
    if (deviceId) await api.call("removeDevice", { params: { deviceId } }).catch(() => undefined);
    return false;
  }
  // The address is this person's at the API now, and nobody else's: nothing is left to stop.
  await kv.remove(PUSH_STOP_KEY).catch(() => undefined);
  if (deviceId) await kv.set(PUSH_KEY, JSON.stringify({ userId, deviceId })).catch(() => undefined);
  return true;
}

/**
 * Puts this phone on the list of the account signed in, and keeps its ID there, to take it off again at sign-out.
 * True when the phone is on the list; false when the session ended first. Throws when the API did not take it.
 */
export function registerPush(api: Client, kv: Kv, userId: string | null, token: string): Promise<boolean> {
  const when = ends;
  return next(() => register(api, kv, userId, token, when));
}

/** Before a sign-out, while the session still works: the API takes this phone off the person's list. Best effort. */
export function dropPush(api: Client, kv: Kv, userId: string): Promise<void> {
  ends++;
  return atMost(
    next(async () => {
      const kept = JSON.parse((await kv.get(PUSH_KEY)) ?? "null") as { userId?: unknown; deviceId?: unknown } | null;
      if (kept?.userId !== userId || typeof kept.deviceId !== "string") return;
      await api.call("removeDevice", { params: { deviceId: kept.deviceId } });
    }),
  );
}

async function stopNow(kv: Kv): Promise<void> {
  await unregisterPush();
  await kv.remove(PUSH_STOP_KEY);
}

/** A session ended here: the phone takes no more pushes. Throws when that failed; the note then stays. */
export async function stopPush(kv: Kv): Promise<void> {
  ends++;
  const noted = kv.set(PUSH_STOP_KEY, "1").catch(() => undefined);
  await next(async () => {
    await noted;
    await stopNow(kv);
  });
}

/**
 * At app start and after a sign-in. First finishes a stop that failed. Then, for someone who said yes to plan updates and
 * whose phone allows them, puts the phone on their list again: a sign-out took it off. It never asks for anything.
 */
export function settlePush(api: Client, kv: Kv, userId: string | null): Promise<void> {
  const when = ends;
  return next(async () => {
    if (await kv.get(PUSH_STOP_KEY).catch(() => null)) await stopNow(kv).catch(() => undefined);
    if (!userId || when !== ends || !(await pushAllowed())) return;
    const { consents } = await api.call("listConsents");
    if (!consents.find((c) => c.type === "notifications")?.granted || when !== ends) return;
    const token = await pushToken();
    if (token) await register(api, kv, userId, token, when);
  }).catch(() => undefined);
}
