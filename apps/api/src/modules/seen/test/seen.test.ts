/**
 * The Seen feed and invite links against a real database (own database `tonightly_seen`).
 * From apps/api: `npx vitest run --config src/modules/seen/vitest.config.ts`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fillPath } from "@tonightly/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeIp } from "../../../../test/helpers";
import { takesEnv, type Person, type TakesEnv } from "../../takes/test/helpers";
import { makeInviteToken } from "../invite-token";
import type { SeenRequestOf, SeenResponseOf } from "../mount";
import { seenRoutes, type SeenRouteName } from "../contract";

interface CallError {
  status: number;
  code: string;
  message: string;
}

function seenClient(env: TakesEnv, token: string | null) {
  const ip = fakeIp();
  return {
    async call<N extends SeenRouteName>(name: N, req?: SeenRequestOf<N>): Promise<SeenResponseOf<N>> {
      const def = seenRoutes[name];
      const r = (req ?? {}) as { params?: Record<string, string>; query?: Record<string, unknown> };
      let url = "http://api.test" + fillPath(def.path, r.params);
      if (r.query) url += `?${new URLSearchParams(Object.entries(r.query).map(([k, v]): [string, string] => [k, String(v)]))}`;
      const res = await env.app.request(url, {
        method: def.method,
        headers: { "x-forwarded-for": ip, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      });
      const json = (await res.json()) as { error?: CallError };
      if (!res.ok) throw { status: res.status, ...json.error } as CallError;
      return def.response.parse(json) as never;
    },
  };
}

async function fails(p: Promise<unknown>, status: number, code?: string): Promise<CallError> {
  try {
    await p;
  } catch (e) {
    const err = e as CallError;
    expect(`${err.status} ${err.code}`).toBe(`${status} ${code ?? err.code}`);
    return err;
  }
  throw new Error(`expected ${status}, but the call succeeded`);
}

let env: TakesEnv;
type Seen = ReturnType<typeof seenClient>;
const seen = (p: Person): Seen => seenClient(env, p.token);

beforeAll(async () => {
  env = await takesEnv();
});
afterAll(async () => {
  await env?.close();
});

async function take(author: Person, placeId?: string, minutesAgo = 0): Promise<string> {
  const place = placeId ?? (await env.place());
  const [t] = await env.admin.sql<{ id: string }[]>`
    insert into public.takes (author_id, place_id, overall, body, created_at)
    values (${author.userId}, ${place}, 4, 'Good night out', now() - make_interval(mins => ${minutesAgo}))
    returning id`;
  return t!.id;
}

async function visit(who: Person, opts: { shared?: boolean; planId?: string | null } = {}): Promise<string> {
  const place = await env.place({ subcategory: "Street food" });
  const [v] = await env.admin.sql<{ id: string }[]>`
    insert into public.visits (user_id, place_id, plan_id, visit_date, evidence, shared)
    values (${who.userId}, ${place}, ${opts.planId ?? null}, current_date, 'self', ${opts.shared ?? true}) returning id`;
  return v!.id;
}

async function follow(a: Person, b: Person) {
  await env.admin.sql`insert into public.follows (follower_id, followed_id) values (${a.userId}, ${b.userId}) on conflict do nothing`;
}

async function crew(name: string, ...people: Person[]): Promise<string> {
  const [c] = await env.admin.sql<{ id: string }[]>`insert into public.crews (name, created_by) values (${name}, ${people[0]!.userId}) returning id`;
  for (const p of people) await env.admin.sql`insert into public.crew_members (crew_id, user_id) values (${c!.id}, ${p.userId}) on conflict do nothing`;
  return c!.id;
}

async function plan(organiser: Person, kind: "plan" | "party" = "plan"): Promise<string> {
  const [p] = await env.admin.sql<{ id: string }[]>`
    insert into public.plans (kind, organiser_id, occasion, plan_date, proposed_window)
    values (${kind}, ${organiser.userId}, 'dinner', current_date - 1, tstzrange(now() - interval '26 hours', now() - interval '22 hours'))
    returning id`;
  return p!.id;
}

const ids = (f: SeenResponseOf<"getSeenFeed">) => f.items.map((i) => i.id);

describe("Seen feed: who shows", () => {
  it("a new user with no follows and no crew gets an empty cold-start feed, never strangers", async () => {
    const me = await env.person();
    const stranger = await env.person();
    await take(stranger);
    const f = await seen(me).call("getSeenFeed");
    expect(f).toEqual({ items: [], coldStart: true, nextPage: null });
  });

  it("a crew shared through its invite link shows nothing either way, and a follow still counts", async () => {
    const byHand = await env.person();
    const joiner = await env.person();
    const otherJoiner = await env.person();
    const crewId = await crew("Link lot", byHand);
    for (const p of [joiner, otherJoiner]) {
      await env.admin.sql`insert into public.crew_members (crew_id, user_id, joined_via) values (${crewId}, ${p.userId}, 'link')`;
    }
    const theirs = await take(byHand, undefined, 2);
    const joiners = await take(joiner, undefined, 1);
    await take(otherJoiner);

    expect(ids(await seen(byHand).call("getSeenFeed"))).toEqual([]);
    expect(ids(await seen(joiner).call("getSeenFeed"))).toEqual([]);

    await follow(joiner, byHand);
    expect(ids(await seen(joiner).call("getSeenFeed"))).toEqual([theirs]);
    expect(ids(await seen(byHand).call("getSeenFeed"))).toEqual([]);
    await follow(byHand, joiner);
    expect(ids(await seen(byHand).call("getSeenFeed"))).toEqual([joiners]);
  });

  it("shows only people the user follows or shares a crew with", async () => {
    const me = await env.person();
    const followed = await env.person();
    const crewMate = await env.person();
    const stranger = await env.person();
    const followsMe = await env.person(); // follows me, but I don't follow them
    await follow(me, followed);
    await follow(followsMe, me);
    await crew("Friday lot", me, crewMate);
    const a = await take(followed, undefined, 3);
    const b = await take(crewMate, undefined, 2);
    const c = await take(stranger, undefined, 1);
    const d = await take(followsMe, undefined, 1);
    const mine = await take(me);

    const f = await seen(me).call("getSeenFeed");
    expect(f.coldStart).toBe(false);
    expect(ids(f)).toEqual([b, a]); // newest first
    expect(ids(f)).not.toContain(c);
    expect(ids(f)).not.toContain(d);
    expect(ids(f)).not.toContain(mine);
    const byCrew = f.items.find((i) => i.id === b)!;
    const byFollow = f.items.find((i) => i.id === a)!;
    expect(byCrew.why).toBe("In your crew Friday lot");
    expect(byFollow.why).toBeNull();
    expect(byCrew.kind === "take" && byCrew.take.author?.id).toBe(crewMate.userId);
    expect(byCrew.kind === "take" && byCrew.name).toMatch(/^Test Place/);
  });

  it("drops a crew-mate once the crew is deleted or they leave", async () => {
    const me = await env.person();
    const mate = await env.person();
    const crewId = await crew("Gone soon", me, mate);
    const t = await take(mate);
    expect(ids(await seen(me).call("getSeenFeed"))).toEqual([t]);
    await env.admin.sql`update public.crews set deleted_at = now() where id = ${crewId}`;
    expect(await seen(me).call("getSeenFeed")).toMatchObject({ items: [], coldStart: true });

    const other = await crew("Still here", me, mate);
    expect(ids(await seen(me).call("getSeenFeed"))).toEqual([t]);
    await env.admin.sql`delete from public.crew_members where crew_id = ${other} and user_id = ${mate.userId}`;
    expect((await seen(me).call("getSeenFeed")).items).toEqual([]);
  });

  it("never shows anyone across a block, either way", async () => {
    const me = await env.person();
    const them = await env.person();
    await follow(me, them);
    const t = await take(them);
    expect(ids(await seen(me).call("getSeenFeed"))).toEqual([t]);
    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${them.userId}, ${me.userId})`;
    expect((await seen(me).call("getSeenFeed")).items).toEqual([]);
  });

  it("never shows a suspended or deleted account", async () => {
    const me = await env.person();
    const a = await env.person();
    const b = await env.person();
    await follow(me, a);
    await follow(me, b);
    await take(a);
    await take(b);
    await env.admin.sql`update public.users set status = 'suspended' where id = ${a.userId}`;
    await env.admin.sql`update public.users set deleted_at = now() where id = ${b.userId}`;
    expect((await seen(me).call("getSeenFeed")).items).toEqual([]);
  });

  it("shows only live Takes the author lets the viewer see", async () => {
    const me = await env.person();
    const them = await env.person();
    await follow(me, them);
    const hidden = await take(them);
    await env.admin.sql`update public.takes set status = 'hidden_pending' where id = ${hidden}`;
    const deleted = await take(them);
    await env.admin.sql`update public.takes set deleted_at = now() where id = ${deleted}`;
    const friendsOnly = await take(them);
    await env.admin.sql`insert into public.user_profiles (user_id, privacy) values (${them.userId}, ${env.admin.sql.json({ takes: "friends" })})
                        on conflict (user_id) do update set privacy = excluded.privacy`;
    // One-way follow is not "friends": nothing shows.
    expect((await seen(me).call("getSeenFeed")).items).toEqual([]);
    await follow(them, me);
    expect(ids(await seen(me).call("getSeenFeed"))).toEqual([friendsOnly]);
  });
});

describe("Seen feed: visits", () => {
  it("shows shared visits to friends only, with how many went but never who", async () => {
    const me = await env.person();
    const them = await env.person();
    const third = await env.person();
    await follow(me, them);
    const dinner = await plan(them);
    await env.admin.sql`insert into public.plan_members (plan_id, user_id, state) values (${dinner}, ${them.userId}, 'in'), (${dinner}, ${third.userId}, 'in')
                        on conflict (plan_id, user_id) do update set state = 'in'`;
    const shared = await visit(them, { planId: dinner });
    const unshared = await visit(them, { shared: false });

    // Visits default to friends (mutual follows): a one-way follow sees nothing.
    expect((await seen(me).call("getSeenFeed")).items).toEqual([]);
    await follow(them, me);
    const f = await seen(me).call("getSeenFeed");
    expect(ids(f)).toEqual([shared]);
    expect(ids(f)).not.toContain(unshared);
    const v = f.items[0]!;
    expect(v.kind).toBe("visit");
    if (v.kind !== "visit") return;
    expect(v.who.id).toBe(them.userId);
    expect(v.withCount).toBe(1);
    expect(v.meta).toBe("Street food");
    expect(JSON.stringify(v)).not.toContain(third.userId);
  });

  it("never shows a visit from a party", async () => {
    const me = await env.person();
    const them = await env.person();
    await follow(me, them);
    await follow(them, me);
    await visit(them, { planId: await plan(them, "party") });
    expect((await seen(me).call("getSeenFeed")).items).toEqual([]);
    // A shared visit outside a party does show, so the empty answer above is about the party.
    const ok = await visit(them);
    expect(ids(await seen(me).call("getSeenFeed"))).toEqual([ok]);
  });
});

describe("Seen feed: takedowns", () => {
  it("a removed or hidden place, and a removed event, drop out of Takes and visits", async () => {
    const me = await env.person();
    const them = await env.person();
    await follow(me, them);
    await follow(them, me);
    const livePlace = await env.place();
    const otherTake = await take(them, await env.place());
    const keepTake = await take(them, livePlace);
    const removedPlace = await env.place();
    const removedPlaceTake = await take(them, removedPlace);
    const hiddenPlace = await env.place();
    const [hv] = await env.admin.sql<{ id: string }[]>`
      insert into public.visits (user_id, place_id, visit_date, evidence, shared)
      values (${them.userId}, ${hiddenPlace}, current_date, 'self', true) returning id`;
    const evPlace = await env.place();
    const ev = await env.event(evPlace, 5);
    const [et] = await env.admin.sql<{ id: string }[]>`
      insert into public.takes (author_id, event_id, overall, body) values (${them.userId}, ${ev}, 4, 'Great gig') returning id`;
    // A live event whose venue place is later removed, and a live event with no venue row at all.
    const venueGone = await env.place();
    const evVenueGone = await env.event(venueGone, 5);
    const [vgt] = await env.admin.sql<{ id: string }[]>`
      insert into public.takes (author_id, event_id, overall, body) values (${them.userId}, ${evVenueGone}, 4, 'Venue closed') returning id`;
    const evNoVenue = await env.event(await env.place(), 5);
    await env.admin.sql`update public.events set place_id = null, venue_text = 'Pop-up on the lawn' where id = ${evNoVenue}`;
    const [nvt] = await env.admin.sql<{ id: string }[]>`
      insert into public.takes (author_id, event_id, overall, body) values (${them.userId}, ${evNoVenue}, 4, 'No venue row') returning id`;
    const before = ids(await seen(me).call("getSeenFeed"));
    expect(before).toEqual(expect.arrayContaining([removedPlaceTake, hv!.id, et!.id, keepTake, otherTake, vgt!.id, nvt!.id]));

    await env.admin.sql`update public.places set listing_status = 'removed' where id = ${removedPlace}`;
    await env.admin.sql`update public.places set listing_status = 'hidden' where id = ${hiddenPlace}`;
    await env.admin.sql`update public.events set listing_status = 'removed' where id = ${ev}`;
    await env.admin.sql`update public.places set listing_status = 'removed' where id = ${venueGone}`;
    const after = ids(await seen(me).call("getSeenFeed"));
    expect(after).not.toContain(removedPlaceTake);
    expect(after).not.toContain(hv!.id);
    expect(after).not.toContain(et!.id);
    expect(after).not.toContain(vgt!.id);
    expect(after).toContain(keepTake);
    expect(after).toContain(otherTake);
    expect(after).toContain(nvt!.id);
  });
});

describe("Seen feed: paging and access", () => {
  it("pages 20 at a time, newest first, with no repeats", async () => {
    const me = await env.person();
    const them = await env.person();
    await follow(me, them);
    const place = await env.place();
    const made: string[] = [];
    for (let i = 0; i < 23; i++) made.push(await take(them, place, 100 - i));
    const p0 = await seen(me).call("getSeenFeed");
    expect(p0.items).toHaveLength(20);
    expect(p0.nextPage).toBe(1);
    const p1 = await seen(me).call("getSeenFeed", { query: { page: 1 } });
    expect(p1.nextPage).toBeNull();
    expect([...ids(p0), ...ids(p1)]).toEqual([...made].reverse());
  });

  it("needs a signed-in member and a sane page", async () => {
    await fails(seenClient(env, null).call("getSeenFeed"), 401, "unauthorised");
    const me = await env.person();
    await fails(seen(me).call("getSeenFeed", { query: { page: -1 } }), 400, "bad_request");
    await fails(seen(me).call("getSeenFeed", { query: { page: 999 } }), 400, "bad_request");
  });
});

describe("invite links", () => {
  it("lets a friend follow you from your link, and then they see you in Seen", async () => {
    const me = await env.person();
    const friend = await env.person();
    const link = await seen(me).call("createInviteLink");
    expect(link.path).toBe(`/seen/invite/${link.token}`);

    const anon = await seenClient(env, null).call("getInvite", { params: { token: link.token } });
    expect(anon).toMatchObject({ inviter: { id: me.userId }, following: null, mine: false });
    expect(await seen(me).call("getInvite", { params: { token: link.token } })).toMatchObject({ mine: true });
    expect(await seen(friend).call("getInvite", { params: { token: link.token } })).toMatchObject({ following: false, mine: false });

    const t = await take(me);
    expect((await seen(friend).call("getSeenFeed")).coldStart).toBe(true);
    expect(await seen(friend).call("acceptInvite", { params: { token: link.token } })).toEqual({ following: true, user: expect.objectContaining({ id: me.userId }) });
    // Twice is fine.
    await seen(friend).call("acceptInvite", { params: { token: link.token } });
    expect(await seen(friend).call("getInvite", { params: { token: link.token } })).toMatchObject({ following: true });
    expect(ids(await seen(friend).call("getSeenFeed"))).toEqual([t]);
    // One way: accepting makes the friend follow you, not you them.
    const [back] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.follows where follower_id = ${me.userId} and followed_id = ${friend.userId}`;
    expect(back!.n).toBe(0);
  });

  it("refuses your own link, a changed or ended link, a guest, and anyone across a block", async () => {
    const me = await env.person();
    const other = await env.person();
    const { token } = await seen(me).call("createInviteLink");
    await fails(seen(me).call("acceptInvite", { params: { token } }), 400, "bad_request");
    await fails(seenClient(env, null).call("acceptInvite", { params: { token } }), 401);

    const forged = makeInviteToken("not-the-api-key-not-the-api-key-not", me.userId).token;
    expect((await fails(seen(other).call("getInvite", { params: { token: forged } }), 404, "not_found")).message).toMatch(/doesn't work/);
    const ended = makeInviteToken(env.config.hashKey, me.userId, new Date(Date.now() - 31 * 86_400_000)).token;
    expect((await fails(seen(other).call("acceptInvite", { params: { token: ended } }), 404, "not_found")).message).toMatch(/ended/);
    await fails(seen(other).call("getInvite", { params: { token: "short" } }), 400, "bad_request");

    await env.admin.sql`insert into public.blocks (blocker_id, blocked_id) values (${me.userId}, ${other.userId})`;
    await fails(seen(other).call("getInvite", { params: { token } }), 404, "not_found");
    await fails(seen(other).call("acceptInvite", { params: { token } }), 404, "not_found");
    const [n] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.follows where follower_id = ${other.userId}`;
    expect(n!.n).toBe(0);
  });

  it("stops working once the sender's account is deleted", async () => {
    const me = await env.person();
    const other = await env.person();
    const { token } = await seen(me).call("createInviteLink");
    await env.admin.sql`update public.users set deleted_at = now() where id = ${me.userId}`;
    await fails(seen(other).call("acceptInvite", { params: { token } }), 404, "not_found");
  });
});

describe("no contacts", () => {
  // plan/13 V13 and decision 31: Seen finds friends from crews and invite links only. Nothing in the
  // Seen API, mobile or web code reads, uploads or matches a contact book.
  const ROOT = resolve(__dirname, "../../../../../..");
  const DIRS = ["apps/api/src/modules/seen", "apps/mobile/src/features/seen", "apps/web/app/(consumer)/seen"];
  const BANNED = [/expo-contacts/, /\bContacts\./, /getContactsAsync/, /contact_matches/, /navigator\.contacts/, /ContactsManager/, /READ_CONTACTS/, /contactHashes|matchContacts/];

  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|js|mjs)$/.test(f) ? [p] : [];
    });
  }

  it("reads no contacts anywhere in Seen (grep)", () => {
    const checked: string[] = [];
    for (const d of DIRS) {
      for (const f of files(join(ROOT, d))) {
        // Test files are left out: they name these patterns to prove they are never used (the mobile
        // test asserts the contacts permission is never asked for).
        if (/[/\\](test|__tests__)[/\\]/.test(f) || /\.test\.tsx?$/.test(f)) continue;
        const text = readFileSync(f, "utf8");
        for (const b of BANNED) expect(b.test(text), `${f} matches ${b}`).toBe(false);
        checked.push(f);
      }
    }
    expect(checked.length).toBeGreaterThan(5);
  });
});
