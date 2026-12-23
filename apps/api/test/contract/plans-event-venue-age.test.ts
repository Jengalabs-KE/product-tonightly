/**
 * DECISIONS row 7: an event keeps the stricter of its own age limit and its venue's. An event that says
 * nothing, or says "all ages", at an 18+ venue is 18+ for the plan rule, for the words about someone's own
 * missing answer, and on the event page. Every name, place and event is made up.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

const OWN = /haven't told us you're 18 or older/;
const GROUP = "That place doesn't fit everyone's needs, so it can't be picked.";

async function person(firstName: string, adult: boolean) {
  const who = await signIn(env);
  await who.client.call("updateMe", { body: { firstName, declared18Plus: adult } });
  return who;
}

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

/** An open plan of two with the event pitched by the organiser. Only a plan with no preset gives the pitcher a warning. */
async function planOn(eventId: string, organiserAdult: boolean, friendAdult: boolean, preset?: "simple") {
  const org = await person("Zawadi", organiserAdult);
  const friend = await person("Baraka", friendAdult);
  const { plan } = await org.client.call("createPlan", { body: { occasion: "drinks", ...tomorrowEvening(), ...(preset ? { preset } : {}) } });
  await friend.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
  const { pitch, warning } = await org.client.call("createPitch", { params: { planId: plan.id }, body: { eventId, source: "search" } });
  const pick = () => org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch.id, how: "pick" } } });
  const status = async () => (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.status;
  return { org, friend, warning, pick, status };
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
  it.each(CASES)("%s", async (_what, venue, own, counts) => {
    const eventId = await gig(venue, own);
    const w = await planOn(eventId, true, false, "simple");
    // The event page says the same limit as the rule uses.
    expect((await w.friend.client.call("getEvent", { params: { eventId } })).event.ageLimit).toBe(counts);
    if (counts !== null && counts >= 18) {
      expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GROUP);
      expect(await w.status()).not.toBe("locked");
      await w.friend.client.call("updateMe", { body: { declared18Plus: true } });
    }
    await w.pick();
    expect(await w.status()).toBe("locked");
  });

  it("the person who did not say they are 18 is told so, in the warning and at the pick", async () => {
    const eventId = await gig(18, null);
    expect((await planOn(eventId, false, true)).warning).toMatch(OWN);
    const w = await planOn(eventId, false, true, "simple");
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toMatch(OWN);
  });

  it("someone else's missing answer is never named", async () => {
    const w = await planOn(await gig(18, null), true, false);
    expect(w.warning).toContain("it doesn't fit everyone's needs");
    expect(w.warning).not.toMatch(/18/);
  });

  it("a venue that becomes 18+ after the event was pitched counts from then on", async () => {
    const eventId = await gig(null, null);
    const w = await planOn(eventId, true, false, "simple");
    await env.admin.sql`update public.places set age_limit = 18 where id = (select place_id from public.events where id = ${eventId})`;
    expect((await expectApiError(w.pick(), 409, "conflict")).message).toBe(GROUP);
  });
});
