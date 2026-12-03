/**
 * Shared set-up for the booking agent's database tests: a decided Plan with an organiser, a member who
 * is not the organiser, a web guest and a stranger; a made-up place that opted in to WhatsApp (a number
 * in the reserved fake range); a fake gateway and a fake reader. No real venue, number or message.
 */
import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { seedPlaces, signIn, tomorrowEvening, type Caller, type TestEnv } from "../../../../test/helpers";
import { configureBookingAgent, handleGatewayEvent } from "../store";
import type { GatewayPort, GatewaySendResult, OutboundRequest } from "../../../../../../services/agents/src/booking/gateway-port";
import type { ReadResult } from "../../../../../../services/agents/src/booking/read-reply";
import type { BookingRulesConfig } from "../../../../../../services/agents/src/booking/rules";
import type { VenueAnswer, VenueReply } from "../../../../../../services/agents/src/booking/state-machine";

export type Person = Caller & { userId: string };

/** The sending window and the desk open all day, so the tests do not depend on the hour they run. */
export const OPEN_RULES: BookingRulesConfig = {
  sendFromHour: 0,
  sendToHour: 24,
  deskHours: { days: [0, 1, 2, 3, 4, 5, 6], fromHour: 0, toHour: 24 },
  sendOnlyInDeskHours: false,
};

/** The sending window never open now: a tap is queued for the next opening (midnight, local). */
export const CLOSED_RULES: BookingRulesConfig = { ...OPEN_RULES, sendFromHour: 0, sendToHour: 0 };

/** The gateway's send layer, in memory. Answers in the order queued; then accepts. */
export class FakeGateway implements GatewayPort {
  readonly sent: OutboundRequest[] = [];
  readonly answers: ("accept" | "temp" | "perm")[] = [];
  private n = 0;
  async send(req: OutboundRequest): Promise<GatewaySendResult> {
    this.sent.push(req);
    const a = this.answers.shift() ?? "accept";
    if (a === "temp") return { status: "failed_temp", detail: "test: busy" };
    if (a === "perm") return { status: "failed_perm", reason: "test: refused" };
    this.n += 1;
    return { status: "accepted", messageId: `wamid.test.${randomUUID().slice(0, 8)}.${this.n}` };
  }
  steps(bookingId: string): string[] {
    return this.sent.filter((s) => s.bookingId === bookingId).map((s) => s.step);
  }
}

/**
 * A reader for test words only: YES, MAYBE (an unsure yes), NO, STOP, ?? (unclear), DEPOSIT, and
 * "TIME <iso>" (another time). The real reader is `read-reply.ts`, tested in services/agents.
 */
export const fakeReader = async (input: { messageId: string; content: { type: string; text?: string } }): Promise<ReadResult> => {
  const text = input.content.type === "text" ? (input.content.text ?? "") : "";
  const base = (answer: VenueAnswer, confidence: number, extra: Partial<VenueReply> = {}): ReadResult => ({
    event: { type: "venue_reply", messageId: input.messageId, answer, confidence, ...extra },
    by: "rules",
    flagged: false,
  });
  if (text === "YES") return base("YES", 0.97);
  if (text === "MAYBE") return base("YES_UNSURE", 0.6);
  if (text === "NO") return base("NO", 0.97);
  if (text === "STOP") return base("STOP", 1);
  if (text === "DEPOSIT") return base("DEPOSIT", 0.95, { deposit: { amountMinor: 200_000, currency: "KES" } });
  if (text.startsWith("TIME ")) return base("OTHER_TIME", 0.95, { offer: { slot: text.slice(5) } });
  return base("UNCLEAR", 0.3);
};

export function useFakes(): { gateway: FakeGateway; restore: () => void } {
  const gateway = new FakeGateway();
  const restore = configureBookingAgent({ gateway, reader: fakeReader as never, rules: OPEN_RULES });
  return { gateway, restore };
}

export interface Crew {
  org: Person;
  member: Person;
  guest: Person;
  outsider: Person;
  planId: string;
  placeId: string;
  slot: string;
}

/** A decided Plan (status `locked`) and one opted-in place. */
export async function decidedPlan(env: TestEnv, opts: { optIn?: boolean } = {}): Promise<Crew> {
  const org = await signIn(env);
  const member = await signIn(env);
  const guest = await signIn(env, { guest: "Test Guest" });
  const outsider = await signIn(env);
  const t = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...t } });
  await member.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await guest.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  await env.admin.sql`update public.plans set status = 'locked' where id = ${plan.id}`;
  const [placeId] = await seedPlaces(env, 1);
  if (opts.optIn !== false) {
    await env.admin.sql`
      insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref)
      values (${placeId!}, ${"+2540001" + String(Math.floor(Math.random() * 100_000)).padStart(5, "0")}, now(), 'desk_call', 'test')`;
  }
  return { org, member, guest, outsider, planId: plan.id, placeId: placeId!, slot: t.proposedWindow.start };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test-only reading of checked JSON
type Json = any;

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

export async function refused(who: Caller, method: string, path: string, status: number, code?: string, body?: unknown): Promise<Json> {
  const r = await call(who, method, path, body);
  expect(r.status, `${method} ${path} -> ${JSON.stringify(r.json)}`).toBe(status);
  if (code) expect(r.json.error.code).toBe(code);
  return r.json;
}

/** A draft for tomorrow evening, for 4, at the crew's place. */
export async function draft(c: Crew, over: Record<string, unknown> = {}): Promise<Json> {
  const r = await ok(c.org, "POST", "/bookings", { planId: c.planId, placeId: c.placeId, slot: c.slot, partySize: 4, tableName: "Testname", ...over }, 201);
  return r.booking;
}

/** The organiser's tap: an approval for exactly the sheet's details, then the route. */
export async function approve(who: Person, bookingId: string, action: string, details: Record<string, unknown>): Promise<string> {
  const r = await who.client.call("createApproval", { body: { action: action as never, targetTable: "bookings", targetId: bookingId, details: details as never } });
  return r.approval.id;
}

export async function send(c: Crew, bookingId: string): Promise<Json> {
  const v = await ok(c.org, "GET", `/bookings/${bookingId}`);
  const approvalId = await approve(c.org, bookingId, "booking_send", v.booking.sheets.send);
  return ok(c.org, "POST", `/bookings/${bookingId}/send`, { approvalId });
}

/** The WhatsApp ID the gateway gave the request (to reply to it, or report its status). */
export async function requestWaId(env: TestEnv, bookingId: string): Promise<string> {
  const [m] = await env.admin.sql<{ waMessageId: string }[]>`
    select wa_message_id from public.booking_messages where booking_id = ${bookingId} and dedupe_key like '%:request:%'`;
  return m!.waMessageId;
}

let inboundN = 0;
/** A venue's message about a booking, as B22's gateway would hand it over. */
export async function venueSays(env: TestEnv, c: Crew, bookingId: string, text: string) {
  inboundN += 1;
  const replyTo = await requestWaId(env, bookingId);
  return handleGatewayEvent(env.deps, { kind: "message", messageId: `wamid.in.${randomUUID().slice(0, 8)}.${inboundN}`, placeId: c.placeId, replyTo, content: { type: "text", text } }, text);
}

export async function status(env: TestEnv, waMessageId: string, s: "delivered" | "read" | "failed") {
  return handleGatewayEvent(env.deps, { kind: "status", messageId: waMessageId, status: s });
}

export async function state(env: TestEnv, bookingId: string): Promise<string> {
  const [b] = await env.admin.sql<{ state: string }[]>`select state from public.bookings where id = ${bookingId}`;
  return b!.state;
}

/** Makes this booking's open timers of one kind due, then runs the worker once. */
export async function fire(env: TestEnv, bookingId: string, kind: string) {
  const rows = await env.admin.sql<{ id: string }[]>`
    update public.job_timers set due_at = now() - interval '1 second' where target_id = ${bookingId} and kind = ${kind} and fired_at is null returning id`;
  expect(rows.length, `an open ${kind} timer`).toBeGreaterThan(0);
  return env.worker.tick();
}

export async function openTimers(env: TestEnv, bookingId: string): Promise<string[]> {
  const rows = await env.admin.sql<{ kind: string }[]>`
    select kind from public.job_timers where target_id = ${bookingId} and fired_at is null order by due_at`;
  return rows.map((r) => r.kind);
}
