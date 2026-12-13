/**
 * Contract tests for pbp63: a plan from one item ("Plan this"). The item is the first pitch. A plan
 * made from an event takes the event's date and time, and they cannot be changed. Needs the test
 * database (not run where Docker is not there). Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** What "Plan this" sends: one card, and a day and window the server may replace for an event. */
function oneItem(card: { placeId?: string; eventId?: string; activityId?: string }, at = tomorrowEvening()) {
  return { planDate: at.planDate, window: at.proposedWindow, headCount: 4, cards: [card] };
}

/** A made-up thing to do, with a made-up source unless `sourced` is false. */
async function seedActivity(over: { status?: string; sourced?: boolean; placeId?: string } = {}) {
  const tag = randomUUID().slice(0, 8);
  const title = `Test Walk ${tag}`;
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.activities (city_id, area_id, title, kind, place_id, point, listing_status)
    select c.id, (select id from public.areas where city_id = c.id order by slug limit 1), ${title}, 'outdoors', ${over.placeId ?? null},
           extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, 'live'
      from public.cities c where c.slug = 'nairobi'
    returning id`;
  if (over.sourced !== false) {
    const [source] = await env.admin.sql<{ id: string }[]>`
      insert into public.sources (key, type, name, url_or_handle, licence_class, reliability)
      values (${`test_${tag}`}, 'site', 'Test activity site', ${`https://${tag}.example`}, 'open', 0.7) returning id`;
    await env.admin.sql`insert into public.activity_sources (activity_id, source_id, url) values (${a!.id}, ${source!.id}, ${`https://${tag}.example/walk`})`;
  }
  // Set after the source link: a removed thing to do takes no new one.
  if (over.status) await env.admin.sql`update public.activities set listing_status = ${over.status} where id = ${a!.id}`;
  return { id: a!.id, title };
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

  it("from a thing to do", async () => {
    const org = await signIn(env);
    const { id, title } = await seedActivity();
    const request = oneItem({ activityId: id });
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", request } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toHaveLength(1);
    expect(pitches[0]).toMatchObject({ activityId: id, placeId: null, eventId: null, target: { name: title, category: "outdoors" } });
    expect(plan.request!.cards).toMatchObject([{ activityId: id, placeId: null, eventId: null, name: title, trust: "found" }]);
    // A thing to do has no time of its own: the plan keeps the day and window that were sent.
    expect(plan.planDate).toBe(request.planDate);
    expect(plan.proposedWindow).toEqual(request.window);
    // The title is read from the listing, not kept on the plan.
    const [row] = await env.admin.sql<{ s: string }[]>`select settings::text as s from public.plans where id = ${plan.id}`;
    expect(row!.s).not.toContain(title);
    await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { activityId: id } }), 409, "already_pitched");
  });

  it("from a thing to do, as the app screens send it: open vote, no head count", async () => {
    const org = await signIn(env);
    const { id } = await seedActivity();
    const { planDate, window, cards } = oneItem({ activityId: id });
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", mode: "open", request: { planDate, window, cards }, settings: { tillyPicks: false } },
    });
    expect(plan.proposedWindow).toEqual(window);
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toMatchObject([{ activityId: id }]);
  });

  for (const loop of [true, false]) {
    it(`a thing to do can be pitched into an open ${loop ? "group-loop" : "older"} plan, by its ID only`, async () => {
      const org = await signIn(env);
      const { id, title } = await seedActivity();
      const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...(loop ? { mode: "open" as const } : {}), ...tomorrowEvening() } });
      // Every new plan is a group-loop one; the older kind is what is left from before.
      if (!loop) await env.admin.sql`update public.plans set settings = settings - 'loop' where id = ${plan.id}`;
      const params = { planId: plan.id };
      const { pitch } = await org.client.call("createPitch", { params, body: { activityId: id } });
      expect(pitch).toMatchObject({ activityId: id, placeId: null, eventId: null, mine: true, target: { name: title } });
      expect((await org.client.call("listPitches", { params })).pitches).toMatchObject([{ id: pitch.id, activityId: id }]);
      await expectApiError(org.client.call("createPitch", { params, body: { activityId: id } }), 409, "already_pitched");
      const [row] = await env.admin.sql<{ s: string }[]>`
        select (select row_to_json(p)::text from public.plans p where p.id = ${plan.id})
            || (select json_agg(x)::text from public.pitches x where x.plan_id = ${plan.id}) as s`;
      expect(row!.s).not.toContain(title);

      // Taken down: it cannot be added again, and the pitch no longer names it.
      const hidden = await seedActivity({ status: "hidden" });
      const err = await expectApiError(org.client.call("createPitch", { params, body: { activityId: hidden.id } }), 409, "conflict");
      expect(err.message).not.toContain(hidden.title);
      await env.admin.sql`update public.activities set listing_status = 'removed' where id = ${id}`;
      expect(JSON.stringify(await org.client.call("listPitches", { params }))).not.toContain(title);
    });
  }

  it("a hidden, removed, unsourced or hidden-venue thing to do cannot be planned, and is not named", async () => {
    const org = await signIn(env);
    const [venue] = await seedPlaces(env, 1);
    const gone = [
      await seedActivity({ status: "hidden" }),
      await seedActivity({ status: "removed" }),
      await seedActivity({ sourced: false }),
      await seedActivity({ placeId: venue! }),
    ];
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${venue!}`;
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", mode: "open", ...tomorrowEvening() } });
    for (const { id, title } of gone) {
      await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { activityId: id } }), 409, "conflict");
      const err = await expectApiError(
        org.client.call("createPlan", { body: { occasion: "dinner", request: oneItem({ activityId: id }) } }), 409, "conflict");
      expect(err.message).toBe("That thing to do isn't listed.");
      expect(err.message).not.toContain(title);
    }
    // An unknown id, or a thing to do's id sent as a place or an event, finds nothing.
    const live = await seedActivity();
    for (const card of [{ activityId: randomUUID() }, { placeId: live.id }, { eventId: live.id }])
      await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: oneItem(card) } }), 404, "not_found");
    // Only the plan the pitches were tried on is there, and nothing got onto it.
    expect((await org.client.call("listPlans", {})).plans.map((p) => p.id)).toEqual([plan.id]);
    expect((await org.client.call("listPitches", { params: { planId: plan.id } })).pitches).toEqual([]);
  });

  it("a thing to do hidden after the plan was made is no longer shown, and takes no vote", async () => {
    const org = await signIn(env);
    const { id, title } = await seedActivity();
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", mode: "open", request: oneItem({ activityId: id }) } });
    await env.admin.sql`update public.activities set listing_status = 'hidden' where id = ${id}`;
    const after = await org.client.call("getPlan", { params: { planId: plan.id } });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(after.plan.request!.cards).toEqual([]);
    expect(pitches).toMatchObject([{ activityId: id, target: null }]);
    expect(JSON.stringify([after, pitches])).not.toContain(title);
    await expectApiError(
      org.client.call("castVote", { params: { planId: plan.id, pitchId: pitches[0]!.id }, body: { value: "in", via: "list" } }),
      404, "not_found");
  });

  it("a hidden thing to do takes no guest vote, and a decided plan cannot be moved onto it", async () => {
    const org = await signIn(env);
    const { id } = await seedActivity();
    const [place] = await seedPlaces(env, 1);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", mode: "open", request: { ...oneItem({ activityId: id }), cards: [{ activityId: id }, { placeId: place! }] } },
    });
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    const onActivity = pitches.find((p) => p.activityId === id)!.id;
    const onPlace = pitches.find((p) => p.placeId === place)!.id;
    await env.admin.sql`update public.activities set listing_status = 'hidden' where id = ${id}`;
    const j = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Test Guest" } });
    const guest = caller(env, { headers: { "x-guest-token": j.token } });
    await expectApiError(guest.client.call("voteGuestPlan", { params: { linkCode: plan.linkCode! }, body: { pitchId: onActivity, value: "in" } }), 400);
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: onPlace, how: "pick" } } });
    await expectApiError(org.client.call("updatePlan", { params: { planId: plan.id }, body: { repick: { pitchId: onActivity } } }), 404);
    const [row] = await env.admin.sql<{ d: string }[]>`select decided_pitch_id as d from public.plans where id = ${plan.id}`;
    expect(row!.d).toBe(onPlace);
  });

  it("a decided plan on a thing to do can be marked as gone to, with no visit recorded", async () => {
    const org = await signIn(env);
    const { id } = await seedActivity();
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", preset: "picked", request: oneItem({ activityId: id }) },
    });
    expect(plan.status).toBe("locked");
    await env.admin.sql`update public.plans set agreed_window = tstzrange(now() - interval '2 days', now() - interval '46 hours') where id = ${plan.id}`;
    await org.client.call("nightWent", { params: { planId: plan.id }, body: { went: true } });
    expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.status).toBe("happened");
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.visits where plan_id = ${plan.id}`;
    expect(n!.n).toBe(0);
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
