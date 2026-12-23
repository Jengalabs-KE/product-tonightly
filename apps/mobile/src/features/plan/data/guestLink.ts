/**
 * A plan's link opened in the app (plan/25): the guest calls, and the place this phone holds on a plan.
 *
 * A guest has no account. The API gives a token once, at the join, and it is the only proof of who answered, so it is
 * kept in the phone's secure store. Someone signed in keeps theirs under their account, so the next person who signs
 * in never sees or changes it; one made signed out stays with the phone until a session on it ends.
 */
import type { Client, ResponseOf } from "@tonightly/contracts";
import { makeClient, sessionClient } from "@/src/shell/api";
import type { Kv } from "@/src/shell/kv";
import type { ShellDeps } from "@/src/shell/Shell";

export type GuestCardData = ResponseOf<"getGuestPlan">;

const OUT = "out";
export const linkKey = (who: string) => `tonightly.plan.links.${who}`;
/** Newest first. The store takes small values only, and a link ends days after its plan. */
const KEEP = 12;
type Kept = Array<{ code: string; token: string }>;

async function read(kv: Kv, who: string): Promise<Kept> {
  try {
    const v: unknown = JSON.parse((await kv.get(linkKey(who))) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is Kept[number] => typeof x?.code === "string" && typeof x?.token === "string") : [];
  } catch {
    return [];
  }
}
async function write(kv: Kv, who: string, list: Kept): Promise<void> {
  if (list.length) await kv.set(linkKey(who), JSON.stringify(list.slice(0, KEEP)));
  else await kv.remove(linkKey(who));
}

/** `mine`: the reader made it as they are now. Otherwise it was made on this phone signed out, and only they can say whose it is. */
export interface HeldPlace { token: string; mine: boolean }

export async function heldPlace(kv: Kv, userId: string | null, code: string): Promise<HeldPlace | null> {
  const own = (await read(kv, userId ?? OUT)).find((x) => x.code === code);
  if (own) return { token: own.token, mine: true };
  const phone = userId ? (await read(kv, OUT)).find((x) => x.code === code) : undefined;
  return phone ? { token: phone.token, mine: false } : null;
}

export async function keepPlace(kv: Kv, userId: string | null, code: string, token: string): Promise<void> {
  const who = userId ?? OUT;
  await write(kv, who, [{ code, token }, ...(await read(kv, who)).filter((x) => x.code !== code)]);
}

/** The place itself stays on the plan; this phone can no longer change it. */
export async function dropPlace(kv: Kv, userId: string | null, code: string): Promise<void> {
  for (const who of new Set([userId ?? OUT, OUT])) {
    const list = await read(kv, who);
    if (list.some((x) => x.code === code)) await write(kv, who, list.filter((x) => x.code !== code));
  }
}

/** A client for the guest routes. It never carries the account: a guest route is told of a guest only. */
export const guestClient = (s: Pick<ShellDeps, "deviceId" | "net">, token: string | null): Client =>
  makeClient(() => null, { ...s.net, deviceId: s.deviceId, headers: token ? { "x-guest-token": token } : undefined });

/** The account's client, which also shows the API the guest place this phone holds (for "move it to my account"). */
export const claimingClient = (s: Pick<ShellDeps, "deviceId" | "net" | "session">, token: string): Client =>
  sessionClient(s.session, { ...s.net, deviceId: s.deviceId, headers: { "x-guest-tokens": token } });

// Answering as yourself --------------------------------------------------------------------------

export type SelfResult =
  | { kind: "joined"; planId: string; note: string | null }
  /** The organiser lets people in one by one. */
  | { kind: "asked" }
  | { kind: "leave"; organiser: string | null }
  | { kind: "stopped"; note: string }
  /** The organiser changed the question since the page was drawn: nothing was sent. */
  | { kind: "changed" };

/** A signed-in person's Yes or No: they join as themself, then the answer is saved as theirs. The web's rule (asSelf.ts). */
export async function answerAsSelf(api: Client, guest: Client, code: string, state: "in" | "out", rev: number, words: (e: unknown) => string, leaveFirst?: boolean): Promise<SelfResult> {
  // Joining says "in", so an answer to an old question must stop before it.
  if ((await guest.call("getGuestPlan", { params: { linkCode: code } })).iDecide?.rev !== rev) return { kind: "changed" };
  const r = await api.call("joinPlan", { body: { linkCode: code, ...(leaveFirst === undefined ? {} : { leaveFirst }), ...(state === "out" ? { answer: "out" as const } : {}) } });
  const asked = readJoin(r);
  if (asked) return asked;
  try {
    await api.call("setMyState", { params: { planId: r.planId }, body: { state, rev } });
    return { kind: "joined", planId: r.planId, note: null };
  } catch (e) {
    return { kind: "joined", planId: r.planId, note: `You're on the plan, but your answer didn't save. ${words(e)}` };
  }
}

/** Moves the place this phone holds to the account, as it stands. */
export async function claimPlace(api: Client, code: string): Promise<SelfResult> {
  const r = await api.call("joinPlan", { body: { linkCode: code, guestPlace: "mine", answer: "keep" } });
  return readJoin(r) ?? { kind: "joined", planId: r.planId, note: null };
}

/** What stands between a join and the plan, or null. */
export function readJoin(r: ResponseOf<"joinPlan">): SelfResult | null {
  if (r.leaveFirstQuestion) return { kind: "leave", organiser: r.leaveFirstQuestion.firstOrganiserFirstName };
  if (r.notOnPlan === "no_guest_place" || r.guestPlaceQuestion) return { kind: "stopped", note: "There is nothing left here to move to your account. Have a look at the plan, then answer." };
  if (r.notOnPlan) return { kind: "stopped", note: r.notOnPlan === "request_withdrawn" ? "You're not asking to join this plan any more." : "You're not on this plan yet, so there is nothing to cancel." };
  return r.joinApproved ? null : { kind: "asked" };
}
