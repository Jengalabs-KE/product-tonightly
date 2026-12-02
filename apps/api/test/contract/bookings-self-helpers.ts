/**
 * Shared set-up for the G4 contract tests: a locked plan with an organiser, a member who is not the
 * organiser, a web guest in the plan and a stranger outside it. Made-up people and places only.
 */
import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { mountSelfBookings } from "../../src/modules/bookings/self";
import { seedPlaces, signIn, tomorrowEvening, type Caller, type TestEnv } from "../helpers";

export type Person = Caller & { userId: string };

export interface Crew {
  org: Person;
  member: Person;
  guest: Person;
  outsider: Person;
  planId: string;
  placeId: string;
  /** Tomorrow evening, inside the plan's window (16:30 UTC = 19:30 in Nairobi). */
  slot: string;
}

const mounted = new WeakSet<object>();

/** Mounts the G4 table on the test app once (src/app.ts does not mount it yet: README). */
export function mountG4(env: TestEnv): void {
  if (mounted.has(env.app)) return;
  mountSelfBookings(env.app, env.deps);
  mounted.add(env.app);
}

export async function lockedPlan(env: TestEnv, opts: { priceMinor?: number } = {}): Promise<Crew> {
  mountG4(env);
  const org = await signIn(env);
  const member = await signIn(env);
  const guest = await signIn(env, { guest: "Test Guest" });
  const outsider = await signIn(env);
  const t = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t } });
  await member.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await guest.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
  const [placeId] = await seedPlaces(env, 1, { priceMinor: opts.priceMinor ?? 200_000 });
  return { org, member, guest, outsider, planId: plan.id, placeId: placeId!, slot: t.proposedWindow.start };
}

/** A response body, read loosely in tests (the binder already checked it against the contract). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test-only reading of checked JSON
type Json = any;

/** A raw call; returns the status and the parsed body. */
export async function call(who: Caller, method: string, path: string, body?: unknown): Promise<{ status: number; json: Json }> {
  const res = await who.raw(method, path, body);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

export async function ok(who: Caller, method: string, path: string, body?: unknown, status = 200): Promise<Json> {
  const r = await call(who, method, path, body);
  if (r.status !== status) throw new Error(`${method} ${path}: expected ${status}, got ${r.status} ${JSON.stringify(r.json)}`);
  return r.json;
}

export async function refused(who: Caller, method: string, path: string, status: number, code?: string, body?: unknown): Promise<void> {
  const r = await call(who, method, path, body);
  expect(r.status, `${method} ${path} -> ${JSON.stringify(r.json)}`).toBe(status);
  if (code) expect(r.json.error.code).toBe(code);
}

export async function planStatus(env: TestEnv, planId: string): Promise<string> {
  const [p] = await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`;
  return p!.status;
}

export async function logCount(env: TestEnv, bookingId: string): Promise<number> {
  const [r] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.booking_events where booking_id = ${bookingId}`;
  return r!.n;
}

/** Rows anywhere that would mean something was sent or queued to send. */
export async function sentCounts(env: TestEnv): Promise<Record<string, number>> {
  const [r] = await env.admin.sql<Record<string, number>[]>`
    select (select count(*)::int from public.notifications) as notifications,
           (select count(*)::int from public.booking_messages) as booking_messages,
           (select count(*)::int from public.job_timers) as job_timers,
           (select count(*)::int from public.agent_actions) as agent_actions,
           (select count(*)::int from public.bookings) as bookings`;
  return r!;
}

/** A booking code no other test row has (TNL- and six letters or digits). */
export const testCode = () => `TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;

export function record(c: Crew, over: Record<string, unknown> = {}) {
  return { route: "call", placeId: c.placeId, slot: c.slot, partySize: 4, ...over };
}
