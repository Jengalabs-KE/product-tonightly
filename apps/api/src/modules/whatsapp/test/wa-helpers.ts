import { randomUUID } from "node:crypto";
import { caller, fakePhone, seedPlaces, signIn, testEnv, type TestEnv } from "../../../../test/helpers";
import { WA_TEST_KEYS } from "../../../../test/wa-keys";
import { Worker } from "../../../worker/worker";
import { loadWhatsappConfig, type WhatsappConfig } from "../config";
import { mountWhatsapp } from "../index";
import { whatsappJobHandlers } from "../jobs";
import { FakeClock, FakeGraph, InboundBuilder } from "../lib";
import { addDays, localParts, zoned } from "../notify-lib";
import { WhatsappRuntime } from "../runtime";

export const VENUE_NUMBER_ID = "100000000000009";

export interface WaEnv extends TestEnv {
  wa: WhatsappConfig;
  graph: FakeGraph;
  /** The gateway's clock: today 12:00 in Nairobi (inside venue sending hours), moved only by tests. */
  clock: FakeClock;
  rt: WhatsappRuntime;
  waWorker: Worker;
  inbound: InboundBuilder;
  /** Delivers a signed webhook body to the API, as Meta would. */
  deliver(b: { raw: string; signature: string }): Promise<Response>;
  /** A person or venue writes to us (people number by default), then the WhatsApp worker runs. */
  say(fromDigits: string, text: string, opts?: { name?: string; venueLine?: boolean; replyTo?: string; at?: Date }): Promise<void>;
  /** A tap on a template's quick-reply button. */
  tapTemplate(fromDigits: string, payload: string, replyTo: string | undefined, opts?: { venueLine?: boolean }): Promise<void>;
  /** A tap on an interactive button or list row. */
  tap(fromDigits: string, id: string, replyTo?: string, opts?: { venueLine?: boolean }): Promise<void>;
  /** Runs the WhatsApp worker until its queue is empty. */
  drain(): Promise<{ id: number; kind: string; outcome: string }[]>;
  /** Text of the last message sent to a number. */
  lastTo(digits: string): { text: string; template?: string; from?: string; messageId: string } | undefined;
  /** Another WhatsApp worker on the same database (a restart, or a second process). */
  restart(holder?: string): Promise<void>;
}

export async function waEnv(env: Record<string, string> = {}): Promise<WaEnv> {
  const base = await testEnv();
  const wa = loadWhatsappConfig(base.config, { ...WA_TEST_KEYS, WA_VENUE_PHONE_NUMBER_ID: VENUE_NUMBER_ID, WA_VENUE_DISPLAY_NUMBER: "15550100099", ...env });
  mountWhatsapp(base.app, base.deps, wa);
  const graph = new FakeGraph([wa.gateway.phoneNumberId, VENUE_NUMBER_ID]);
  // The pretend host counts its message ids from 1. A message is saved under its id, so on a used database
  // a new one would be written over an older one. Start from the clock instead.
  Reflect.set(graph, "seq", Date.now() * 1000);
  const holder = `wa-${randomUUID().slice(0, 8)}`;
  // Each test env takes the gateway over from earlier ones (their leases are released in close()).
  await base.admin.sql`delete from public.whatsapp_lease`;
  // And leaves earlier files' and runs' waiting jobs behind: on a used database they are sealed with other
  // keys or wait on a step that is not installed, and each try drops the gateway in the middle of a test.
  await base.admin.sql`delete from public.jobs where kind like 'whatsapp.%' and state in ('queued', 'running')`;
  const e = base as WaEnv;
  e.wa = wa;
  e.graph = graph;
  e.clock = new FakeClock(`${new Date().toISOString().slice(0, 10)}T09:00:00Z`);
  e.rt = new WhatsappRuntime(base.deps, wa, { transport: graph, holder, clock: e.clock });
  e.waWorker = new Worker(base.deps, whatsappJobHandlers(e.rt), {});
  e.inbound = new InboundBuilder({ appSecret: wa.gateway.appSecret, phoneNumberId: wa.gateway.phoneNumberId, displayNumber: wa.gateway.displayNumber, businessAccountId: wa.gateway.businessAccountId, idPrefix: `T${randomUUID().slice(0, 8)}` });
  e.deliver = async (b) => base.app.request("http://api.test/webhooks/whatsapp", { method: "POST", headers: { "content-type": "application/json", "x-hub-signature-256": b.signature, "x-forwarded-for": "10.0.0.1" }, body: b.raw });
  const line = (venue?: boolean) => e.inbound.useNumber(venue ? VENUE_NUMBER_ID : wa.gateway.phoneNumberId);
  e.drain = async () => {
    const out: { id: number; kind: string; outcome: string }[] = [];
    for (let i = 0; i < 20; i++) {
      const r = await e.waWorker.tick(100);
      out.push(...r.jobs);
      if (!r.jobs.length) break;
    }
    return out;
  };
  e.say = async (from, text, o = {}) => {
    line(o.venueLine);
    const res = await e.deliver(e.inbound.text(from, text, o.at ?? new Date(), o.name, o.replyTo));
    if (res.status !== 200) throw new Error(`webhook answered ${res.status}`);
    await e.drain();
  };
  e.tapTemplate = async (from, payload, replyTo, o = {}) => {
    line(o.venueLine);
    await e.deliver(e.inbound.templateButton(from, payload, "tap", new Date(), undefined, replyTo));
    await e.drain();
  };
  e.tap = async (from, id, replyTo, o = {}) => {
    line(o.venueLine);
    await e.deliver(e.inbound.button(from, id, "tap", new Date(), undefined, replyTo));
    await e.drain();
  };
  e.lastTo = (digits) => {
    const m = graph.last(digits);
    if (!m) return undefined;
    const b = m.body as { type: string; text?: { body: string }; interactive?: { body: { text: string } }; template?: { name: string } };
    const text = b.type === "text" ? b.text!.body : b.type === "interactive" ? b.interactive!.body.text : `template:${b.template!.name}`;
    return { text, ...(b.template ? { template: b.template.name } : {}), ...(m.from ? { from: m.from } : {}), messageId: m.messageId };
  };
  e.restart = async (h = `wa-${randomUUID().slice(0, 8)}`) => {
    await e.rt.stop();
    e.rt = new WhatsappRuntime(base.deps, wa, { transport: graph, holder: h, clock: e.clock });
    e.waWorker = new Worker(base.deps, whatsappJobHandlers(e.rt), {});
  };
  const close = base.close;
  e.close = async () => {
    await e.rt.stop().catch(() => {});
    await close();
  };
  return e;
}

/** A WhatsApp number in the reserved fake range, as Meta writes it (digits, no plus). */
export function waNumber(): string {
  return fakePhone().slice(1);
}

/** A live place with a WhatsApp number on its listing. */
export async function venueWithNumber(env: TestEnv): Promise<{ placeId: string; digits: string }> {
  const [placeId] = await seedPlaces(env, 1);
  const digits = waNumber();
  await env.admin.sql`update public.places set whatsapp = ${`+${digits}`} where id = ${placeId!}`;
  return { placeId: placeId!, digits };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test responses are checked field by field
export async function api(c: ReturnType<typeof caller>, method: string, path: string, body?: unknown): Promise<{ status: number; json: any }> {
  const r = await c.raw(method, path, body);
  const text = await r.text();
  return { status: r.status, json: text ? JSON.parse(text) : null };
}

/** WhatsApp itself answers with an error to everything, while `run`. */
export async function hostDown(e: WaEnv, run: () => Promise<void>): Promise<void> {
  const request = e.graph.request;
  e.graph.request = async () => ({ status: 500, json: { error: { message: "made-up outage", code: 131000, type: "OAuthException" } } });
  try {
    await run();
  } finally {
    e.graph.request = request;
  }
}

/** Every unit of work does its work and its sends, and then can not be saved, while `run`. */
export async function saveFails(e: WaEnv, run: () => Promise<void>): Promise<void> {
  const rt = e.rt as unknown as { save: () => Promise<void> };
  const save = rt.save;
  rt.save = async () => {
    throw new Error("the database is away");
  };
  try {
    await run().catch(() => {});
  } finally {
    rt.save = save;
  }
}

/** The time zone of the city the made-up places are in, as the database holds it. */
export async function cityZone(env: TestEnv): Promise<string> {
  const [c] = await env.admin.sql<{ timeZone: string }[]>`select time_zone from public.cities where slug = 'nairobi'`;
  return c!.timeZone;
}

/**
 * A set hour in the city, `days` after the city's date of an hour ago: a message queued just now is
 * then never more than 11 hours older than noon.
 */
export function cityAt(tz: string, time: string, days = 0): Date {
  return zoned(addDays(localParts(new Date(Date.now() - 3_600_000), tz).date, days), time, tz);
}

/** A Plan for tomorrow, between two times of the city's own clock. */
export function tomorrowIn(tz: string, from: string, to: string): { planDate: string; proposedWindow: { start: string; end: string } } {
  const planDate = addDays(localParts(new Date(), tz).date, 1);
  return { planDate, proposedWindow: { start: zoned(planDate, from, tz).toISOString(), end: zoned(planDate, to, tz).toISOString() } };
}

export { caller, fakePhone, seedPlaces, signIn };
