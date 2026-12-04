/**
 * Contract tests: Can't in the open vote (plan/12 1.5 and row 42; task plg3k).
 * Needs the database: run with `pnpm --filter api test:db` first, then this file.
 * Every name, reason and place here is made up.
 *
 * Covered: a member's Can't removes the place and the organiser sees a count, never who or why; a
 * guest's Can't flags the place ("A guest can't do this one") with Keep and Remove; Keep puts the
 * line on the decided card; the floor of 2; a profile limit cannot be kept; shape D and Simple mode
 * refuse Can't; one Can't per person; no reason reaches the database.
 *
 * The note "None of these work for me" (Simple mode): a member's and a guest's note reach the
 * organiser alone (not the co-organiser, a member, a guest or an outsider); refused outside Simple
 * mode, from an outsider, on a decided plan, over 200 characters and a second time; stored in its
 * own table and nowhere else. The table's row rules are tested in
 * supabase/tests/plg3k_organiser_note_test.sql.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { caller, expectApiError, seedPlaces, signIn, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

let env: TestEnv;
beforeAll(async () => {
  env = await testEnv();
});
afterAll(async () => env.close());

type Who = Awaited<ReturnType<typeof signIn>>;

/** An organiser and friends who joined by the link, all in; an open-vote plan with these places. */
async function openPlan(opts: { friends?: number; places?: number; mode?: "simple" | "open" } = {}) {
  const places = await seedPlaces(env, opts.places ?? 4);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", mode: opts.mode ?? "open", options: places },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 3); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  await env.admin.sql`update public.plan_members set state = 'in' where plan_id = ${plan.id}`;
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, friends, plan, places, pitch };
}

const cant = (who: Who, planId: string, pitchId: string, reason?: string) =>
  who.client.call("castCant", { params: { planId, pitchId }, body: reason === undefined ? {} : { reason } });
const view = (who: Who, planId: string) => who.client.call("getCants", { params: { planId } });
const vote = (who: Who, planId: string, pitchId: string, value: "in" | "maybe" | "pass") =>
  who.client.call("castVote", { params: { planId, pitchId }, body: { value } });
const decide = (org: Who, planId: string, pitchId: string, choice: "keep" | "remove") =>
  org.client.call("overrideCant", { params: { planId, pitchId }, body: { choice } });

async function joinGuest(linkCode: string, firstName: string) {
  const res = await caller(env).client.call("joinGuestPlan", { params: { linkCode }, body: { firstName } });
  return { ...res, who: caller(env, { headers: { "x-guest-token": res.token } }) };
}
const guestCant = (g: Awaited<ReturnType<typeof joinGuest>>, linkCode: string, pitchId: string, reason?: string) =>
  g.who.client.call("cantGuestPlan", { params: { linkCode }, body: reason === undefined ? { pitchId } : { pitchId, reason } });

describe("a member's Can't", () => {
  it("removes the place; the organiser sees a count and never who or why", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 3 });
    const [b, c, d] = friends;
    const A = pitch(places[0]!);
    // The organiser and c would carry A.
    await vote(org, plan.id, A, "in");
    await vote(c!, plan.id, A, "in");
    await vote(d!, plan.id, pitch(places[1]!), "in");

    const answer = await cant(b!, plan.id, A, "too far for me");
    expect(answer).toMatchObject({ pitchId: A, removed: true });

    const seen = await view(org, plan.id);
    expect(seen.floor).toBe(2);
    expect(seen.places).toHaveLength(1);
    expect(seen.places[0]).toMatchObject({ pitchId: A, memberCants: 1, guestCants: 0, removed: true, line: "1 person can't do this one" });
    // Counts only: nothing in the answer names the person or the reason.
    const text = JSON.stringify(seen);
    expect(text).not.toContain(b!.userId);
    expect(text).not.toContain("too far");

    // Only the organiser and co-organiser see the counts; a plain member does not.
    await expectApiError(view(d!, plan.id), 403);
    await expectApiError(view(await signIn(env), plan.id), 404);

    // The removed place cannot win, even with more In votes than any other.
    const locked = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result.winningPitchId).not.toBe(A);
  });

  it("is one per person per plan", async () => {
    const { friends, plan, places, pitch } = await openPlan({ friends: 2 });
    const [b] = friends;
    await cant(b!, plan.id, pitch(places[0]!));
    await expectApiError(cant(b!, plan.id, pitch(places[1]!)), 409, "conflict");
    await expectApiError(cant(b!, plan.id, pitch(places[0]!)), 409, "conflict");
    const rows = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_cants where plan_id = ${plan.id}`;
    expect(rows[0]!.n).toBe(1);
  });

  it("is refused for a stranger, a person who is not in, an unknown place and a decided plan", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 2 });
    const [b, c] = friends;
    await expectApiError(cant(await signIn(env), plan.id, pitch(places[0]!)), 404);
    await env.admin.sql`update public.plan_members set state = 'invited' where plan_id = ${plan.id} and user_id = ${c!.userId}`;
    await expectApiError(cant(c!, plan.id, pitch(places[0]!)), 409, "conflict");
    await expectApiError(cant(b!, plan.id, "11111111-1111-4111-8111-111111111111"), 404);
    await vote(b!, plan.id, pitch(places[1]!), "in");
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    await expectApiError(cant(b!, plan.id, pitch(places[0]!)), 409, "plan_closed");
  });
});

describe("no reason is stored", () => {
  it("a Can't sent with a reason stores an empty reason, for a member and for a guest", async () => {
    const { friends, plan, places, pitch } = await openPlan({ friends: 1 });
    const [b] = friends;
    await cant(b!, plan.id, pitch(places[0]!), "I'm vegetarian and this is a steakhouse");
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await guestCant(g, plan.linkCode!, pitch(places[1]!), "my ex works there");
    const rows = await env.admin.sql<{ source: string; reason: string | null }[]>`
      select source, reason from public.plan_cants where plan_id = ${plan.id} order by source`;
    expect(rows).toEqual([{ source: "guest", reason: null }, { source: "member", reason: null }]);
    // Nothing of either sentence reached any column of the table.
    const [leak] = await env.admin.sql<{ n: number }[]>`
      select count(*)::int as n from public.plan_cants c where plan_id = ${plan.id} and c::text ~* '(vegetarian|steakhouse|works there)'`;
    expect(leak!.n).toBe(0);
  });
});

describe("a guest's Can't", () => {
  it("flags the place: \"A guest can't do this one\", with Keep and Remove, and the place stays", async () => {
    const { org, plan, places, pitch } = await openPlan({ friends: 1 });
    const A = pitch(places[0]!);
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await vote(org, plan.id, A, "in");
    const card = await guestCant(g, plan.linkCode!, A);
    expect(card.options.map((o) => o.pitchId)).toContain(A);

    const seen = await view(org, plan.id);
    expect(seen.places).toEqual([
      expect.objectContaining({ pitchId: A, memberCants: 0, guestCants: 1, removed: false, line: "A guest can't do this one", canKeep: true, canRemove: true }),
    ]);
    expect(JSON.stringify(seen)).not.toContain("Chebet");
    // A guest's Can't alone does not remove: A still leads and wins.
    const locked = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(locked.result.winningPitchId).toBe(A);
  });

  it("Remove takes the place out; Keep puts the line on the decided card", async () => {
    // Remove
    const r = await openPlan({ friends: 1 });
    const RA = r.pitch(r.places[0]!);
    const g1 = await joinGuest(r.plan.linkCode!, "Chebet");
    await vote(r.org, r.plan.id, RA, "in");
    await vote(r.friends[0]!, r.plan.id, r.pitch(r.places[1]!), "in");
    await guestCant(g1, r.plan.linkCode!, RA);
    const removed = await decide(r.org, r.plan.id, RA, "remove");
    expect(removed.places[0]).toMatchObject({ pitchId: RA, removed: true, override: "remove" });
    expect((await r.org.client.call("lockPlan", { params: { planId: r.plan.id } })).result.winningPitchId).not.toBe(RA);

    // Keep, on a place a member and a guest both tapped Can't on: the decided card owns up to it.
    const k = await openPlan({ friends: 2 });
    const [b, c] = k.friends;
    const KA = k.pitch(k.places[0]!);
    const g2 = await joinGuest(k.plan.linkCode!, "Chebet");
    await vote(k.org, k.plan.id, KA, "in");
    await vote(c!, k.plan.id, KA, "in");
    await cant(b!, k.plan.id, KA);
    await guestCant(g2, k.plan.linkCode!, KA);
    const kept = await decide(k.org, k.plan.id, KA, "keep");
    expect(kept.places[0]).toMatchObject({ pitchId: KA, removed: false, override: "keep" });
    const done = await k.org.client.call("lockPlan", { params: { planId: k.plan.id } });
    expect(done.result.winningPitchId).toBe(KA);
    const line = (await k.org.client.call("getResult", { params: { planId: k.plan.id } })).result.why!.line;
    // A member and a guest both tapped: the count is members plus guests.
    expect(line).toMatch(/ kept this place although 2 people said they can't\./);
    // The organiser's own id is on the row (G2's trigger checks `tonightly.actor`).
    const [row] = await env.admin.sql<{ by: string }[]>`
      select overridden_by as by from public.plan_cants where plan_id = ${k.plan.id} and pitch_id = ${KA} and override = 'keep' limit 1`;
    expect(row!.by).toBe(k.org.userId);
  });

  it("Keep on a guest's Can't alone puts the line on the decided card; with no Keep there is no line", async () => {
    const k = await openPlan({ friends: 1 });
    const KA = k.pitch(k.places[0]!);
    const g = await joinGuest(k.plan.linkCode!, "Chebet");
    await vote(k.org, k.plan.id, KA, "in");
    await guestCant(g, k.plan.linkCode!, KA);
    await decide(k.org, k.plan.id, KA, "keep");
    expect((await k.org.client.call("lockPlan", { params: { planId: k.plan.id } })).result.winningPitchId).toBe(KA);
    const why = (await k.org.client.call("getResult", { params: { planId: k.plan.id } })).result.why!;
    expect(why.line).toMatch(/ kept this place although 1 person said they can't\./);

    const n = await openPlan({ friends: 1 });
    const NA = n.pitch(n.places[0]!);
    const g2 = await joinGuest(n.plan.linkCode!, "Chebet");
    await vote(n.org, n.plan.id, NA, "in");
    await guestCant(g2, n.plan.linkCode!, NA);
    await n.org.client.call("lockPlan", { params: { planId: n.plan.id } });
    const plain = (await n.org.client.call("getResult", { params: { planId: n.plan.id } })).result.why!;
    expect(plain.line).not.toMatch(/kept this place/);
  });

  it("is refused in Simple mode, after \"out\", and on a second tap", async () => {
    const s = await openPlan({ friends: 0, places: 3, mode: "simple" });
    const sg = await joinGuest(s.plan.linkCode!, "Chebet");
    await expectApiError(guestCant(sg, s.plan.linkCode!, s.pitch(s.places[0]!)), 409, "conflict");

    const { plan, places, pitch } = await openPlan({ friends: 0 });
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await guestCant(g, plan.linkCode!, pitch(places[0]!));
    await expectApiError(guestCant(g, plan.linkCode!, pitch(places[1]!)), 409, "conflict");

    const o = await openPlan({ friends: 0 });
    const og = await joinGuest(o.plan.linkCode!, "Chebet");
    await og.who.client.call("answerGuestPlan", { params: { linkCode: o.plan.linkCode! }, body: { state: "out" } });
    await expectApiError(guestCant(og, o.plan.linkCode!, o.pitch(o.places[0]!)), 409, "conflict");
    // A visitor with no token cannot tap it at all.
    await expectApiError(
      caller(env).client.call("cantGuestPlan", { params: { linkCode: o.plan.linkCode! }, body: { pitchId: o.pitch(o.places[0]!) } }),
      401,
      "guest_token_invalid",
    );
  });
});

const listed = async (who: Who, planId: string) =>
  (await who.client.call("listPitches", { params: { planId } })).pitches.map((p) => p.id);
const totalIds = async (who: Who, planId: string) =>
  (await who.client.call("planTotals", { params: { planId } })).totals.pitches.map((p) => p.pitchId);

describe("a removed place is gone for everyone else", () => {
  it("a member's Can't takes the place off the list, the totals and the guest card; votes on it are refused", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 2 });
    const [b, c] = friends;
    const [A, B] = [pitch(places[0]!), pitch(places[1]!)];
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await vote(c!, plan.id, A, "in");
    expect(await cant(b!, plan.id, A)).toMatchObject({ removed: true });

    expect(await listed(c!, plan.id)).not.toContain(A);
    expect(await listed(org, plan.id)).toContain(B);
    expect(await totalIds(c!, plan.id)).not.toContain(A);
    const card = await g.who.client.call("getGuestPlan", { params: { linkCode: plan.linkCode! } });
    expect(card.options.map((o) => o.pitchId)).not.toContain(A);
    expect(card.options.map((o) => o.pitchId)).toContain(B);

    // Refused, and nothing is written.
    const before = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where pitch_id = ${A}`;
    await expectApiError(vote(org, plan.id, A, "in"), 404);
    await expectApiError(
      g.who.client.call("voteGuestPlan", { params: { linkCode: plan.linkCode! }, body: { pitchId: A, value: "in" } }),
      400,
    );
    const after = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.votes where pitch_id = ${A}`;
    expect(after[0]!.n).toBe(before[0]!.n);
    // A kept place is still votable.
    await vote(org, plan.id, B, "in");

    // The organiser's own Can't view still lists the removed place.
    expect((await view(org, plan.id)).places).toEqual([expect.objectContaining({ pitchId: A, removed: true })]);
  });

  it("a kept place, a guest-only flag and the floor of 2 stay listed and votable", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 2, places: 3 });
    const [b, c] = friends;
    const [A, B, C] = places.map(pitch) as [string, string, string];
    const g = await joinGuest(plan.linkCode!, "Chebet");
    // Guest-only flag on C: stays.
    await guestCant(g, plan.linkCode!, C);
    // Member Can't on A, then the organiser keeps it: stays.
    await cant(b!, plan.id, A);
    await decide(org, plan.id, A, "keep");
    expect(await listed(c!, plan.id)).toEqual(expect.arrayContaining([A, C]));
    await vote(c!, plan.id, A, "in");
    await vote(c!, plan.id, C, "in");
    // Floor: c's Can't takes B off (3 listed, 2 left); the organiser's Can't on C is held at 2.
    expect(await cant(c!, plan.id, B)).toMatchObject({ removed: true });
    expect(await cant(org, plan.id, C)).toMatchObject({ removed: false });
    const left = await listed(org, plan.id);
    expect([...left].sort()).toEqual([A, C].sort());
    await vote(org, plan.id, C, "in");
    expect((await view(org, plan.id)).notes).toHaveLength(1);
  });

  it("the organiser's Remove hides the place too; a decided winner never disappears", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 1, places: 3 });
    const [A, B] = [pitch(places[0]!), pitch(places[1]!)];
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await guestCant(g, plan.linkCode!, A);
    expect(await listed(friends[0]!, plan.id)).toContain(A);
    await decide(org, plan.id, A, "remove");
    expect(await listed(friends[0]!, plan.id)).not.toContain(A);
    await expectApiError(vote(friends[0]!, plan.id, A, "in"), 404);
    expect((await view(org, plan.id)).places[0]).toMatchObject({ pitchId: A, removed: true, override: "remove" });

    await vote(org, plan.id, B, "in");
    const done = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect(await listed(friends[0]!, plan.id)).toContain(done.result.winningPitchId);
  });
});

describe("the floor of 2", () => {
  it("holds: a Can't past it stays on the list and becomes a note to the organiser", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 2, places: 3 });
    const [b, c] = friends;
    const [A, B, C] = places.map(pitch) as [string, string, string];
    expect(await cant(b!, plan.id, A)).toMatchObject({ removed: true });
    // Only B and C are left: the next Can't cannot take the list to 1.
    const held = await cant(c!, plan.id, B);
    expect(held).toMatchObject({ pitchId: B, removed: false });
    expect(held.line).toMatch(/stays/);

    const seen = await view(org, plan.id);
    expect(seen.notes).toHaveLength(1);
    expect(seen.notes[0]).toMatch(/list is already at 2 places, so it stays/);
    expect(seen.places.find((p) => p.pitchId === B)).toMatchObject({ removed: false, canRemove: false });
    // The organiser cannot remove it either: the list stays at 2.
    const after = await decide(org, plan.id, B, "remove");
    expect(after.places.find((p) => p.pitchId === B)).toMatchObject({ removed: false });
    // Both B and C are still there to win.
    await vote(org, plan.id, B, "in");
    await vote(b!, plan.id, C, "in");
    await vote(c!, plan.id, C, "in");
    const done = await org.client.call("lockPlan", { params: { planId: plan.id } });
    expect([B, C]).toContain(done.result.winningPitchId);
  });
});

describe("a profile limit", () => {
  it("cannot be kept, whoever tapped Can't; the organiser may still remove it", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 2, places: 4 });
    const [b, c] = friends;
    const A = pitch(places[0]!);
    // A costs more than c's private budget cap: it breaks c's limit, and nobody is told whose.
    await env.admin.sql`update public.places set price_per_head_minor = 500000 where id = ${places[0]!}`;
    await c!.client.call("putNeeds", { params: { planId: plan.id }, body: { budgetCapMinor: 200000 } });
    await cant(b!, plan.id, A);

    const seen = await view(org, plan.id);
    expect(seen.places[0]).toMatchObject({ pitchId: A, breaksLimit: true, canKeep: false });
    await expectApiError(decide(org, plan.id, A, "keep"), 409, "conflict");
    const gone = await decide(org, plan.id, A, "remove");
    expect(gone.places[0]).toMatchObject({ pitchId: A, breaksLimit: true, override: "remove" });
    expect(JSON.stringify(gone)).not.toContain(c!.userId);
  });
});

describe("who may keep or remove", () => {
  it("the organiser alone; a place nobody tapped Can't on is refused; a decided plan is closed", async () => {
    const { org, friends, plan, places, pitch } = await openPlan({ friends: 2 });
    const [b, c] = friends;
    const A = pitch(places[0]!);
    const B = pitch(places[1]!);
    await env.admin.sql`update public.plans set co_organiser_id = ${c!.userId} where id = ${plan.id}`;
    await cant(b!, plan.id, A);

    await expectApiError(decide(b!, plan.id, A, "keep"), 403);
    await expectApiError(decide(c!, plan.id, A, "keep"), 403);
    await expectApiError(decide(await signIn(env), plan.id, A, "keep"), 404);
    await expectApiError(decide(org, plan.id, B, "keep"), 409, "conflict");
    // The co-organiser may read the counts, never change them.
    expect((await view(c!, plan.id)).places).toHaveLength(1);

    await vote(b!, plan.id, B, "in");
    await org.client.call("lockPlan", { params: { planId: plan.id } });
    await expectApiError(decide(org, plan.id, A, "keep"), 409, "plan_closed");
  });
});

describe("shape D and Simple mode", () => {
  it("refuse Can't", async () => {
    // Simple mode: friends use \"None of these work for me\" instead (tested below).
    const s = await openPlan({ friends: 1, places: 3, mode: "simple" });
    await expectApiError(cant(s.friends[0]!, s.plan.id, s.pitch(s.places[0]!)), 409, "conflict");
    await expectApiError(cant(s.org, s.plan.id, s.pitch(s.places[0]!)), 409, "conflict");
    // Nothing was stored.
    const [stored] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_cants where plan_id = ${s.plan.id}`;
    expect(stored!.n).toBe(0);

    // Shape D: an RSVP plan on one place, locked from the start. No votes, no Can't.
    const places = await seedPlaces(env, 1);
    const org = await signIn(env);
    const { plan } = await org.client.call("createPlan", {
      body: { ...tomorrowEvening(), occasion: "birthday", preset: "picked", options: [places[0]!] },
    });
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    await env.admin.sql`update public.plan_members set state = 'in' where plan_id = ${plan.id}`;
    const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
    await expectApiError(cant(f, plan.id, pitches[0]!.id), 409);
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await expectApiError(guestCant(g, plan.linkCode!, pitches[0]!.id), 409, "conflict");
  });
});

// "None of these work for me": Simple mode's way out, a private note to the organiser ------------------------------
const note = (who: Who, planId: string, body: string) => who.client.call("putOrganiserNote", { params: { planId }, body: { body } });
const notes = (who: Who, planId: string) => who.client.call("getOrganiserNotes", { params: { planId } });
const guestNote = (g: Awaited<ReturnType<typeof joinGuest>>, linkCode: string, body: string) =>
  g.who.client.call("noteGuestPlan", { params: { linkCode }, body: { body } });

describe("the note \"None of these work for me\"", () => {
  it("a member's and a guest's note reach the organiser, and nobody else reads them", async () => {
    const { org, friends, plan } = await openPlan({ friends: 3, places: 3, mode: "simple" });
    const [b, c, d] = friends;
    // d is the co-organiser: a host, but not the organiser.
    await env.admin.sql`update public.plans set co_organiser_id = ${d!.userId} where id = ${plan.id}`;
    const g = await joinGuest(plan.linkCode!, "Chebet");

    expect(await note(b!, plan.id, "All three are too far for me")).toEqual({ line: expect.any(String) });
    expect(await guestNote(g, plan.linkCode!, "None of these suit the kids")).toEqual({ line: expect.any(String) });

    const seen = await notes(org, plan.id);
    expect(seen.notes.map((n) => [n.from.kind, n.body])).toEqual([
      ["member", "All three are too far for me"],
      ["guest", "None of these suit the kids"],
    ]);
    expect(seen.notes[1]!.from.firstName).toBe("Chebet");
    expect(JSON.stringify(seen)).not.toContain(b!.userId);

    // Another member, the co-organiser, a guest and an outsider read nothing, through the API.
    await expectApiError(notes(c!, plan.id), 403);
    await expectApiError(notes(b!, plan.id), 403);
    await expectApiError(notes(d!, plan.id), 403);
    await expectApiError(notes(await signIn(env), plan.id), 404);
    await expectApiError(
      caller(env, { headers: { "x-guest-token": g.token } }).client.call("getOrganiserNotes", { params: { planId: plan.id } }),
      401,
    );

    // The note is in one table and nowhere else: not a plan message or change, not a result, not a notification.
    for (const phrase of ["too far for me", "suit the kids"]) {
      const [leak] = await env.admin.sql<{ n: number }[]>`
        select (select count(*) from public.plan_messages x where x.plan_id = ${plan.id} and x::text ilike ${"%" + phrase + "%"})::int
             + (select count(*) from public.plan_changes x where x.plan_id = ${plan.id} and x::text ilike ${"%" + phrase + "%"})::int
             + (select count(*) from public.plan_results x where x.plan_id = ${plan.id} and x::text ilike ${"%" + phrase + "%"})::int
             + (select count(*) from public.notifications x where x::text ilike ${"%" + phrase + "%"})::int as n`;
      expect(leak!.n).toBe(0);
    }
    const [stored] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_organiser_notes where plan_id = ${plan.id}`;
    expect(stored!.n).toBe(2);
  });

  it("is refused outside Simple mode, from an outsider, on a decided plan, over 200 characters, and a second time", async () => {
    // Outside Simple mode (the open vote): Can't is the way out there.
    const o = await openPlan({ friends: 1, places: 3, mode: "open" });
    await expectApiError(note(o.friends[0]!, o.plan.id, "none work"), 409, "conflict");
    const og = await joinGuest(o.plan.linkCode!, "Chebet");
    await expectApiError(guestNote(og, o.plan.linkCode!, "none work"), 409, "conflict");

    const { org, friends, plan, places, pitch } = await openPlan({ friends: 3, places: 3, mode: "simple" });
    const [b, c, e] = friends;
    // An outsider, and a visitor with no guest token.
    await expectApiError(note(await signIn(env), plan.id, "none work"), 404);
    await expectApiError(
      caller(env).client.call("noteGuestPlan", { params: { linkCode: plan.linkCode! }, body: { body: "none work" } }),
      401,
      "guest_token_invalid",
    );
    // The organiser has nobody to send a note to.
    await expectApiError(note(org, plan.id, "none work"), 409, "conflict");
    // Too long, empty, and a stray key (the body is a strict object).
    await expectApiError(note(b!, plan.id, "x".repeat(201)), 400);
    await expectApiError(note(b!, plan.id, "   "), 400);
    await expectApiError(
      b!.client.call("putOrganiserNote", { params: { planId: plan.id }, body: { body: "none work", extra: 1 } as never }),
      400,
    );
    // Exactly 200 characters is fine, once. A second note from the same person is refused, member and guest.
    await note(b!, plan.id, "x".repeat(200));
    await expectApiError(note(b!, plan.id, "another try"), 409, "conflict");
    const g = await joinGuest(plan.linkCode!, "Chebet");
    await guestNote(g, plan.linkCode!, "none work");
    await expectApiError(guestNote(g, plan.linkCode!, "another try"), 409, "conflict");
    const [rows] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_organiser_notes where plan_id = ${plan.id}`;
    expect(rows!.n).toBe(2);

    // A friend who has not said "I'm in" can still send it: that is who this link is for.
    await env.admin.sql`update public.plan_members set state = 'invited' where plan_id = ${plan.id} and user_id = ${c!.userId}`;
    await note(c!, plan.id, "none work for me");

    // A decided plan takes no notes (member and guest).
    await org.client.call("updatePlan", { params: { planId: plan.id }, body: { lock: { pitchId: pitch(places[0]!), how: "pick" } } });
    const late = await joinGuest(plan.linkCode!, "Late");
    await expectApiError(guestNote(late, plan.linkCode!, "too late"), 409, "plan_closed");
    await expectApiError(note(e!, plan.id, "too late"), 409, "plan_closed");
    const [after] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_organiser_notes where plan_id = ${plan.id}`;
    expect(after!.n).toBe(3);
  });

  it("a note sent in Simple mode is not a Can't, and a Can't is not a note", async () => {
    const { friends, plan, places, pitch } = await openPlan({ friends: 1, places: 3, mode: "simple" });
    await note(friends[0]!, plan.id, "none of these");
    const [c] = await env.admin.sql<{ n: number }[]>`select count(*)::int as n from public.plan_cants where plan_id = ${plan.id}`;
    expect(c!.n).toBe(0);
    await expectApiError(cant(friends[0]!, plan.id, pitch(places[0]!)), 409, "conflict");
  });
});
