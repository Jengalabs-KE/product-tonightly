/**
 * Contract tests for pbp62: a plan made from an Ask keeps the day, the window, the area, the budget a
 * head and the head count, and offers the cards as pitches with their sources and trust labels. An
 * ended card cannot be pitched. Needs the test database (not run where Docker is not there).
 * Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, nairobi, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** A made-up area no other test uses. */
async function ownArea() {
  const id = randomUUID().slice(0, 8);
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.areas (city_id, slug, name, polygon)
    values (${await nairobi(env)}, ${`madeup-${id}`}, ${`Madeup ${id}`},
            extensions.st_multi(extensions.st_makeenvelope(36.6, -1.45, 36.601, -1.449, 4326))::extensions.geography)
    returning id`;
  return a!.id;
}

/** "Tonight, Westlands, 4 people, 2,000 each", as the Ask sends it (tomorrow evening keeps the window in the future). */
function askRequest(areaId: string, cards: { placeId?: string; eventId?: string }[]) {
  const t = tomorrowEvening();
  return { planDate: t.planDate, window: t.proposedWindow, areaId, budgetPerHeadMinor: 200_000, currency: "KES", headCount: 4, cards };
}

const plansBy = async (userId: string) =>
  (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plans where organiser_id = ${userId}`)[0]!.n;

describe("pbp62: a plan from an Ask keeps everything", () => {
  it("gives a plan with the five fields and 3 pitches with sources and trust labels", async () => {
    const org = await signIn(env);
    const area = await ownArea();
    const [a, b] = await seedPlaces(env, 2);
    const gig = await seedEvent(env, a!);
    await env.admin.sql`update public.places set website = 'https://kito-grill.example/menu' where id = ${a!}`;
    await env.admin.sql`update public.events set ticket_url = 'https://tickets.example/mvua' where id = ${gig}`;

    const request = askRequest(area, [{ placeId: a! }, { placeId: b! }, { eventId: gig }]);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "birthday", request } });

    // The five fields, on the plan itself ...
    expect(plan.planDate).toBe(request.planDate);
    expect(plan.proposedWindow).toEqual(request.window);
    expect(plan.areaId).toBe(area);
    expect(plan.loop?.headCount).toBe(4);
    // ... and as the plan kept them (the budget has no column; it lives in the kept request).
    expect(plan.request).toMatchObject({
      planDate: request.planDate, window: request.window, areaId: area, budgetPerHeadMinor: 200_000, currency: "KES", headCount: 4,
    });

    // The cards are pitches, one each, in the order of the request.
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    expect(pitches).toHaveLength(3);
    const cards = plan.request!.cards;
    expect(cards).toHaveLength(3);
    for (const c of cards) expect(pitches.some((p) => p.id === c.pitchId && (p.placeId ?? p.eventId) === (c.placeId ?? c.eventId))).toBe(true);

    // Sources and trust labels come from our data, not from the caller.
    expect(cards.every((c) => c.sources.length > 0 && c.sources.every((s) => s.label.length > 0 && s.url.length > 0))).toBe(true);
    expect(cards[0]).toMatchObject({ placeId: a, reason: null, trust: "found" });
    expect(cards[0]!.sources[0]!.url).toBe("https://kito-grill.example/menu");
    expect(cards[1]!.sources[0]!.url).toBe(`/places/${b}`);
    expect(cards[2]).toMatchObject({ eventId: gig, trust: "verified" });
    expect(cards[2]!.sources[0]).toMatchObject({ label: "Ticket page", url: "https://tickets.example/mvua" });

    // The same request comes back on a later read.
    const again = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan;
    expect(again.request).toEqual(plan.request);
  });

  it("an ended event cannot be pitched, and no plan is made", async () => {
    const org = await signIn(env);
    const [a, b] = await seedPlaces(env, 2);
    const gig = await seedEvent(env, a!);
    await env.admin.sql`update public.events set starts_at = now() - interval '6 hours', ends_at = now() - interval '1 hour' where id = ${gig}`;
    const before = await plansBy(org.userId);
    const err = await expectApiError(
      org.client.call("createPlan", { body: { occasion: "birthday", request: askRequest(await ownArea(), [{ placeId: b! }, { eventId: gig }]) } }),
      409, "conflict",
    );
    expect(err.message).toMatch(/has ended/);
    expect(await plansBy(org.userId)).toBe(before);
  });

  it("a cancelled event, a closed place and a place no longer listed cannot be pitched", async () => {
    const org = await signIn(env);
    const [a, b, c, d] = await seedPlaces(env, 4);
    const gig = await seedEvent(env, a!);
    await env.admin.sql`update public.events set status = 'cancelled' where id = ${gig}`;
    await env.admin.sql`update public.places set status = 'closed_permanently' where id = ${b!}`;
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${c!}`;
    const area = await ownArea();
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: askRequest(area, [{ placeId: d! }, { eventId: gig }]) } }), 409, "conflict");
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: askRequest(area, [{ placeId: d! }, { placeId: b! }]) } }), 409, "conflict");
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: askRequest(area, [{ placeId: d! }, { placeId: c! }]) } }), 409, "conflict");
    expect(await plansBy(org.userId)).toBe(0);
  });

  it("a card carrying a line of its own is refused with 400 (a personal line never reaches a shared plan)", async () => {
    const org = await signIn(env);
    const [a] = await seedPlaces(env, 1);
    const request = askRequest(await ownArea(), [{ placeId: a! }]);
    const withLine = { ...request, cards: [{ placeId: a!, reason: "You've been here 3 times" }] };
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: withLine } as never }), 400);
  });

  it("an ended, cancelled or closed item cannot be added to a plan that exists; a live one can", async () => {
    const org = await signIn(env);
    const [start, live, closedNow, closedFor, hidden] = await seedPlaces(env, 5);
    const ended = await seedEvent(env, start!);
    const noEnd = await seedEvent(env, start!);
    const cancelled = await seedEvent(env, start!);
    const liveGig = await seedEvent(env, start!);
    await env.admin.sql`update public.events set starts_at = now() - interval '6 hours', ends_at = now() - interval '1 hour' where id = ${ended}`;
    await env.admin.sql`update public.events set starts_at = now() - interval '4 hours', ends_at = null where id = ${noEnd}`;
    await env.admin.sql`update public.events set status = 'cancelled' where id = ${cancelled}`;
    await env.admin.sql`update public.places set status = 'closed_permanently' where id = ${closedNow!}`;
    await env.admin.sql`update public.places set status = 'closed_temporarily' where id = ${closedFor!}`;
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hidden!}`;
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", request: askRequest(await ownArea(), [{ placeId: start! }]) } });
    const pitchRows = async () => (await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.pitches where plan_id = ${plan.id}`)[0]!.n;
    expect(await pitchRows()).toBe(1);

    for (const body of [{ eventId: ended }, { eventId: noEnd }, { eventId: cancelled }, { placeId: closedNow! }, { placeId: closedFor! }]) {
      const err = await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body }), 409, "conflict");
      expect(err.message).not.toMatch(/Leave it out/);
    }
    // An unlisted item keeps the answer it had before.
    await expectApiError(org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: hidden! } }), 404, "not_listed");
    expect(await pitchRows()).toBe(1);

    await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: live! } });
    await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId: liveGig } });
    expect(await pitchRows()).toBe(3);
  });

  it("a card that is not in our data is refused with 404", async () => {
    const org = await signIn(env);
    const [a] = await seedPlaces(env, 1);
    await expectApiError(
      org.client.call("createPlan", { body: { occasion: "dinner", request: askRequest(await ownArea(), [{ placeId: a! }, { placeId: randomUUID() }]) } }),
      404, "not_found",
    );
  });

  it("a caller cannot send its own label or link, or also send the fields the request brings", async () => {
    const org = await signIn(env);
    const [a, b] = await seedPlaces(env, 2);
    const t = tomorrowEvening();
    const request = askRequest(await ownArea(), [{ placeId: a! }, { placeId: b! }]);
    const forged = { ...request, cards: [{ placeId: a!, trust: "verified" }, { placeId: b! }] };
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: forged } as never }), 400);
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request, ...t } as never }), 400);
  });

  it("the open vote takes up to 6 cards; Simple mode keeps its 3", async () => {
    const org = await signIn(env);
    const places = await seedPlaces(env, 4);
    const area = await ownArea();
    const cards = places.map((placeId) => ({ placeId }));
    await expectApiError(org.client.call("createPlan", { body: { occasion: "dinner", request: askRequest(area, cards) } }), 400);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", mode: "open", request: askRequest(area, cards) } });
    expect(plan.request!.cards).toHaveLength(4);
  });

  it("only people in the plan can read the request", async () => {
    const org = await signIn(env);
    const stranger = await signIn(env);
    const places = await seedPlaces(env, 2);
    const { plan } = await org.client.call("createPlan", {
      body: { occasion: "dinner", request: askRequest(await ownArea(), places.map((placeId) => ({ placeId }))) },
    });
    await expectApiError(stranger.client.call("getPlan", { params: { planId: plan.id } }), 404);
  });

  it("older plans are untouched: a plan made without a request has none", async () => {
    const org = await signIn(env);
    const places = await seedPlaces(env, 3);
    const { plan } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", options: places } });
    expect(plan.request ?? null).toBeNull();
    const { plan: old } = await org.client.call("createPlan", { body: { occasion: "dinner", ...tomorrowEvening() } });
    expect(old.request ?? null).toBeNull();
  });
});
