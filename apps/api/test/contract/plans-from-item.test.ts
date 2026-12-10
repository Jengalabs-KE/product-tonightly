/**
 * Contract tests for pbp63: a plan from one item ("Plan this"). The item is the first pitch. A plan
 * made from an event takes the event's date and time, and they cannot be changed. Needs the test
 * database (not run where Docker is not there). Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** What "Plan this" sends: one card, and a day and window the server may replace for an event. */
function oneItem(card: { placeId?: string; eventId?: string }, at = tomorrowEvening()) {
  return { planDate: at.planDate, window: at.proposedWindow, headCount: 4, cards: [card] };
}

/** A window `days` from now, two hours long. */
function inDays(days: number) {
  const start = new Date(Date.now() + days * 86_400_000);
  const end = new Date(start.getTime() + 2 * 3600_000);
  return { planDate: start.toISOString().slice(0, 10), proposedWindow: { start: start.toISOString(), end: end.toISOString() } };
}

async function eventTimes(id: string) {
  const [e] = await env.admin.sql<{ startsAt: Date; endsAt: Date | null; day: string }[]>`
    select starts_at as "startsAt", ends_at as "endsAt", to_char(starts_at at time zone 'Africa/Nairobi', 'YYYY-MM-DD') as day
      from public.events where id = ${id}`;
  return e!;
}

/** A made-up event at a made-up place, with its own start and end (hours from now; no end when null). */
async function eventAt(startHours: number, endHours: number | null) {
  const [place] = await seedPlaces(env, 1);
  const id = await seedEvent(env, place!);
  const start = new Date(Date.now() + startHours * 3600_000);
  const end = endHours === null ? null : new Date(Date.now() + endHours * 3600_000);
  await env.admin.sql`update public.events set starts_at = ${start}, ends_at = ${end} where id = ${id}`;
  return id;
}

const FIXED = /come from the event/;

describe("pbp63: a plan from one item has the item as first pitch", () => {
  it("from a place", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const request = oneItem({ placeId: place! });
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", request } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toHaveLength(1);
    expect(pitches[0]).toMatchObject({ placeId: place, eventId: null });
    // A place has no time of its own: the plan keeps the day and window that were sent.
    expect(plan.planDate).toBe(request.planDate);
    expect(plan.proposedWindow).toEqual(request.window);
  });

  it("from an event", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: gig }) } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toHaveLength(1);
    expect(pitches[0]).toMatchObject({ eventId: gig, placeId: null });
  });

  // A pitch holds a place or an event only (pitches_one_target). A thing to do is a later piece of work.
  it("a thing to do is refused and no plan is made", async () => {
    const org = await signIn(env);
    const activity = randomUUID();
    const body = { occasion: "dinner" as const, request: oneItem({ activityId: activity } as never) };
    await expectApiError(org.client.call("createPlan", { body }), 400);
    // Its id passed off as a place or an event finds nothing.
    for (const card of [{ placeId: activity }, { eventId: activity }])
      await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: oneItem(card) } }), 404, "not_found");
    expect((await org.client.call("listPlans", {})).plans).toHaveLength(0);
  });

  it("a hidden, taken-down or unpublished item cannot be pitched, and is not named", async () => {
    const org = await signIn(env);
    for (const status of ["hidden", "removed", "candidate"]) {
      const [place, venue, openVenue] = await seedPlaces(env, 3);
      const atGoneVenue = await seedEvent(env, venue!);
      const gone = await seedEvent(env, openVenue!);
      await env.admin.sql`update public.places set listing_status = ${status} where id in ${env.admin.sql([place!, venue!])}`;
      await env.admin.sql`update public.events set listing_status = ${status} where id = ${gone}`;
      for (const card of [{ placeId: place! }, { eventId: gone }, { eventId: atGoneVenue }]) {
        const err = await expectApiError(
          org.client.call("createPlan", { body: { occasion: "event", request: oneItem(card) } }), 409, "conflict");
        expect(err.message).toBe("That place or event isn't listed.");
      }
    }
    expect((await org.client.call("listPlans", {})).plans).toHaveLength(0);
  });

  it("a single item that is gone is refused in its own words", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    await env.admin.sql`update public.places set status = 'closed_permanently' where id = ${place!}`;
    const err = await expectApiError(
      org.client.call("createPlan", { body: { occasion: "dinner", request: oneItem({ placeId: place! }) } }),
      409, "conflict",
    );
    expect(err.message).toMatch(/has closed\.$/);

    const over = await eventAt(-6, -1);
    const ended = await expectApiError(
      org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: over }) } }),
      409, "conflict",
    );
    expect(ended.message).toMatch(/has ended\.$/);
  });
});

describe("pbp63: an event's date and time are fixed in the plan", () => {
  it("takes them from the event, whatever day and window were sent", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "event", request: oneItem({ eventId: gig }, inDays(9)) },
    });
    const e = await eventTimes(gig);
    const window = { start: e.startsAt.toISOString(), end: e.endsAt!.toISOString() };
    expect(plan.planDate).toBe(e.day);
    expect(plan.proposedWindow).toEqual(window);
    expect(plan.request).toMatchObject({ planDate: e.day, window });
  });

  it("the date is the day in the event's city: 01:30 in Nairobi is the next day", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    await env.admin.sql`
      update public.events
         set starts_at = (date_trunc('day', now() at time zone 'UTC') + interval '3 days 22 hours 30 minutes') at time zone 'UTC',
             ends_at = (date_trunc('day', now() at time zone 'UTC') + interval '4 days 1 hour') at time zone 'UTC'
       where id = ${gig}`;
    const { plan } = await org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: gig }) } });
    const e = await eventTimes(gig);
    expect(e.day).not.toBe(e.startsAt.toISOString().slice(0, 10));
    expect(plan.planDate).toBe(e.day);
  });

  it("an event with no end time runs 3 hours", async () => {
    const org = await signIn(env);
    const gig = await eventAt(30, null);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: gig }) } });
    const e = await eventTimes(gig);
    expect(plan.proposedWindow).toEqual({ start: e.startsAt.toISOString(), end: new Date(e.startsAt.getTime() + 3 * 3600_000).toISOString() });
  });

  it("cannot change its date: not by an edit, a confirmed time, time slots or a move", async () => {
    const org = await signIn(env);
    const [place, other] = await seedPlaces(env, 2);
    const gig = await seedEvent(env, place!);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: gig }) } });
    // A second place on the list does not free the time.
    await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: other! } });

    const later = inDays(9).proposedWindow;
    const edit = await expectApiError(
      org.client.call("updatePlan", { params: { planId: plan.id }, body: { proposedWindow: later } }), 409, "conflict");
    expect(edit.message).toMatch(FIXED);
    // Nothing else in the same edit is saved either.
    await expectApiError(
      org.client.call("updatePlan", { params: { planId: plan.id }, body: { title: "Moved", proposedWindow: later } }), 409, "conflict");
    const confirm = await expectApiError(
      org.client.call("confirmWindow", { params: { planId: plan.id }, body: later }), 409, "conflict");
    expect(confirm.message).toMatch(FIXED);
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { slots: [later.start] } }), 400);
    const move = await expectApiError(
      org.client.call("movePlan", { params: { planId: plan.id }, body: { planDate: later.start.slice(0, 10), proposedWindow: later } }),
      409, "conflict");
    expect(move.message).toMatch(FIXED);

    const after = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(after.planDate).toBe(plan.planDate);
    expect(after.proposedWindow).toEqual(plan.proposedWindow);
    expect(after.agreedWindow).toBeNull();
    expect(after.title).toBe(plan.title);
  });

  it("other changes still work, and the event's own time may be sent again", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: gig }) } });
    const same = plan.proposedWindow!;
    const edited = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { title: "Gig night", proposedWindow: same } });
    expect(edited.plan.title).toBe("Gig night");
    const confirmed = await org.client.call("confirmWindow", { params: { planId: plan.id }, body: same });
    expect(confirmed.plan.agreedWindow).toEqual(same);
  });

  it("works with no vote (RSVP): locked on the event at the event's time", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "event", preset: "picked", request: oneItem({ eventId: gig }) },
    });
    expect(plan.status).toBe("locked");
    expect(plan.planDate).toBe((await eventTimes(gig)).day);
  });

  it("a \"when?\" plan is refused: the event already says when", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    for (const shape of ["pick_time", "pick_both"] as const) {
      await expectApiError(
        org.client.call("createPlan", { body: { occasion: "event", mode: "open", shape, request: oneItem({ eventId: gig }) } }),
        400,
      );
    }
  });

  it("a postponed event has no date to plan", async () => {
    const org = await signIn(env);
    const [place] = await seedPlaces(env, 1);
    const gig = await seedEvent(env, place!);
    await env.admin.sql`update public.events set status = 'postponed' where id = ${gig}`;
    const err = await expectApiError(
      org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: gig }) } }), 409, "conflict");
    expect(err.message).toMatch(/postponed/);
  });

  it("an event that runs for days keeps the day picked inside its run, and that day is fixed", async () => {
    const org = await signIn(env);
    const fair = await eventAt(-48, 5 * 24);
    const picked = tomorrowEvening();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "event", request: oneItem({ eventId: fair }, picked) },
    });
    expect(plan.planDate).toBe(picked.planDate);
    expect(plan.proposedWindow).toEqual(picked.proposedWindow);
    await expectApiError(
      org.client.call("updatePlan", { params: { planId: plan.id }, body: { proposedWindow: inDays(3).proposedWindow } }), 409, "conflict");
    // A day after the event has closed is refused.
    await expectApiError(
      org.client.call("createPlan", { body: { occasion: "event", request: oneItem({ eventId: fair }, inDays(9)) } }), 409, "conflict");
  });

  it("a plan from a place, or from an Ask with several cards, can still change its time", async () => {
    const org = await signIn(env);
    const [a, b] = await seedPlaces(env, 2);
    const gig = await seedEvent(env, a!);
    const later = inDays(9).proposedWindow;
    const fromPlace = await org.client.call("createPlan", { body: { occasion: "dinner", request: oneItem({ placeId: a! }) } });
    const t = tomorrowEvening();
    const fromAsk = await org.client.call("createPlan", {
      body: { occasion: "dinner", request: { planDate: t.planDate, window: t.proposedWindow, cards: [{ placeId: b! }, { eventId: gig }] } },
    });
    expect(fromAsk.plan.proposedWindow).toEqual(t.proposedWindow);
    for (const { plan } of [fromPlace, fromAsk]) {
      const out = await org.client.call("updatePlan", { params: { planId: plan.id }, body: { proposedWindow: later } });
      expect(out.plan.proposedWindow).toEqual(later);
    }
  });
});
