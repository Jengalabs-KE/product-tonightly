/**
 * A pitch whose place, event or thing to do has since been hidden or taken down: the guest card says
 * so and gives nothing else about it, and no guest vote is taken on it. What the card says about
 * suggesting follows what the add call does. Also what a pitched thing to do tells a member about its
 * price. Needs the test database. Every name and place here is made up.
 */
import { randomUUID } from "node:crypto";
import { v2 } from "@tonightly/huddle-engine";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedEvent, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

/** A made-up thing to do with a made-up source. */
async function seedActivity(price: { min: number | null; max: number | null } = { min: null, max: null }) {
  const tag = randomUUID().slice(0, 8);
  const [a] = await env.admin.sql<{ id: string }[]>`
    insert into public.activities (city_id, area_id, title, kind, point, price_min_minor, price_max_minor, currency, listing_status)
    select c.id, (select id from public.areas where city_id = c.id order by slug limit 1), ${`Test Walk ${tag}`}, 'outdoors',
           extensions.st_setsrid(extensions.st_makepoint(36.8, -1.28), 4326)::extensions.geography, ${price.min}, ${price.max}, 'KES', 'live'
      from public.cities c where c.slug = 'nairobi'
    returning id`;
  const [source] = await env.admin.sql<{ id: string }[]>`
    insert into public.sources (key, type, name, url_or_handle, licence_class, reliability)
    values (${`test_${tag}`}, 'site', 'Test activity site', ${`https://${tag}.example`}, 'open', 0.7) returning id`;
  await env.admin.sql`insert into public.activity_sources (activity_id, source_id, url) values (${a!.id}, ${source!.id}, ${`https://${tag}.example/walk`})`;
  return a!.id;
}

async function planWith(cards: { placeId?: string; eventId?: string; activityId?: string }[]) {
  const org = await signIn(env);
  const at = tomorrowEvening();
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", preset: "simple", request: { planDate: at.planDate, window: at.proposedWindow, headCount: 4, cards } },
  });
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  return { org, plan, code: plan.linkCode!, pitches };
}

const kinds = {
  place: {
    seed: async () => ({ placeId: (await seedPlaces(env, 1))[0]! }),
    hide: (id: string) => env.admin.sql`update public.places set listing_status = 'hidden' where id = ${id}`,
  },
  event: {
    seed: async () => ({ eventId: await seedEvent(env, (await seedPlaces(env, 1))[0]!) }),
    hide: (id: string) => env.admin.sql`update public.events set listing_status = 'hidden' where id = ${id}`,
  },
  "thing to do": {
    seed: async () => ({ activityId: await seedActivity() }),
    hide: (id: string) => env.admin.sql`update public.activities set listing_status = 'hidden' where id = ${id}`,
  },
};

describe("a taken-down pitch on the guest link", () => {
  for (const [kind, k] of Object.entries(kinds)) {
    it(`a ${kind}: the card marks it gone, and a guest vote on it is refused`, async () => {
      const target = await k.seed();
      const [other] = await seedPlaces(env, 1);
      const { code, pitches } = await planWith([target, { placeId: other! }]);
      const id = Object.values(target)[0]!;
      const gone = pitches.find((p) => [p.placeId, p.eventId, p.activityId].includes(id))!.id;
      const kept = pitches.find((p) => p.id !== gone)!.id;

      const guest = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName: "Amani" } });
      const who = caller(env, { headers: { "x-guest-token": guest.token } });
      expect(guest.card.options.map((o) => o.gone)).toEqual([undefined, undefined]);
      await k.hide(id);

      const card = await who.client.call("getGuestPlan", { params: { linkCode: code } });
      expect(card.options.find((o) => o.pitchId === gone)).toMatchObject({ gone: true, name: "No longer listed", meta: null });
      expect(card.options.find((o) => o.pitchId === kept)!.gone).toBeUndefined();
      await expectApiError(who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: gone, value: "in" } }), 400, "bad_request");
      const [v] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where pitch_id = ${gone}`;
      expect(v!.n).toBe(0);
      await who.client.call("voteGuestPlan", { params: { linkCode: code }, body: { pitchId: kept, value: "in" } });
    });
  }
});

describe("suggesting on the guest link when pitches are gone", () => {
  /** A Simple plan that takes suggestions, with `count` places on its list. */
  async function suggestable(count: number) {
    const places = await seedPlaces(env, count);
    const p = await planWith(places.map((placeId) => ({ placeId })));
    await env.admin.sql`update public.plans set settings = settings || '{"suggest_another": true}' where id = ${p.plan.id}`;
    return { ...p, places };
  }
  async function join(code: string, firstName: string) {
    const { token } = await caller(env).client.call("joinGuestPlan", { params: { linkCode: code }, body: { firstName } });
    const who = caller(env, { headers: { "x-guest-token": token } });
    return {
      says: async () => (await who.client.call("getGuestPlan", { params: { linkCode: code } })).suggest,
      add: (placeId: string) => who.client.call("pitchGuestPlan", { params: { linkCode: code }, body: { placeId } }),
    };
  }

  it("a full list is full; with every option gone it is open and takes another", async () => {
    const { code, places } = await suggestable(v2.LIMITS.simpleOptionsMax);
    const guest = await join(code, "Amani");
    const [next] = await seedPlaces(env, 1);
    expect(await guest.says()).toBe("full");
    await expectApiError(guest.add(next!), 409, "pool_full");

    for (const id of places) await kinds.place.hide(id);
    expect(await guest.says()).toBe("open");
    await guest.add(next!);
    expect(await guest.says()).toBe("used");
  });

  it("a full open list is open only while a place can be swapped out", async () => {
    const org = await signIn(env);
    const at = tomorrowEvening();
    const places = await seedPlaces(env, v2.LIMITS.openListMax);
    const { plan } = await org.client.call("createPlan", {
      body: {
        occasion: "dinner", preset: "simple", mode: "open",
        request: { planDate: at.planDate, window: at.proposedWindow, headCount: 4, cards: places.map((placeId) => ({ placeId })) },
      },
    });
    const code = plan.linkCode!;
    const guest = await join(code, "Chausiku");
    const visitor = async () => (await caller(env).client.call("getGuestPlan", { params: { linkCode: code } })).suggest;
    const [next] = await seedPlaces(env, 1);

    // Every place is the organiser's: nothing can go, and the add call says so.
    expect(await visitor()).toBe("full");
    expect(await guest.says()).toBe("full");
    await expectApiError(guest.add(next!), 409, "pool_full");

    // A concierge pick with no In can go.
    await env.admin.sql`update public.pitches set by_tilly = true, pitched_by = null, source = 'tilly'
                         where plan_id = ${plan.id} and place_id = ${places[0]!}`;
    expect(await visitor()).toBe("open");
    expect(await guest.says()).toBe("open");
    await guest.add(next!);
    expect(await guest.says()).toBe("used");
  });

  it("the guest's own suggestion that has gone is still their one", async () => {
    const { code } = await suggestable(1);
    const guest = await join(code, "Baraka");
    const [own, next] = await seedPlaces(env, 2);
    await guest.add(own!);
    await kinds.place.hide(own!);
    expect(await guest.says()).toBe("used");
    await expectApiError(guest.add(next!), 409, "pitch_limit");
  });
});

describe("a pitched thing to do's price", () => {
  it("carries both ends of the price, so a screen can say Free or From", async () => {
    const free = await seedActivity({ min: 0, max: 0 });
    const range = await seedActivity({ min: 50_000, max: 150_000 });
    const { pitches } = await planWith([{ activityId: free }, { activityId: range }]);
    const target = (id: string) => pitches.find((p) => p.activityId === id)!.target;
    expect(target(free)).toMatchObject({ pricePerHeadMinor: 0, priceMaxMinor: 0 });
    expect(target(range)).toMatchObject({ pricePerHeadMinor: 50_000, priceMaxMinor: 150_000 });
  });
});
