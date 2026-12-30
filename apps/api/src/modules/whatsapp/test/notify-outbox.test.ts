/**
 * services/notify (B24) and the WhatsApp worker (B22) together: a notification services/notify
 * decides to send on WhatsApp reaches WhatsApp exactly once. B24 hands the row over with a durable
 * job; the worker sends it with the gateway's send key (the same key as the Plan-wide "It's on")
 * and records the outcome on the row. Covers a repeated trigger (the same job twice, plus the
 * Plan-wide "It's on" for the same Plan), a worker restart, and a gateway failure then a retry.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Worker } from "../../../worker/worker";
import { enqueueWhatsapp, whatsappJobHandlers, whatsappNotifyOutbox } from "../jobs";
import { encodePayload } from "../lib";
import { DEFAULT_CONFIG, MockPush, Notifier } from "../notify-lib";
import { WhatsappRuntime } from "../runtime";
import { cityAt, cityZone, signIn, tomorrowIn, venueWithNumber, waEnv, waNumber, type WaEnv } from "./wa-helpers";

let e: WaEnv;
beforeAll(async () => {
  e = await waEnv();
});
afterAll(async () => {
  await e.close();
});

type Row = { state: string; channel: string | null; attempts: number; lastError: string | null; deliveries: { channel?: string; message_id?: string }[]; deliverAfter: Date | null };

/** A Plan with two friends on WhatsApp, locked, and Amani's "It's on" still waiting to be sent. */
async function lockedPlan(tz: string) {
  // --- A Plan with two friends on WhatsApp, locked by B09's worker. ---------------------------
  const saffron = await venueWithNumber(e);
  const mercato = await venueWithNumber(e);
  const org = await signIn(e);
  await org.client.call("updateMe", { body: { firstName: "Wanjiru" } });
  const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowIn(tz, "19:30", "22:00") } });
  const x = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: saffron.placeId } });
  const y = await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: mercato.placeId } });
  const amani = waNumber();
  const brian = waNumber();
  await e.say(amani, `JOIN ${plan.linkCode}`, { name: "Amani Demo" });
  await e.say(brian, `JOIN ${plan.linkCode}`, { name: "Brian Demo" });
  const vote = (pitchId: string, v: "in" | "maybe" | "pass") => encodePayload({ action: "vote", planId: plan.id, pitchId, vote: v });
  await e.tap(amani, vote(x.pitch.id, "in"));
  await e.tap(amani, vote(y.pitch.id, "pass"));
  await e.tap(brian, vote(x.pitch.id, "in"));
  await e.tap(brian, vote(y.pitch.id, "maybe"));
  await org.client.call("castVote", { params: { planId: plan.id, pitchId: x.pitch.id }, body: { value: "love" } });
  await org.client.call("castVote", { params: { planId: plan.id, pitchId: y.pitch.id }, body: { value: "pass" } });
  await e.worker.tick();

  // Amani (a web guest) agreed to Plan updates on WhatsApp with the account-wide wording.
  const [a] = await e.admin.sql<{ userId: string }[]>`
    select m.user_id from public.plan_members m join public.users u on u.id = m.user_id
     where m.plan_id = ${plan.id} and u.first_name = 'Amani'`;
  const amaniId = a!.userId;
  await e.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface)
                    values (${amaniId}, 'whatsapp_reminders', true, 'c-war-2', 'test')`;
  const [n] = await e.admin.sql<{ id: string }[]>`
    select id from public.notifications where user_id = ${amaniId} and type = 'plan_locked'`;
  expect(n).toBeDefined();
  const id = n!.id;

  const notifierAt = (clock: () => Date) =>
    new Notifier({ db: e.deps.db, push: new MockPush(), whatsappOutbox: whatsappNotifyOutbox, clock, config: DEFAULT_CONFIG });
  const row = async () => (await e.admin.sql<Row[]>`
    select state, channel, attempts, last_error, deliveries, deliver_after from public.notifications where id = ${id}`)[0]!;
  const itsOnTo = (digits: string) => e.graph.to(digits).filter((m) => (m.body as { template?: { name: string } }).template?.name === "its_on");
  const notifyJobs = async () => (await e.admin.sql<{ n: number }[]>`
    select count(*)::int as n from public.jobs where kind = 'whatsapp.command' and state = 'queued' and payload ->> 'notificationId' = ${id}`)[0]!.n;
  return { plan, amani, brian, amaniId, id, notifierAt, row, itsOnTo, notifyJobs };
}

describe("services/notify on WhatsApp", () => {
  it("sends It's on once: duplicate trigger, worker restart, gateway failure then retry", async () => {
    // A set hour: noon in the city, for the gateway and for services/notify.
    const tz = await cityZone(e);
    e.clock.set(cityAt(tz, "12:00"));
    const { plan, amani, brian, amaniId, id, notifierAt, row, itsOnTo, notifyJobs } = await lockedPlan(tz);

    let now = e.clock.now();
    const notifier = notifierAt(() => now);

    // --- B24 decides WhatsApp (no phone app): one durable job, nothing sent yet. ----------------
    await notifier.drain(100, { userId: amaniId });
    expect((await row()).state).toBe("whatsapp_queued");
    expect(await notifyJobs()).toBe(1);
    expect(itsOnTo(amani)).toHaveLength(0);
    // Draining again does not hand it over twice.
    await notifier.drain(100, { userId: amaniId });
    expect(await notifyJobs()).toBe(1);

    // --- The gateway fails (Meta busy on every try): nothing sent, the row goes back for a retry. ---
    e.graph.failNext(4, 503, 131000);
    await e.drain();
    expect(itsOnTo(amani)).toHaveLength(0);
    let r = await row();
    expect({ state: r.state, lastError: r.lastError }).toEqual({ state: "queued", lastError: "WhatsApp: error (api_error)" });

    // --- Later B24 tries again. Meanwhile the trigger repeats: the same job twice, and the
    //     Plan-wide "It's on" for the same Plan. The WhatsApp worker restarts before it runs. -----
    now = new Date(now.getTime() + 5 * 60_000);
    await notifier.drain(100, { userId: amaniId });
    expect((await row()).state).toBe("whatsapp_queued");
    await e.admin.sql`insert into public.jobs (kind, payload, priority, max_attempts)
                      values ('whatsapp.command', ${e.admin.sql.json({ name: "notify", notificationId: id })}, 4, 6)`;
    await e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "its_on", planId: plan.id }));
    await e.restart();
    await e.drain();

    // Exactly one "It's on" for Amani, and B24 recorded it.
    expect(itsOnTo(amani)).toHaveLength(1);
    expect(itsOnTo(brian)).toHaveLength(1);
    r = await row();
    expect({ state: r.state, lastError: r.lastError }).toEqual({ state: "sent", lastError: null });
    expect(r.channel).toBe("whatsapp");
    expect(r.deliveries.filter((d) => d.channel === "whatsapp")).toHaveLength(1);
    expect(r.deliveries.find((d) => d.channel === "whatsapp")?.message_id).toBe(itsOnTo(amani)[0]!.messageId);

    // --- Once more after a second restart: a stray job and a B24 drain change nothing. -----------
    await e.admin.sql`insert into public.jobs (kind, payload, priority, max_attempts)
                      values ('whatsapp.command', ${e.admin.sql.json({ name: "notify", notificationId: id })}, 4, 6)`;
    await e.restart();
    await notifier.drain(100, { userId: amaniId });
    await e.drain();
    expect(itsOnTo(amani)).toHaveLength(1);
    expect((await row()).state).toBe("sent");
  });

  // The hours this file was red at: 12:00 in Nairobi read on a city clock that falls at night. Waiting is right then.
  for (const [at, morning] of [["23:00", 1], ["01:00", 0]] as const) {
    it(`in the city's quiet hours (${at}) It's on waits for 09:00, then goes once`, async () => {
      const tz = await cityZone(e);
      e.clock.set(cityAt(tz, "12:00"));
      const { amani, amaniId, id, notifierAt, row, itsOnTo, notifyJobs } = await lockedPlan(tz);
      e.clock.set(cityAt(tz, at));
      // Queued at that hour, so it is still fresh when the morning comes.
      await e.admin.sql`update public.notifications set created_at = ${e.clock.now()} where id = ${id}`;
      const notifier = notifierAt(() => e.clock.now());

      await notifier.drain(100, { userId: amaniId });
      await e.drain();
      const nine = cityAt(tz, "09:00", morning);
      expect(await row()).toMatchObject({ state: "queued", lastError: "quiet hours", deliverAfter: nine });
      expect(await notifyJobs()).toBe(0);
      expect(itsOnTo(amani)).toHaveLength(0);

      e.clock.set(nine);
      await notifier.drain(100, { userId: amaniId });
      await e.drain();
      expect((await row()).state).toBe("sent");
      expect(itsOnTo(amani)).toHaveLength(1);
    });
  }

  it("a row the WhatsApp worker never answers for fails after the hand-over time, and is not sent later", async () => {
    // Amani joined on WhatsApp, so the message could go: only the look at the row holds it back.
    const tz = await cityZone(e);
    e.clock.set(cityAt(tz, "12:00"));
    const { amani, amaniId, id, notifierAt, row, itsOnTo } = await lockedPlan(tz);
    // A notification already handed over 31 minutes ago whose job was lost.
    await e.admin.sql`
      update public.notifications set state = 'whatsapp_queued', channel = 'whatsapp', class = 'plan', attempts = 1,
             claimed_at = ${new Date(e.clock.now().getTime() - 31 * 60_000)} where id = ${id}`;
    const out = await notifierAt(() => e.clock.now()).drain(100, { userId: amaniId });
    expect(out.outcomes.find((o) => o.id === id)?.result).toBe("failed");
    // The lost job turns up after all: the worker sees the row is no longer waiting and sends nothing.
    const before = e.graph.sent.length;
    await e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "notify", notificationId: id }));
    const jobs = await e.drain();
    expect(jobs.some((x) => x.kind === "whatsapp.command" && x.outcome === "done")).toBe(true);
    expect(e.graph.sent.length).toBe(before);
    expect(itsOnTo(amani)).toHaveLength(0);
    expect((await row()).state).toBe("failed");
  });

  describe("handed over just before the quiet hours, picked up after they began", () => {
    /** "It's on" for Amani, handed to the WhatsApp worker at `at`, which has not looked at it yet. */
    async function handedOver(at: string) {
      const tz = await cityZone(e);
      e.clock.set(cityAt(tz, "12:00"));
      const p = await lockedPlan(tz);
      e.clock.set(cityAt(tz, at));
      await e.admin.sql`update public.notifications set created_at = ${e.clock.now()} where id = ${p.id}`;
      const notifier = p.notifierAt(() => e.clock.now());
      const drain = () => notifier.drain(100, { userId: p.amaniId });
      return { ...p, tz, drain, handOver: async () => {
        await drain();
        expect((await p.row()).state).toBe("whatsapp_queued");
        expect(await p.notifyJobs()).toBe(1);
      } };
    }
    /** At `time` the next day it goes, and never a second time. */
    async function goesOnce(p: Awaited<ReturnType<typeof handedOver>>, time: string) {
      e.clock.set(new Date(cityAt(p.tz, time, 1).getTime() - 60_000));
      await p.drain();
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      e.clock.set(cityAt(p.tz, time, 1));
      for (let i = 0; i < 3; i++) {
        await p.drain();
        await e.drain();
      }
      expect(p.itsOnTo(p.amani)).toHaveLength(1);
      expect(await p.row()).toMatchObject({ state: "sent", lastError: null });
    }

    it("22:50, picked up at 23:05: it waits for 09:00, then goes once", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      e.clock.set(cityAt(p.tz, "23:05"));
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      // Back with services/notify, and no try is used up.
      expect(await p.row()).toMatchObject({ state: "queued", lastError: "quiet hours", attempts: 0 });
      await p.drain();
      expect(await p.row()).toMatchObject({ state: "queued", lastError: "quiet hours", deliverAfter: cityAt(p.tz, "09:00", 1) });
      expect(await p.notifyJobs()).toBe(0);
      await goesOnce(p, "09:00");
    });

    it("the person's own quiet hours: from 20:00 to 10:00", async () => {
      const p = await handedOver("19:50");
      await e.admin.sql`insert into public.notification_prefs (user_id, type, push, whatsapp, quiet_hours) values (${p.amaniId}, 'all', true, true, '[1200,2040)')`;
      await p.handOver();
      e.clock.set(cityAt(p.tz, "20:05"));
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      expect((await p.row()).state).toBe("queued");
      await p.drain();
      expect((await p.row()).deliverAfter).toEqual(cityAt(p.tz, "10:00", 1));
      await goesOnce(p, "10:00");
    });

    it("the worker restarts in between, and again after it put the message back", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      await e.restart();
      e.clock.set(cityAt(p.tz, "23:05"));
      await e.drain();
      await e.restart();
      // The same job once more: the row is no longer waiting for the worker.
      await e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "notify", notificationId: p.id }));
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      expect((await p.row()).state).toBe("queued");
      await goesOnce(p, "09:00");
    });

    it("sent at 22:55 by a worker that died before it wrote that down: it counts as sent, and is not put back", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      e.clock.set(cityAt(p.tz, "22:55"));
      const rt = e.rt as unknown as { save: () => Promise<void> };
      rt.save = async () => {
        throw new Error("the worker died");
      };
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(1);
      expect((await p.row()).state).toBe("whatsapp_queued");
      await e.restart();
      e.clock.set(cityAt(p.tz, "23:05"));
      await e.admin.sql`update public.jobs set run_at = now() where state = 'queued' and kind = 'whatsapp.command'`;
      await e.drain();
      expect((await p.row()).state).toBe("sent");
      e.clock.set(cityAt(p.tz, "09:00", 1));
      await p.drain();
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(1);
    });

    it("two workers and the job twice: neither sends it at night, one sends it in the morning", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      const again = () => e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "notify", notificationId: p.id }));
      await again();
      const rt2 = new WhatsappRuntime(e.deps, e.wa, { transport: e.graph, holder: "wa-two", clock: e.clock });
      const two = new Worker(e.deps, whatsappJobHandlers(rt2), {});
      const both = async () => {
        for (let i = 0; i < 4; i++) {
          await Promise.all([e.waWorker.tick(1), two.tick(1)]);
          await e.admin.sql`update public.jobs set run_at = now() where state = 'queued' and kind = 'whatsapp.command'`;
          // The other one's turn.
          await (i % 2 ? rt2 : e.rt).lease.release();
        }
      };
      try {
        e.clock.set(cityAt(p.tz, "23:05"));
        await both();
        expect(p.itsOnTo(p.amani)).toHaveLength(0);
        expect((await p.row()).state).toBe("queued");
        e.clock.set(cityAt(p.tz, "09:00", 1));
        await Promise.all([p.drain(), p.notifierAt(() => e.clock.now()).drain(100, { userId: p.amaniId })]);
        await again();
        await both();
        expect(p.itsOnTo(p.amani)).toHaveLength(1);
        expect((await p.row()).state).toBe("sent");
      } finally {
        await rt2.stop();
      }
    });

    it("held by one worker while another waits its turn with the same message: the second does not send it", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      // The second worker has read the row and waits; meanwhile the first puts it back.
      const run = e.rt.run.bind(e.rt);
      e.rt.run = (async (fn: never, after: never) => {
        e.rt.run = run;
        await e.admin.sql`update public.notifications set state = 'queued', claimed_at = null where id = ${p.id}`;
        return run(fn, after);
      }) as typeof e.rt.run;
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      expect((await p.row()).state).toBe("queued");
    });

    it.each<[string, (p: Awaited<ReturnType<typeof handedOver>>) => Promise<unknown>]>([
      ["the plan was called off in the night", (p) => e.admin.sql`update public.plans set status = 'cancelled' where id = ${p.plan.id}`],
      ["they said they can't make it", (p) => e.admin.sql`update public.plan_members set state = 'out' where plan_id = ${p.plan.id} and user_id = ${p.amaniId}`],
    ])("a message that no longer fits by the morning is not sent: %s", async (_what, change) => {
      const p = await handedOver("22:50");
      await p.handOver();
      e.clock.set(cityAt(p.tz, "23:05"));
      await e.drain();
      await p.drain();
      await change(p);
      e.clock.set(cityAt(p.tz, "09:00", 1));
      await p.drain();
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      expect((await p.row()).state).toBe("suppressed");
    });

    it("nor one that would be stale by the end of the quiet hours, or already is at the pick-up", async () => {
      for (const expiresAt of ["23:30", "22:58"]) {
        const p = await handedOver("22:50");
        await e.admin.sql`update public.notifications set payload = payload || ${e.admin.sql.json({ expiresAt: cityAt(p.tz, expiresAt).toISOString() })} where id = ${p.id}`;
        await p.handOver();
        e.clock.set(cityAt(p.tz, "23:05"));
        await e.drain();
        await p.drain();
        await e.drain();
        expect(p.itsOnTo(p.amani)).toHaveLength(0);
        expect((await p.row()).state).toBe("suppressed");
      }
    });

    it("WhatsApp turned off in the app meanwhile: nothing goes in the night", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      await e.admin.sql`insert into public.notification_prefs (user_id, type, push, whatsapp) values (${p.amaniId}, 'all', true, false)`;
      e.clock.set(cityAt(p.tz, "23:05"));
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(0);
      expect((await p.row()).state).toBe("queued");
      await p.drain();
      expect((await p.row()).state).toBe("suppressed");
    });

    it("what may go at any hour is not held: a plan that starts within 3 hours", async () => {
      const p = await handedOver("22:50");
      await e.admin.sql`update public.plans set agreed_window = tstzrange(${cityAt(p.tz, "23:45")}, ${cityAt(p.tz, "02:00", 1)}) where id = ${p.plan.id}`;
      await p.handOver();
      e.clock.set(cityAt(p.tz, "23:05"));
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(1);
      expect((await p.row()).state).toBe("sent");
    });

    it("picked up at 22:58, before they begin, it goes at once", async () => {
      const p = await handedOver("22:50");
      await p.handOver();
      e.clock.set(cityAt(p.tz, "22:58"));
      await e.drain();
      expect(p.itsOnTo(p.amani)).toHaveLength(1);
    });
  });

  // Founder decision #14: Thursday ideas go to WhatsApp instead of push for people who opted in.
  // If WhatsApp will not take one, the person still gets the push, never nothing.
  it("Thursday ideas WhatsApp refuses go back to the queue for a push; a person who left the Crew gets no Crew message", async () => {
    const org = await signIn(e);
    const other = await signIn(e);
    const [crew] = await e.admin.sql<{ id: string }[]>`
      insert into public.crews (name, created_by) values ('Friday Crew', ${org.userId}) returning id`;
    await e.admin.sql`insert into public.crew_members (crew_id, user_id, role) values (${crew!.id}, ${org.userId}, 'owner') on conflict do nothing`;
    const handed = async (userId: string) => (await e.admin.sql<{ id: string }[]>`
      insert into public.notifications (user_id, type, payload, state, channel, class, claimed_at, attempts)
      values (${userId}, 'thursday_plan', ${e.admin.sql.json({ crewId: crew!.id, ideas: [{ kind: "place", id: crypto.randomUUID(), title: "Hornbill Taproom" }] })},
              'whatsapp_queued', 'whatsapp', 'alert', ${e.clock.now()}, 1)
      returning id`)[0]!.id;
    const row = async (id: string) => (await e.admin.sql<{ state: string; lastError: string | null; refused: boolean | null }[]>`
      select state, last_error, (payload ->> 'whatsappRefused')::boolean as refused from public.notifications where id = ${id}`)[0]!;

    // In the Crew, but not on WhatsApp at the gateway: back to the queue, marked, for the push.
    const a = await handed(org.userId);
    await e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "notify", notificationId: a }));
    await e.drain();
    expect(await row(a)).toMatchObject({ state: "queued", refused: true });

    // Not in the Crew (left it after the ideas were made): no WhatsApp naming the Crew; push instead.
    const b = await handed(other.userId);
    await e.deps.db.service(null, (tx) => enqueueWhatsapp(tx, { name: "notify", notificationId: b }));
    await e.drain();
    const rb = await row(b);
    expect(rb).toMatchObject({ state: "queued", refused: true });
    expect(rb.lastError).toContain("no longer in the Crew");
  });
});
