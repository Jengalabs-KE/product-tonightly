/**
 * DECISIONS row 7: an event keeps the stricter of its own age limit and its venue's. An event that says
 * nothing, or says "all ages", at an 18+ venue is 18+ on the event page, on the plan option and in the plan
 * rule. The rule is decision 60: nobody is asked their age and a missing answer blocks nothing; only someone
 * who said they are under 18 rules it out, and only they are told why. Every name, place and event is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const OWN = /you told us you're under 18/;
const GROUP = "That place doesn't fit everyone's needs, so it can't be picked.";

type Said = "nothing" | "under 18";

async function person(firstName: string) {
  const who = await signIn(env);
  await who.client.call("updateMe", { body: { firstName } });
  return who;
}

/** The person's own "I'm under 18" switch in Me. */
const say = (who: Awaited<ReturnType<typeof person>>, saidUnder18: boolean) => who.client.call("updateMe", { body: { saidUnder18 } });

/** A made-up event tomorrow evening. `venue: "none"` is an event with no venue on our list. */
async function gig(venue: number | null | "none", own: number | null) {
  const [placeId] = await seedPlaces(env, 1);
  const eventId = await seedEvent(env, placeId!);
  const { start, end } = tomorrowEvening().proposedWindow;
  await env.admin.sql`update public.places set age_limit = ${venue === "none" ? null : venue} where id = ${placeId!}`;
  await env.admin.sql`update public.events set age_limit = ${own}, starts_at = ${start}, ends_at = ${end} where id = ${eventId}`;
  if (venue === "none")
    await env.admin.sql`update public.events set place_id = null, venue_text = 'Made-up Garden',
      venue_location = extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography where id = ${eventId}`;
  return eventId;
}

/**
 * An open plan of two with the event suggested by the organiser. The organiser says they are under 18 only once
 * it is on the plan: before that the suggestion itself is refused. Only a plan with no preset gives a warning.
 */
async function planOn(eventId: string, organiser: Said, friendSaid: Said, preset?: "simple") {
  const org = await person("Zawadi");
  const friend = await person("Baraka");
  if (friendSaid === "under 18") await say(friend, true);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), ...(preset ? { preset } : {}) } });
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitch, warning } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId, source: "search" } });
  if (organiser === "under 18") await say(org, true);
  const pick = () => org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch.id, how: "pick" } } });
  const status = async () => (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.status;
  return { org, friend, pitch, warning, pick, status };
}

// [what it is, the venue's limit, the event's own limit, the limit that counts]
const CASES: [string, number | null | "none", number | null, number | null][] = [
  ["18+ venue, event says nothing", 18, null, 18],
  ["18+ venue, event says all ages", 18, 0, 18],
  ["21+ venue, event says 18", 21, 18, 21],
  ["all-ages venue, 18+ event", 0, 18, 18],
  ["venue says nothing, 18+ event", null, 18, 18],
  ["no listed venue, 18+ event", "none", 18, 18],
  ["neither says anything", null, null, null],
  ["under-18 limits only", 12, 16, 16],
];

describe("an event's age limit is the stricter of its own and its venue's", () => {
  it.each(CASES)("%s: shown on its page and its plan option, and it blocks nobody who said nothing", async (_what, venue, own, counts) => {
    const eventId = await gig(venue, own);
    const w = await planOn(eventId, "nothing", "nothing", "simple");
    for (const who of [w.friend, caller(env)])
      expect((await who.client.call("getEvent", { params: { eventId } })).event.ageLimit).toBe(counts);
    expect(w.pitch.target!.ageLimit ?? null).toBe(counts);
    await w.pick();
    expect(await w.status()).toBe("locked");
  });

  it.each(CASES)("%s: with a friend who said they are under 18", async (_what, venue, own, counts) => {
    const w = await planOn(await gig(venue, own), "nothing", "under 18", "simple");
    if (counts !== null && counts >= 18) {
      expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GROUP);
      expect(await w.status()).not.toBe("locked");
      await say(w.friend, false);
    }
    await w.pick();
    expect(await w.status()).toBe("locked");
  });

  it("nobody said anything: no warning about the limit", async () => {
    const { warning } = await planOn(await gig(18, null), "nothing", "nothing");
    expect(warning ?? "").not.toMatch(/18|everyone's needs/);
  });

  it("the person who said they are under 18 is told so, at the pick and when they suggest it", async () => {
    const eventId = await gig(18, null);
    const w = await planOn(eventId, "under 18", "nothing", "simple");
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toMatch(OWN);
    const { plan } = await w.org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening() } });
    const again = w.org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId, source: "search" } });
    expect((await expectApiError(again, 409, "conflict")).message).toMatch(OWN);
  });

  it("someone else's answer is never named", async () => {
    const w = await planOn(await gig(18, null), "nothing", "under 18");
    expect(w.warning).toContain("it doesn't fit everyone's needs");
    expect(w.warning).not.toMatch(/18/);
  });

  it("a venue that becomes 18+ after the event was suggested counts from then on", async () => {
    const eventId = await gig(null, null);
    const w = await planOn(eventId, "nothing", "under 18", "simple");
    await env.admin.sql`update public.places set age_limit = 18 where id = (select place_id from public.events where id = ${eventId})`;
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GROUP);
  });

  it("a hidden venue's limit still counts, on the event's page and in the list", async () => {
    const eventId = await gig(18, null);
    const [e] = await env.admin.sql<{ placeId: string }[]>`
      update public.places set listing_status = 'hidden' where id = (select place_id from public.events where id = ${eventId}) returning id as place_id`;
    const quiet = await person("Zawadi");
    const young = await person("Baraka");
    await say(young, true);
    const listed = async (who: ReturnType<typeof caller>) =>
      (await who.client.call("listEvents", { query: { placeId: e!.placeId } })).events.map((x) => x.id);
    for (const who of [quiet, caller(env)]) {
      expect((await who.client.call("getEvent", { params: { eventId } })).event.ageLimit).toBe(18);
      expect(await listed(who)).toEqual([eventId]);
    }
    expect((await expectApiError(young.client.call("getEvent", { params: { eventId } }), 404, "not_found")).message).toMatch(OWN);
    expect(await listed(young)).toEqual([]);
  });
});
