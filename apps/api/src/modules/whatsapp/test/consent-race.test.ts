/**
 * WhatsApp updates turned on and off at the same moment, many times. The number is linked by a job,
 * later than the answer, and a job that failed once runs again after newer ones. So the job must
 * look at the person's latest answer itself. All people and numbers are made up.
 */
import { randomInt, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tomorrowEvening } from "../../../../test/helpers";
import { api, seedPlaces, signIn, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => e.close());

const ON = { planUpdates: true, marketing: true, noticeVersion: "app-wa-v1" };

/** This person's waiting "on" jobs run last, as they do when their first try failed. Theirs only: a used database holds others. */
const onJobsLast = (userId: string) => e.admin.sql`
  update public.jobs set priority = 9 where kind = 'whatsapp.command' and state = 'queued' and payload ->> 'name' = 'contact_on'
    and payload ->> 'userId' = ${userId}`;

async function latest(userId: string, type: string): Promise<boolean> {
  const [r] = await e.admin.sql<{ granted: boolean }[]>`
    select granted from public.consents where user_id = ${userId} and type = ${type} order by seq desc limit 1`;
  return r!.granted;
}

/** The switch in Settings, on web and phone. */
async function settings(m: Awaited<ReturnType<typeof signIn>>, type: string, granted: boolean): Promise<void> {
  expect((await api(m, "POST", "/me/consents", { type, granted, wordingVersion: "v1", surface: "test" })).status).toBe(201);
}

/** What the gateway holds for this account now. */
function held(userId: string): { linked: boolean; updates: boolean; marketing: boolean } {
  const { contacts, consent } = e.rt.gateway!.ctx;
  const who = contacts.resolve(userId);
  return { linked: !!who, updates: !!who && consent.has(who, "wa_plan_updates"), marketing: !!who && consent.has(who, "wa_marketing") };
}

describe("a withdrawal and the job that links the number", () => {
  it("an old \"on\" job that runs after the withdrawal links nothing", async () => {
    const m = await signIn(e);
    expect((await api(m, "PUT", "/me/whatsapp", ON)).status).toBe(200);
    expect((await api(m, "DELETE", "/me/whatsapp")).status).toBe(200);
    expect(await onJobsLast(m.userId)).toHaveProperty("count", 1);
    await e.drain();
    expect(e.rt.gateway!.ctx.contacts.resolve(m.userId)).toBeUndefined();
    expect(await e.admin.sql`select 1 from public.whatsapp_contacts where user_id = ${m.userId}`).toHaveLength(0);
  });

  it("an old \"off\" job that runs after a new yes unlinks nobody, but news and offers stay off", async () => {
    const m = await signIn(e);
    await api(m, "PUT", "/me/whatsapp", ON);
    await e.drain();
    // Off (news and offers with it), then on again without news and offers. The "off" job comes last.
    await api(m, "DELETE", "/me/whatsapp");
    await settings(m, "whatsapp_reminders", true);
    await e.drain();
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: false });
  });

  it("both at the same moment: the number is linked only while the latest answer is yes", async () => {
    let kept = 0;
    let withdrawn = 0;
    for (let person = 0; person < 4; person++) {
      const m = await signIn(e);
      for (let round = 0; round < 10; round++) {
        await Promise.all([api(m, "PUT", "/me/whatsapp", ON), api(m, "DELETE", "/me/whatsapp")]);
        // Half the rounds in the order they came, half with the "on" job late.
        if (round % 2) await onJobsLast(m.userId);
        await e.drain();
        if (await latest(m.userId, "whatsapp_reminders")) continue;
        withdrawn++;
        if (e.rt.gateway!.ctx.contacts.resolve(m.userId)) kept++;
      }
    }
    expect(withdrawn).toBeGreaterThan(0);
    expect(kept).toBe(0);
  });

  it("turned off in Settings: the number is unlinked and the gateway holds no yes", async () => {
    const m = await signIn(e);
    expect((await api(m, "PUT", "/me/whatsapp", ON)).status).toBe(200);
    await e.drain();
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: true });
    const hash = e.rt.gateway!.ctx.contacts.resolve(m.userId)!;
    await settings(m, "marketing", false);
    await e.drain();
    // News and offers alone: plan updates stay on.
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: false });
    await settings(m, "whatsapp_reminders", false);
    await e.drain();
    expect(held(m.userId).linked).toBe(false);
    expect(e.rt.gateway!.ctx.consent.has(hash, "wa_plan_updates")).toBe(false);
    expect(await e.admin.sql`select 1 from public.whatsapp_member_links where member_ref = ${m.userId}`).toHaveLength(0);
  });

  it("news and offers left out when updates are turned on again: the earlier yes is taken back", async () => {
    const m = await signIn(e);
    await api(m, "PUT", "/me/whatsapp", ON);
    await e.drain();
    await api(m, "PUT", "/me/whatsapp", { ...ON, marketing: false });
    await e.drain();
    expect(held(m.userId)).toEqual({ linked: true, updates: true, marketing: false });
  });

  it("the switch in Settings at the same moment as the job: nothing stays linked after a no", async () => {
    let kept = 0;
    let withdrawn = 0;
    for (let person = 0; person < 4; person++) {
      const m = await signIn(e);
      for (let round = 0; round < 15; round++) {
        const off = () => settings(m, "whatsapp_reminders", false);
        if (round % 3 === 0) {
          await Promise.all([api(m, "PUT", "/me/whatsapp", ON), off()]);
        } else {
          // The job is linking the number while the answer comes in.
          await api(m, "PUT", "/me/whatsapp", ON);
          await Promise.all([e.drain(), new Promise((r) => setTimeout(r, randomInt(0, 25))).then(off)]);
        }
        await e.drain();
        if (await latest(m.userId, "whatsapp_reminders")) continue;
        withdrawn++;
        const links = await e.admin.sql`select 1 from public.whatsapp_member_links where member_ref = ${m.userId}`;
        if (held(m.userId).linked || links.length) kept++;
      }
    }
    expect(withdrawn).toBeGreaterThan(30);
    expect(kept).toBe(0);
  });

  it("news and offers off at the same moment as the job: the gateway holds no marketing yes", async () => {
    let kept = 0;
    for (let person = 0; person < 3; person++) {
      const m = await signIn(e);
      for (let round = 0; round < 10; round++) {
        await api(m, "PUT", "/me/whatsapp", ON);
        await Promise.all([e.drain(), new Promise((r) => setTimeout(r, randomInt(0, 25))).then(() => settings(m, "marketing", false))]);
        await e.drain();
        const h = held(m.userId);
        expect(h.linked).toBe(true);
        if (h.marketing) kept++;
      }
    }
    expect(kept).toBe(0);
  });
});

describe("off, then on again", () => {
  /** The waiting jobs of this name run last, as they do when their first try failed. */
  const last = (name: string) => e.admin.sql`
    update public.jobs set priority = 9 where kind = 'whatsapp.command' and state = 'queued' and payload ->> 'name' = ${name}`;
  const ALL = { linked: true, updates: true, marketing: true };

  async function on(): Promise<Awaited<ReturnType<typeof signIn>>> {
    const m = await signIn(e);
    expect((await api(m, "PUT", "/me/whatsapp", ON)).status).toBe(200);
    await e.drain();
    expect(held(m.userId)).toEqual(ALL);
    return m;
  }

  it("an old \"news and offers off\" job that runs late does not take back a newer yes", async () => {
    const m = await on();
    await settings(m, "marketing", false);
    // The new yes comes by the app's WhatsApp switch, and its job runs first.
    await api(m, "PUT", "/me/whatsapp", ON);
    expect(await last("marketing_off")).toHaveProperty("count", 1);
    await e.drain();
    expect(await latest(m.userId, "marketing")).toBe(true);
    expect(held(m.userId)).toEqual(ALL);
  });

  it("news and offers off and on again in Settings: the gateway has its yes back", async () => {
    const m = await on();
    await settings(m, "marketing", false);
    await e.drain();
    expect(held(m.userId)).toEqual({ ...ALL, marketing: false });
    await settings(m, "marketing", true);
    await e.drain();
    expect(held(m.userId)).toEqual(ALL);
  });

  it("WhatsApp off and on again in Settings: the number is linked again, with what was on before", async () => {
    const m = await on();
    await settings(m, "whatsapp_reminders", false);
    await e.drain();
    expect(held(m.userId).linked).toBe(false);
    await settings(m, "whatsapp_reminders", true);
    await e.drain();
    // News and offers was never turned off, so it is back too.
    expect(held(m.userId)).toEqual(ALL);
    // The same with the jobs in the wrong order.
    await settings(m, "whatsapp_reminders", false);
    await settings(m, "whatsapp_reminders", true);
    await last("contact_off");
    await e.drain();
    expect(held(m.userId)).toEqual(ALL);
  });

  it("an \"on again\" job that runs after a newer no brings nothing back", async () => {
    const m = await on();
    await settings(m, "whatsapp_reminders", false);
    await settings(m, "whatsapp_reminders", true);
    await settings(m, "whatsapp_reminders", false);
    expect(await last("contact_again")).toHaveProperty("count", 1);
    await e.drain();
    expect(held(m.userId).linked).toBe(false);
  });

  it("nothing that was not on before: no number for someone who never linked it, no news and offers never agreed to on WhatsApp", async () => {
    const never = await signIn(e);
    await settings(never, "whatsapp_reminders", false);
    await settings(never, "whatsapp_reminders", true);
    const plain = await signIn(e);
    await api(plain, "PUT", "/me/whatsapp", { ...ON, marketing: false });
    await e.drain();
    await settings(plain, "whatsapp_reminders", false);
    await settings(plain, "whatsapp_reminders", true);
    await settings(plain, "marketing", true);
    await e.drain();
    expect(held(never.userId).linked).toBe(false);
    expect(held(plain.userId)).toEqual({ ...ALL, marketing: false });
  });

  it("after a restart the gateway goes by the order too, when its clock had stepped back", async () => {
    const m = await on();
    e.clock.advance(-3_600_000);
    await settings(m, "marketing", false);
    await e.drain();
    e.clock.advance(3_600_000);
    await e.restart();
    await on(); // someone else: the new gateway reads everything from the database
    expect(held(m.userId)).toEqual({ ...ALL, marketing: false });
  });
});

/**
 * People the gateway knows by their number, with no link from the app: they wrote to us on WhatsApp, or
 * turned it off in Settings and then sent START. A no in Settings must reach the gateway for them too.
 */
describe("a person who came in by WhatsApp", () => {
  interface Known {
    m: Awaited<ReturnType<typeof signIn>>;
    digits: string;
    hash: string;
    planId: string;
  }

  /** Someone's Plan, and a venue that takes booking requests on WhatsApp. */
  async function world() {
    const org = await signIn(e);
    await org.client.call("updateMe", { body: { firstName: "Wanjiru" } });
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    const [placeId] = await seedPlaces(e, 1);
    return { org, plan, placeId: placeId!, venue: waNumber() };
  }
  type World = Awaited<ReturnType<typeof world>>;

  const only = async (digits: string, m: Known["m"], planId: string): Promise<Known> => {
    const hash = e.rt.gateway!.ctx.hasher.hash(digits);
    const [c] = await e.admin.sql<{ userId: string }[]>`select user_id from public.whatsapp_contacts where phone_hash = ${hash}`;
    expect(c!.userId).toBe(m.userId);
    // Known by the number alone: no link from the app.
    expect(e.rt.gateway!.ctx.contacts.resolve(m.userId)).toBeUndefined();
    return { m, digits, hash, planId };
  };

  /** Joined by writing to us. Their account is the one with their number. */
  async function wrote(w: World): Promise<Known> {
    const m = await signIn(e);
    const digits = await digitsOf(m.userId);
    await e.say(digits, `JOIN ${w.plan.linkCode}`, { name: "Amani Demo" });
    return only(digits, m, w.plan.id);
  }

  /** Off in Settings, then START on WhatsApp. */
  async function started(w: World): Promise<Known> {
    const m = await signIn(e);
    const digits = await digitsOf(m.userId);
    await api(m, "PUT", "/me/whatsapp", ON);
    await e.drain();
    await e.say(digits, `JOIN ${w.plan.linkCode}`, { name: "Brian Demo" });
    await settings(m, "whatsapp_reminders", false);
    await e.drain();
    await e.say(digits, "START");
    expect(await latest(m.userId, "whatsapp_reminders")).toBe(true);
    return only(digits, m, w.plan.id);
  }

  async function digitsOf(userId: string): Promise<string> {
    const [r] = await e.admin.sql<{ phone: string }[]>`select private.wa_user_phone(${userId}) as phone`;
    return r!.phone.replace("+", "");
  }

  /** The venue answers no to a booking request for the Plan: everyone in it hears so, if they may. */
  async function bookingChanges(w: World): Promise<void> {
    const { start, end } = tomorrowEvening().proposedWindow;
    const bookingId = randomUUID();
    await e.rt.run(async (gw) => {
      gw.registerVenueOptIn({ venueId: w.placeId, name: "Made-up Cafe", phone: w.venue, method: "phone_call", recordedBy: "test" });
      const r = await gw.requestBooking({
        bookingId, planId: w.plan.id, venueId: w.placeId, placeName: "Made-up Cafe", partySize: 3, slot: new Date(start), windowStart: new Date(start),
        windowEnd: new Date(end), guestFirstName: "Wanjiru", organiserRef: w.org.userId, approvedAt: gw.ctx.clock.now(),
      });
      expect(r.route).toBe("whatsapp");
    });
    await e.tapTemplate(w.venue, `v1:bk:${bookingId}:no`, e.lastTo(w.venue)!.messageId, { venueLine: true });
  }

  const told = (k: Known) => e.graph.to(k.digits).filter((x) => (x.body as { template?: { name: string } }).template?.name === "booking_declined").length;
  const has = (k: Known, kind: "wa_plan_updates" | "wa_marketing") => e.rt.gateway!.ctx.consent.has(k.hash as never, kind);

  for (const [name, come] of [["wrote to us", wrote], ["off in Settings, then START", started]] as const) {
    it(`${name}: a no in Settings and a booking changes, nothing is sent; yes again, it is sent`, async () => {
      const w = await world();
      const k = await come(w);
      await bookingChanges(w);
      expect(told(k)).toBe(1); // it does reach them while WhatsApp is on

      await settings(k.m, "whatsapp_reminders", false);
      await e.drain();
      const before = e.graph.to(k.digits).length;
      await bookingChanges(w);
      expect(e.graph.to(k.digits)).toHaveLength(before);
      expect(has(k, "wa_plan_updates")).toBe(false);

      await settings(k.m, "whatsapp_reminders", true);
      await e.drain();
      expect(has(k, "wa_plan_updates")).toBe(true);
      await bookingChanges(w);
      expect(told(k)).toBe(2);
    });
  }

  it("the app's own WhatsApp switch off reaches them too", async () => {
    const w = await world();
    const k = await wrote(w);
    expect((await api(k.m, "DELETE", "/me/whatsapp")).status).toBe(200);
    await e.drain();
    await bookingChanges(w);
    expect(told(k)).toBe(0);
  });

  it("news and offers off takes back that yes alone, and an old \"off\" job takes back nothing", async () => {
    const w = await world();
    const k = await wrote(w);
    await e.rt.run(async (gw) => gw.recordConsent({ memberRef: `wa:${k.hash}`, kind: "wa_marketing", granted: true, noticeVersion: "v1" }));
    await settings(k.m, "marketing", false);
    await e.drain();
    expect([has(k, "wa_plan_updates"), has(k, "wa_marketing")]).toEqual([true, false]);
    // The no is followed by a yes before its job runs.
    await settings(k.m, "whatsapp_reminders", false);
    await settings(k.m, "whatsapp_reminders", true);
    await e.drain();
    expect([has(k, "wa_plan_updates"), has(k, "wa_marketing")]).toEqual([true, false]);
  });

  it("STOP stands: a yes in Settings sends nothing until START", async () => {
    const w = await world();
    const k = await wrote(w);
    await settings(k.m, "whatsapp_reminders", false);
    await e.drain();
    await e.say(k.digits, "STOP");
    await settings(k.m, "whatsapp_reminders", true);
    await e.drain();
    await bookingChanges(w);
    expect(told(k)).toBe(0);
  });
});

describe("the app's WhatsApp switch when the database breaks a deadlock", () => {
  for (const [method, body] of [["PUT", ON], ["DELETE", undefined]] as const) {
    it(`${method} /me/whatsapp is tried again, and the answer is saved once`, async () => {
      const m = await signIn(e);
      const key = (type: string) => `${type}:${m.userId}`;
      let answer: ReturnType<typeof api>;
      await e.admin.sql.begin(async (tx) => {
        // The other way round: news and offers first. The request waits longest, so the database stops it.
        await tx`select pg_advisory_xact_lock(hashtext(${key("marketing")}))`;
        answer = api(m, method, "/me/whatsapp", body);
        await new Promise((r) => setTimeout(r, 500));
        await tx`select pg_advisory_xact_lock(hashtext(${key("whatsapp_reminders")}))`;
      });
      expect((await answer!).status).toBe(200);
      expect(await e.admin.sql`select 1 from public.consents where user_id = ${m.userId} and type = 'whatsapp_reminders'`).toHaveLength(1);
    });
  }
});
