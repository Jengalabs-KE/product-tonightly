// pt28 (DECISIONS #50): "Tell me if a table or ticket frees up". The routes, the 3-on limit, one-tap off,
// and the alert reaching the person through the real notify drain when a Plansy booking is cancelled or
// an event comes back on sale. Needs the test database. Every name and place here is made up.

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MockPush, Notifier } from "../../src/modules/whatsapp/notify-lib";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => {
  await env.close();
});

/** A day n days from today in Nairobi (UTC+3), "YYYY-MM-DD". */
const day = (n: number) => new Date(Date.now() + 3 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
/** That day at hh:mm in Nairobi. */
const at = (n: number, hhmm: string) => new Date(`${day(n)}T${hhmm}:00+03:00`);

/** A booking code the bookings table accepts, unique per run. */
const code = () => `TNL-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;

const table = (placeId: string, n = 2, o: Partial<{ from: string; to: string; partySize: number }> = {}) =>
  ({ kind: "table" as const, placeId, day: day(n), from: "19:00", to: "21:00", partySize: 4, ...o });

describe("table and ticket alerts", () => {
  it("switch on, list, the same again, a new window, off in one tap", async () => {
    const me = await signIn(env);
    const [placeId] = (await seedPlaces(env, 1)) as [string];
    expect(await me.client.call("listFreedAlerts")).toEqual({ alerts: [], max: 3 });

    const { alert } = await me.client.call("createFreedAlert", { body: table(placeId) });
    expect(alert).toMatchObject({ kind: "table", placeId, eventId: null, day: day(2), from: "19:00", to: "21:00", partySize: 4 });
    expect(alert.name).toMatch(/^Test Place /);
    expect(new Date(alert.expiresAt).getTime()).toBe(at(2, "21:01").getTime());

    // Asking again is the same alert; a new window for the same day takes its place.
    expect((await me.client.call("createFreedAlert", { body: table(placeId) })).alert.id).toBe(alert.id);
    const moved = (await me.client.call("createFreedAlert", { body: table(placeId, 2, { from: "20:00", to: "22:00" }) })).alert;
    expect(moved.id).not.toBe(alert.id);
    expect((await me.client.call("listFreedAlerts")).alerts.map((a) => a.id)).toEqual([moved.id]);

    await me.client.call("turnOffFreedAlert", { params: { alertId: moved.id } });
    expect((await me.client.call("listFreedAlerts")).alerts).toEqual([]);
    // Already off is fine; someone else's is not found.
    await me.client.call("turnOffFreedAlert", { params: { alertId: moved.id } });
    const other = await signIn(env);
    await expectApiError(other.client.call("turnOffFreedAlert", { params: { alertId: moved.id } }), 404);
  });

  it("only where it is offered, never in the past, and never for a signed-out caller or a web guest", async () => {
    const me = await signIn(env);
    const [walkIn, hidden] = (await seedPlaces(env, 2)) as [string, string];
    await env.admin.sql`update public.places set booking_method = 'walk_in' where id = ${walkIn}`;
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hidden}`;
    await expectApiError(me.client.call("createFreedAlert", { body: table(walkIn) }), 409);
    await expectApiError(me.client.call("createFreedAlert", { body: table(hidden) }), 404);
    const [ok] = (await seedPlaces(env, 1)) as [string];
    await expectApiError(me.client.call("createFreedAlert", { body: table(ok, -1) }), 400);
    await expectApiError(me.client.call("createFreedAlert", { body: table(ok, 90) }), 400);
    await expectApiError(me.client.call("createFreedAlert", { body: table(ok, 2, { from: "21:00", to: "19:00" }) }), 400);

    const onSale = await seedEvent(env, ok);
    await expectApiError(me.client.call("createFreedAlert", { body: { kind: "ticket", eventId: onSale } }), 409);

    await expectApiError(caller(env).client.call("createFreedAlert", { body: table(ok) }), 401);
    const guest = await signIn(env, { guest: "Wanjiku" });
    await expectApiError(guest.client.call("createFreedAlert", { body: table(ok) }), 403);
  });

  it("at most 3 on at a time; switching one off makes room", async () => {
    const me = await signIn(env);
    const [placeId] = (await seedPlaces(env, 1)) as [string];
    const ids: string[] = [];
    for (const n of [1, 2, 3]) ids.push((await me.client.call("createFreedAlert", { body: table(placeId, n) })).alert.id);
    const err = await expectApiError(me.client.call("createFreedAlert", { body: table(placeId, 4) }), 409);
    expect(err.message).toContain("3 alerts on at a time");
    await me.client.call("turnOffFreedAlert", { params: { alertId: ids[0]! } });
    await me.client.call("createFreedAlert", { body: table(placeId, 4) });
    expect((await me.client.call("listFreedAlerts")).alerts).toHaveLength(3);
  });

  it("a taken-down place's alert stays listed without its name, so it can be switched off", async () => {
    const me = await signIn(env);
    const [a, b] = (await seedPlaces(env, 2)) as [string, string];
    const first = (await me.client.call("createFreedAlert", { body: table(a) })).alert;
    await me.client.call("createFreedAlert", { body: table(b) });
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${a}`;
    const list = await me.client.call("listFreedAlerts");
    expect(list.alerts).toHaveLength(2);
    expect(list.alerts.find((x) => x.id === first.id)?.name).toBe("A listing that is no longer shown");
    expect(JSON.stringify(list)).not.toContain(first.name);
    await me.client.call("turnOffFreedAlert", { params: { alertId: first.id } });
    expect((await me.client.call("listFreedAlerts")).alerts).toHaveLength(1);
  });
});

describe("the alert reaches the person", () => {
  /** Consent on a wording that names alerts, and one phone. */
  async function reachable(userId: string): Promise<void> {
    await env.admin.sql`insert into public.consents (user_id, type, granted, wording_version, surface)
                        values (${userId}, 'notifications', true, 'c-not-2', 'test')`;
    await env.admin.sql`insert into public.devices (user_id, push_token, platform)
                        values (${userId}, ${`ExponentPushToken[test-${userId.slice(0, 8)}]`}, 'ios')`;
  }
  // Tomorrow noon in Nairobi, so quiet hours do not come into it whenever the test runs. The database
  // gives an alert at most 6 hours to go out; that limit is checked in supabase/tests, so here it is
  // moved past the test's clock.
  const notifier = async (userId: string) => {
    await env.admin.sql`update public.notifications set payload = payload || ${env.admin.sql.json({ expiresAt: at(2, "18:00").toISOString() })}
                         where user_id = ${userId} and type = 'freed_up'`;
    return new Notifier({ db: env.deps.db, push: new MockPush(), clock: () => at(1, "12:00") });
  };

  it("a cancelled Plansy booking: one alert to the person who asked, none to the canceller", async () => {
    const me = await signIn(env);
    const booker = await signIn(env);
    await reachable(me.userId);
    const [placeId] = (await seedPlaces(env, 1)) as [string];
    const { alert } = await me.client.call("createFreedAlert", { body: table(placeId, 2) });

    const slot = at(2, "20:00");
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (place_id, requested_by, attempt, route, state, confirmed_by, requested_slot, confirmed_slot, party_size, code)
      values (${placeId}, ${booker.userId}, 1, 'call_self', 'confirmed', 'user_reported', ${slot}, ${slot}, 6, ${code()})
      returning id`;
    await env.admin.sql`update public.bookings set state = 'cancelled_by_user' where id = ${b!.id}`;

    const rows = await env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
      select user_id, payload from public.notifications where type = 'freed_up' and payload ->> 'placeId' = ${placeId}`;
    expect(rows.map((r) => r.userId)).toEqual([me.userId]);
    expect(rows[0]!.payload).toMatchObject({ kind: "table", alertId: alert.id, partySize: 4 });

    await (await notifier(me.userId)).drain(100, { userId: me.userId });
    const [sent] = await env.admin.sql<{ state: string; class: string; content: { title: string; body: string; url: string } }[]>`
      select state, class, content from public.notifications where user_id = ${me.userId} and type = 'freed_up'`;
    expect(sent).toMatchObject({ state: "sent", class: "alert" });
    expect(sent!.content.title).toBe("A booking was cancelled");
    expect(sent!.content.body).toMatch(/^A booking for 4 at .* was cancelled, .* at 8pm\. Ask them if the table is free\.$/);
    expect(sent!.content.url).toBe(`tonightly://place/${placeId}`);
  });

  it("an alert switched off before it is sent is dropped, not pushed", async () => {
    const me = await signIn(env);
    await reachable(me.userId);
    const [placeId] = (await seedPlaces(env, 1)) as [string];
    const { alert } = await me.client.call("createFreedAlert", { body: table(placeId, 3) });
    const slot = at(3, "19:30");
    const [b] = await env.admin.sql<{ id: string }[]>`
      insert into public.bookings (place_id, attempt, route, state, confirmed_by, requested_slot, confirmed_slot, party_size, code)
      values (${placeId}, 1, 'call_self', 'confirmed', 'user_reported', ${slot}, ${slot}, 4, ${code()})
      returning id`;
    await env.admin.sql`update public.bookings set state = 'cancelled_by_user' where id = ${b!.id}`;
    await me.client.call("turnOffFreedAlert", { params: { alertId: alert.id } });
    await (await notifier(me.userId)).drain(100, { userId: me.userId });
    const [row] = await env.admin.sql<{ state: string; suppressionReason: string }[]>`
      select state, suppression_reason from public.notifications where user_id = ${me.userId} and type = 'freed_up'`;
    expect(row).toEqual({ state: "suppressed", suppressionReason: "stale" });
  });

  it("a sold-out event back on sale: the ticket alert goes out once", async () => {
    const me = await signIn(env);
    await reachable(me.userId);
    const [placeId] = (await seedPlaces(env, 1)) as [string];
    const eventId = await seedEvent(env, placeId);
    // In three days, so it has not started by the notifier's clock (tomorrow noon).
    await env.admin.sql`update public.events set status = 'sold_out', starts_at = ${at(3, "20:00")}, ends_at = ${at(3, "23:00")} where id = ${eventId}`;
    const { alert } = await me.client.call("createFreedAlert", { body: { kind: "ticket", eventId } });
    expect(alert).toMatchObject({ kind: "ticket", eventId, placeId: null, day: null, from: null, partySize: null });
    expect((await me.client.call("createFreedAlert", { body: { kind: "ticket", eventId } })).alert.id).toBe(alert.id);

    await env.admin.sql`update public.events set status = 'scheduled' where id = ${eventId}`;
    await (await notifier(me.userId)).drain(100, { userId: me.userId });
    const rows = await env.admin.sql<{ state: string; content: { title: string; url: string } }[]>`
      select state, content from public.notifications where user_id = ${me.userId} and type = 'freed_up'`;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ state: "sent", content: { title: "Tickets are back", url: `tonightly://event/${eventId}` } });
  });
});
