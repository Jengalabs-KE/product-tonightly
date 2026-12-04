/**
 * Who hears what in the group loop (plan/12 1.7, part plg3n2b): the lock prompt on a vote (T3, K5),
 * "It's on" and the line to post at the lock, the first friend's reply, one grouped notice for new
 * places, and the one reminder in the nudge timer.
 *
 * Two kinds of test sit here. The first describe reads the rules on made-up plans and needs no
 * database: it runs the engine's own `lockStep` and the pure rules of `notices.ts`. The second
 * describe drives the API and needs the test database; when none answers it is skipped and named
 * "not run, needs the database", never counted as passed. Every name and place here is made up.
 */
import { connect } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { v2 } from "@tonightly/huddle-engine";
import { nudgePlan } from "../../src/modules/plans/lock";
import { raiseLockPrompt } from "../../src/modules/plans/notices";
import { queueLockCheck } from "../../src/modules/plans/routes";
import {
  firstFriendVoteAt,
  hasFriendReply,
  newPlaceRecipients,
  newPlaces,
  NEW_PLACES_WINDOW_MS,
  owedByMembers,
  postLineText,
  votePrompt,
  whenWords,
} from "../../src/modules/plans/notices";
import { caller, seedPlaces, signIn, TEST_DB_URL, testEnv, tomorrowEvening, type TestEnv } from "../helpers";

// ---------------------------------------------------------------------------
// The rules, with no database
// ---------------------------------------------------------------------------

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Friday 4 Dec 2026, 11:00 in Nairobi. The table is Monday 7 Dec at 20:00, so K1 is Monday 12:00. */
const NOW = Date.UTC(2026, 11, 4, 8, 0);
const TABLE = Date.UTC(2026, 11, 7, 17, 0);
const [ORG, BRIAN, SAM, AKINYI] = ["org", "brian", "sam", "akinyi"];
const [A, B, C] = ["pitch-a", "pitch-b", "pitch-c"];

function person(id: string, over: Partial<v2.Person> = {}): v2.Person {
  return { id, kind: "member", name: id, in: true, reachable: true, joinedAt: NOW - 3 * HOUR, ...over };
}

/** A Plan on its three options, made and shared `sharedAgo` before `now`. */
function input(over: {
  mode?: v2.Plan["mode"];
  shape?: v2.Plan["shape"];
  headCount?: number;
  sharedAgo?: number;
  now?: number;
  people?: v2.Person[];
  votes?: v2.Vote[];
  options?: v2.Option[];
  slotAnswers?: { personId: string; slotId: string }[];
}): v2.PlanInput {
  const now = over.now ?? NOW;
  const sharedAt = now - (over.sharedAgo ?? 30 * MIN);
  const plan: v2.Plan = {
    id: "plan-1",
    mode: over.mode ?? "simple",
    shape: over.shape ?? "pick_place",
    state: "open",
    organiserId: ORG,
    createdAt: sharedAt,
    sharedAt,
    tableTime: TABLE,
    utcOffsetMin: 180,
  };
  if (over.headCount !== undefined) plan.headCountOverride = over.headCount;
  return {
    plan,
    people: over.people ?? [ORG, BRIAN, SAM, AKINYI].map((id) => person(id)),
    options: over.options ?? [A, B, C].map((id, i) => ({ placeId: id, name: id.toUpperCase(), fit: 0.5 - i / 10, addedBy: "concierge" as const, addedAt: sharedAt })),
    votes: over.votes ?? [],
    slotAnswers: over.slotAnswers ?? [],
    now,
  };
}

const pick = (personId: string, placeId: string, at = NOW - 10 * MIN): v2.Vote => ({ personId, placeId, value: "in", kind: "pick", at });
const prompt = (i: v2.PlanInput) => votePrompt(v2.lockStep(i));

describe("T3: a vote that meets K5 raises the lock prompt", () => {
  it("3 of 4 on one place (more than half the head count): early_agree", () => {
    expect(prompt(input({ votes: [pick(ORG, A), pick(BRIAN, A), pick(SAM, A)] }))).toBe("early_agree");
  });

  it("2 of 4 on one place inside 2 hours: nothing yet", () => {
    expect(prompt(input({ votes: [pick(ORG, A), pick(BRIAN, A)] }))).toBeNull();
  });

  it("2 of 4 on one place, 2 hours after sharing: early_agree", () => {
    expect(prompt(input({ sharedAgo: 2 * HOUR, votes: [pick(ORG, A), pick(BRIAN, A)] }))).toBe("early_agree");
  });

  it("one person on the leader is not enough, even after 2 hours", () => {
    expect(prompt(input({ sharedAgo: 5 * HOUR, votes: [pick(ORG, A)] }))).toBeNull();
  });

  it("a Pass on the leader stops K5 (open vote)", () => {
    const votes: v2.Vote[] = [
      { personId: ORG, placeId: A, value: "in", kind: "vote", at: NOW - 5 * MIN },
      { personId: BRIAN, placeId: A, value: "in", kind: "vote", at: NOW - 5 * MIN },
      { personId: SAM, placeId: A, value: "in", kind: "vote", at: NOW - 5 * MIN },
      { personId: AKINYI, placeId: A, value: "pass", kind: "vote", at: NOW - 5 * MIN },
    ];
    expect(prompt(input({ mode: "open", votes }))).toBeNull();
  });

  it("a vote never gives a lock: past K2 the engine says lock, and the vote path raises no prompt", () => {
    // Monday 12:15 Nairobi is 09:15 UTC: K1 (09:00) and K2 (09:15) have both passed.
    const late = input({ now: Date.UTC(2026, 11, 7, 9, 15), sharedAgo: 3 * 24 * HOUR, votes: [pick(ORG, A), pick(BRIAN, B)].map((v) => ({ ...v, at: NOW })) });
    expect(v2.lockStep(late).action).toBe("lock");
    expect(votePrompt(v2.lockStep(late))).toBeNull();
  });

  it("between K1 and K2 the prompt is the cutoff's own, which the timer raises and a vote does not", () => {
    const afterK1 = input({ now: Date.UTC(2026, 11, 7, 9, 5), sharedAgo: 3 * 24 * HOUR, votes: [pick(ORG, A)].map((v) => ({ ...v, at: NOW })) });
    expect(v2.lockStep(afterK1)).toMatchObject({ action: "prompt", prompt: "cutoff" });
    expect(votePrompt(v2.lockStep(afterK1))).toBeNull();
  });
});

describe("Simple mode: the prompt waits until the number in equals the head count", () => {
  const split = [pick(ORG, A), pick(BRIAN, B), pick(SAM, C), pick(AKINYI, B)];

  it("everyone in has picked and K5 is not met: everyone_voted", () => {
    // B has 2 picks of 4: not more than half, inside 2 hours.
    expect(prompt(input({ votes: split }))).toBe("everyone_voted");
  });

  it("after the first friend's tap there is no prompt", () => {
    expect(prompt(input({ votes: [pick(ORG, A), pick(BRIAN, B)] }))).toBeNull();
  });

  it("the organiser set the head count to 5 and 4 are in: everyone has picked, and still no prompt", () => {
    expect(prompt(input({ headCount: 5, votes: split }))).toBeNull();
  });

  it("the head count matches again: the prompt shows", () => {
    expect(prompt(input({ headCount: 4, votes: split }))).toBe("everyone_voted");
  });
});

describe("the first friend's reply", () => {
  it("the organiser's own pick is not a reply", () => {
    expect(hasFriendReply(input({ votes: [pick(ORG, A)] }))).toBe(false);
    expect(firstFriendVoteAt(input({ votes: [pick(ORG, A)] }))).toBeUndefined();
  });

  it("a friend's pick is, and so is a guest's slot answer", () => {
    expect(hasFriendReply(input({ votes: [pick(ORG, A), pick(BRIAN, B)] }))).toBe(true);
    expect(hasFriendReply(input({ slotAnswers: [{ personId: "guest-1", slotId: "s1" }] }))).toBe(true);
  });

  it("the first reply is the earliest vote by anyone but the organiser", () => {
    const i = input({ votes: [pick(ORG, A, 1), pick(SAM, A, 700), pick(BRIAN, B, 500)] });
    expect(firstFriendVoteAt(i)).toBe(500);
  });
});

describe("new places while voting", () => {
  const added = (id: string, at: number, by: string = ORG) => ({ placeId: id, name: id, fit: 0.1, addedBy: by, addedAt: at });
  const base = [A, B, C].map((id, i) => ({ placeId: id, name: id, fit: 0.5 - i / 10, addedBy: "concierge" as const, addedAt: NOW - 30 * MIN }));

  it("nothing is new before anyone has voted: the organiser was still setting the list up", () => {
    expect(newPlaces(input({ options: [...base, added("d", NOW - MIN)] }), new Set())).toEqual([]);
  });

  it("three places added after a friend voted are new, and a notice already sent does not repeat", () => {
    const options = [...base, added("d", NOW - 4 * MIN), added("e", NOW - 3 * MIN), added("f", NOW - 2 * MIN)];
    const i = input({ options, votes: [pick(BRIAN, A, NOW - 10 * MIN)] });
    expect(newPlaces(i, new Set()).map((o) => o.placeId)).toEqual(["d", "e", "f"]);
    expect(newPlaces(i, new Set(["d", "e", "f"]))).toEqual([]);
    expect(newPlaces(i, new Set(["d"])).map((o) => o.placeId)).toEqual(["e", "f"]);
  });

  it("the voters hear it, except a person who added all of them; a guest and a non-voter do not", () => {
    const options = [...base, added("d", NOW - 4 * MIN, SAM), added("e", NOW - 3 * MIN, SAM)];
    const people = [person(ORG), person(BRIAN), person(SAM), person(AKINYI), person("guest-1", { kind: "light_guest" })];
    const votes = [pick(ORG, A), pick(BRIAN, B, NOW - 10 * MIN), pick(SAM, B), pick("guest-1", C)];
    const i = input({ options, people, votes });
    const fresh = newPlaces(i, new Set());
    expect(newPlaceRecipients(i, fresh).sort()).toEqual([BRIAN, ORG].sort());
  });

  it("the window that groups notices is 30 minutes", () => {
    expect(NEW_PLACES_WINDOW_MS).toBe(30 * MIN);
  });
});

describe("one reminder with everything", () => {
  const members = [ORG, BRIAN, SAM, AKINYI].map((userId) => ({ userId, state: "in" }));

  it("each friend who owes an answer is listed once, the organiser never", () => {
    const owed = owedByMembers(input({ votes: [pick(ORG, A), pick(BRIAN, A)] }), members);
    expect([...owed.keys()].sort()).toEqual([AKINYI, SAM].sort());
    expect(owed.get(SAM)).toEqual(["vote"]);
  });

  it("a friend who is out, and a friend who answered, are left alone; an invited one is not", () => {
    const m = [{ userId: BRIAN, state: "out" }, { userId: SAM, state: "invited" }, { userId: AKINYI, state: "in" }];
    const owed = owedByMembers(input({ votes: [pick(AKINYI, B)] }), m);
    expect([...owed.keys()]).toEqual([SAM]);
  });

  it("shape C: one entry carries both the vote and the time answer", () => {
    const owed = owedByMembers(input({ mode: "open", shape: "pick_both" }), members);
    expect(owed.get(BRIAN)).toEqual(["vote", "answer_time"]);
  });

  it("shape B owes the time only; shape D (decided at share) owes nothing", () => {
    expect(owedByMembers(input({ mode: "open", shape: "pick_time" }), members).get(BRIAN)).toEqual(["answer_time"]);
    expect(owedByMembers(input({ shape: "rsvp" }), members).size).toBe(0);
  });
});

describe("the line to post", () => {
  it("is short and plain, and names no friend", () => {
    expect(postLineText("lock", "Kito Grill", "Mon 7 Dec, 8:00pm")).toBe("It's on: Kito Grill, Mon 7 Dec, 8:00pm.");
    expect(postLineText("change", "Baobab Terrace", "Mon 7 Dec, 8:00pm")).toBe("Change of plan: now Baobab Terrace, Mon 7 Dec, 8:00pm.");
    expect(postLineText("reminder", "Kito Grill", null)).toBe("Reminder: Kito Grill. See you there.");
    expect(postLineText("lock", null, null)).toBe("It's on: our pick.");
  });

  it("gives the time in the Plan's own zone", () => {
    expect(whenWords(TABLE, "Africa/Nairobi")).toBe("Mon 7 Dec, 8:00pm");
  });
});

// ---------------------------------------------------------------------------
// The API, with the test database
// ---------------------------------------------------------------------------

/** Is a Postgres answering where the API tests expect one? */
function databaseUp(): Promise<boolean> {
  const url = new URL(TEST_DB_URL);
  return new Promise((resolve) => {
    const socket = connect({ host: url.hostname, port: Number(url.port) || 5432 });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(800, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}
const HAS_DB = await databaseUp();

let env: TestEnv;
beforeAll(async () => {
  if (HAS_DB) env = await testEnv();
});
afterAll(async () => env?.close());

type Who = Awaited<ReturnType<typeof signIn>>;

async function loopPlan(opts: { friends?: number; places?: number; mode?: "simple" | "open"; options?: number } = {}) {
  const places = await seedPlaces(env, opts.places ?? 3);
  const org = await signIn(env);
  const { plan } = await org.client.call("createPlan", {
    body: { occasion: "dinner", ...tomorrowEvening(), preset: "simple", ...(opts.mode ? { mode: opts.mode } : {}), options: places.slice(0, opts.options ?? places.length) },
  });
  const friends: Who[] = [];
  for (let i = 0; i < (opts.friends ?? 3); i++) {
    const f = await signIn(env);
    await f.client.call("joinPlan", { body: { linkCode: plan.linkCode! } });
    friends.push(f);
  }
  const { pitches } = await org.client.call("listPitches", { params: { planId: plan.id } });
  const pitch = (placeId: string) => pitches.find((p) => p.placeId === placeId)!.id;
  return { org, friends, plan, places, pitches, pitch };
}

const say = (who: Who, planId: string, pitchId: string) => who.client.call("castVote", { params: { planId, pitchId }, body: { value: "in" } });
/** What happens after a vote or a new place: the route queued `plan.check_lock`, and the worker runs it. */
const afterVote = async (_planId?: string) => {
  await env.worker.tick();
};
/** The gathering delay of new places ends (the delayed check under the new-places key is due), and the worker runs it. */
const gathered = async (planId: string) => {
  await env.admin.sql`update public.jobs set run_at = now() where dedupe_key = ${`plan.check_lock:new_places:${planId}`} and state = 'queued'`;
  await env.worker.tick();
};
/** For a change the routes do not queue a check for (the head count is set by hand here): queue it, then run it. */
const recheck = async (planId: string) => {
  await env.deps.db.service(null, (tx) => queueLockCheck(tx, planId));
  await env.worker.tick();
};
const notes = (planId: string, type: string) =>
  env.admin.sql<{ userId: string; payload: Record<string, unknown> }[]>`
    select user_id, payload from public.notifications where type = ${type} and payload ->> 'planId' = ${planId} order by created_at, id`;
const status = async (planId: string) => (await env.admin.sql<{ status: string }[]>`select status from public.plans where id = ${planId}`)[0]!.status;

const dbDescribe = HAS_DB ? describe : describe.skip;
dbDescribe(HAS_DB ? "the API: who hears what" : "the API: who hears what (not run, needs the database)", () => {
  describe("T3: the lock prompt", () => {
    it("a vote that meets K5 raises one lock prompt to the organiser, never a lock, and only once", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3 });
      const [one, two, three] = friends as [Who, Who, Who];
      await say(org, plan.id, pitch(places[0]!));
      await say(one, plan.id, pitch(places[0]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "2 of 4 is not more than half").toHaveLength(0);
      await say(two, plan.id, pitch(places[0]!));
      await afterVote(plan.id);
      const asked = await notes(plan.id, "plan_lock_prompt");
      expect(asked).toHaveLength(1);
      expect(asked[0]).toMatchObject({ userId: org.userId, payload: { prompt: "early_agree", pitchId: pitch(places[0]!) } });
      expect(await status(plan.id)).toBe("voting");
      // A fourth vote, and the job run twice: still one.
      await say(three, plan.id, pitch(places[0]!));
      await afterVote(plan.id);
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt")).toHaveLength(1);
      expect(await status(plan.id)).toBe("voting");
    });

    it("in Simple mode the prompt waits until the number in equals the head count", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
      const [f1, f2] = friends as [Who, Who];
      // 3 in, set to 4 by hand: everyone has picked, the picks are split, K5 is not met.
      await env.admin.sql`update public.plans set head_count = 4 where id = ${plan.id}`;
      await say(org, plan.id, pitch(places[0]!));
      await say(f1, plan.id, pitch(places[1]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "after the first friend's tap").toHaveLength(0);
      await say(f2, plan.id, pitch(places[2]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "3 have picked but the head count is 4").toHaveLength(0);
      await env.admin.sql`update public.plans set head_count = 3 where id = ${plan.id}`;
      await recheck(plan.id);
      const asked = await notes(plan.id, "plan_lock_prompt");
      expect(asked).toHaveLength(1);
      expect(asked[0]!.payload.prompt).toBe("everyone_voted");
      expect(await status(plan.id)).toBe("voting");
    });

    it("Simple mode, no head count, friends still invited: no prompt after a friend's tap, same place or another", async () => {
      for (const samePlace of [true, false]) {
        const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1 });
        // Two more friends were invited and have not answered.
        for (let i = 0; i < 2; i++) {
          const late = await signIn(env);
          await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${plan.id}, ${late.userId}, 'member', 'invited', 'app')`;
        }
        await say(org, plan.id, pitch(places[0]!));
        await say(friends[0]!, plan.id, pitch(places[samePlace ? 0 : 1]!));
        await afterVote(plan.id);
        expect(await notes(plan.id, "plan_lock_prompt"), samePlace ? "same place" : "different place").toHaveLength(0);
        expect(await status(plan.id)).toBe("voting");
      }
    });

    it("setting the head count through updatePlan, then a worker run, raises the lock prompt once", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
      const late = await signIn(env);
      await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${plan.id}, ${late.userId}, 'member', 'invited', 'app')`;
      await say(org, plan.id, pitch(places[0]!));
      await say(friends[0]!, plan.id, pitch(places[1]!));
      await say(friends[1]!, plan.id, pitch(places[2]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "one friend is still invited, no head count").toHaveLength(0);
      await org.client.call("updatePlan", { params: { planId: plan.id }, body: { headCount: 3 } });
      await afterVote(plan.id);
      const asked = await notes(plan.id, "plan_lock_prompt");
      expect(asked).toHaveLength(1);
      expect(asked[0]!.payload.prompt).toBe("everyone_voted");
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt")).toHaveLength(1);
    });

    it("Simple mode, no head count, 2 In on the leader, a friend invited: early_agree 2 hours after sharing, not before", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1 });
      const late = await signIn(env);
      await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${plan.id}, ${late.userId}, 'member', 'invited', 'app')`;
      await env.admin.sql`update public.plans set created_at = now() - interval '1 hour' where id = ${plan.id}`;
      await say(org, plan.id, pitch(places[0]!));
      await say(friends[0]!, plan.id, pitch(places[0]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "1 hour after sharing").toHaveLength(0);
      // A check is queued for the 2-hour mark, so no further tap is needed.
      const [job] = await env.admin.sql<{ inMinutes: number }[]>`
        select extract(epoch from run_at - now()) / 60 as in_minutes from public.jobs
         where kind = 'plan.check_lock' and state = 'queued' and dedupe_key = ${`plan.check_lock:two_hours:${plan.id}`}`;
      expect(job, "a check for the 2-hour mark").toBeDefined();
      expect(Number(job!.inMinutes)).toBeGreaterThan(55);
      expect(Number(job!.inMinutes)).toBeLessThanOrEqual(61);
      // The Plan was shared 3 hours ago, and the queued check comes due.
      await env.admin.sql`update public.plans set created_at = now() - interval '3 hours' where id = ${plan.id}`;
      await env.admin.sql`update public.jobs set run_at = now() where dedupe_key = ${`plan.check_lock:two_hours:${plan.id}`} and state = 'queued'`;
      await afterVote(plan.id);
      const asked = await notes(plan.id, "plan_lock_prompt");
      expect(asked.map((n) => n.payload.prompt)).toEqual(["early_agree"]);
      expect(await status(plan.id)).toBe("voting");
    });

    it("a friend on maybe keeps the wait: no everyone_voted while they are still deciding", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
      await say(org, plan.id, pitch(places[0]!));
      await say(friends[0]!, plan.id, pitch(places[1]!));
      await friends[1]!.client.call("setMyState", { params: { planId: plan.id }, body: { state: "maybe" } });
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt")).toHaveLength(0);
    });

    it("a guest answering out, which completes 'everyone voted', raises the prompt (through the guest route)", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1 });
      await say(org, plan.id, pitch(places[0]!));
      await say(friends[0]!, plan.id, pitch(places[1]!));
      const joined = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Amani" } });
      const guest = caller(env, { headers: { "x-guest-token": joined.token } });
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "the guest is in and has not picked").toHaveLength(0);
      await guest.client.call("answerGuestPlan", { params: { linkCode: plan.linkCode! }, body: { state: "out" } });
      await afterVote(plan.id);
      const asked = await notes(plan.id, "plan_lock_prompt");
      expect(asked.map((n) => n.payload.prompt)).toEqual(["everyone_voted"]);
    });

    it("past K5 and then everyone voted: one prompt, and the cutoff's own prompt can still be sent once", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3 });
      const [one, two, three] = friends as [Who, Who, Who];
      for (const who of [org, one, two]) await say(who, plan.id, pitch(places[0]!));
      await afterVote(plan.id);
      expect((await notes(plan.id, "plan_lock_prompt")).map((n) => n.payload.prompt)).toEqual(["early_agree"]);
      await say(three, plan.id, pitch(places[1]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_lock_prompt"), "everyone has voted now: still the one prompt").toHaveLength(1);
      const send = (prompt: "cutoff" | "everyone_voted") => env.deps.db.service(null, (tx) => raiseLockPrompt(tx, plan.id, org.userId, prompt, null));
      expect(await send("everyone_voted")).toBe(false);
      expect(await send("cutoff")).toBe(true);
      expect(await send("cutoff")).toBe(false);
      expect((await notes(plan.id, "plan_lock_prompt")).map((n) => n.payload.prompt)).toEqual(["early_agree", "cutoff"]);
    });
  });

  describe("the lock: 'It's on' and the line to post", () => {
    it("reachable friends get 'It's on'; the organiser gets a line to post for the guests we cannot reach", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
      await say(friends[0]!, plan.id, pitch(places[0]!));
      const guest = await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Amani" } });
      expect(guest.token).toBeTruthy();
      await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
      // An invited friend who never answered is a member, so reachable by push too.
      const late = await signIn(env);
      await env.admin.sql`insert into public.plan_members (plan_id, user_id, role, state, joined_via) values (${plan.id}, ${late.userId}, 'member', 'invited', 'app')`;

      await org.client.call("lockPlan", { params: { planId: plan.id } });
      expect(await status(plan.id)).toBe("locked");
      const told = (await notes(plan.id, "plan_locked")).map((n) => n.userId).sort();
      expect(told).toEqual([...friends.map((f) => f.userId), late.userId].sort());

      const mine = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.postLines!;
      expect(mine.map((l) => l.kind)).toEqual(["lock", "reminder"]);
      expect(mine[0]).toMatchObject({ people: 2, linkPath: `/p/${plan.linkCode}` });
      expect(mine[0]!.line).toMatch(/^It's on: .+, \w{3} \d{1,2} \w{3}, \d{1,2}:\d{2}[ap]m\.$/);
      // Nobody else is given a line: not a friend, not a stranger to the plan.
      expect((await friends[0]!.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.postLines).toEqual([]);
    });

    it("a guest who took WhatsApp updates is reachable, so the line is for one person fewer; a change swaps the line", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1 });
      await say(friends[0]!, plan.id, pitch(places[0]!));
      await caller(env).client.call("joinGuestPlan", { params: { linkCode: plan.linkCode! }, body: { firstName: "Amani" } });
      await org.client.call("addNamedGuest", { params: { planId: plan.id }, body: { firstName: "Baraka" } });
      await org.client.call("lockPlan", { params: { planId: plan.id } });
      await env.admin.sql`update public.plan_guests set reachable = true where plan_id = ${plan.id} and kind = 'light'`;
      let lines = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.postLines!;
      expect(lines[0]).toMatchObject({ kind: "lock", people: 1 });
      await env.admin.sql`insert into public.plan_changes (plan_id, what, summary, created_at) values (${plan.id}, 'place', 'Changed to somewhere else.', clock_timestamp())`;
      lines = (await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.postLines!;
      expect(lines[0]!.kind).toBe("change");
      expect(lines[0]!.line).toMatch(/^Change of plan: now /);
      // Everyone can be reached: no line at all.
      await env.admin.sql`update public.plan_guests set reachable = true where plan_id = ${plan.id}`;
      expect((await org.client.call("getPlan", { params: { planId: plan.id } })).plan.loop!.postLines).toEqual([]);
    });
  });

  describe("the first reply and new places", () => {
    it("the first friend's reply tells the organiser once, with no name", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 2 });
      await say(org, plan.id, pitch(places[0]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_first_reply"), "the organiser's own pick is not a reply").toHaveLength(0);
      await say(friends[0]!, plan.id, pitch(places[1]!));
      await afterVote(plan.id);
      await say(friends[1]!, plan.id, pitch(places[1]!));
      await afterVote(plan.id);
      await afterVote(plan.id);
      const told = await notes(plan.id, "plan_first_reply");
      expect(told).toHaveLength(1);
      expect(told[0]).toMatchObject({ userId: org.userId, payload: { planId: plan.id } });
      expect(JSON.stringify(told[0]!.payload)).not.toContain(friends[0]!.userId);
    });

    it("three new places give one grouped notice to the people who voted, in the app only, and a later one waits", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3, places: 7, options: 2, mode: "open" });
      const [voter, other] = friends as [Who, Who, Who];
      await say(org, plan.id, pitch(places[0]!));
      await say(voter, plan.id, pitch(places[1]!));
      await afterVote(plan.id); // the votes' own check runs before the places are added, as it does in production
      for (const p of places.slice(2, 5)) {
        await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p } });
        await afterVote(plan.id);
      }
      expect(await notes(plan.id, "plan_new_places"), "still gathering").toHaveLength(0);
      await gathered(plan.id);
      const told = await notes(plan.id, "plan_new_places");
      // The organiser added them all; the one friend who voted is told; the others have not voted.
      expect(told.map((n) => n.userId)).toEqual([voter.userId]);
      expect(told[0]!.payload).toMatchObject({ planId: plan.id, count: 3 });
      expect(told.map((n) => n.userId)).not.toContain(other.userId);
      // One more place straight after: it waits for the next notice.
      await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[5]! } });
      await gathered(plan.id);
      expect(await notes(plan.id, "plan_new_places")).toHaveLength(1);
      // Thirty minutes on, it is told, and the first three are not told again.
      await env.admin.sql`update public.notifications set created_at = created_at - interval '31 minutes'
                           where type = 'plan_new_places' and payload ->> 'planId' = ${plan.id}`;
      await recheck(plan.id);
      const later = await notes(plan.id, "plan_new_places");
      expect(later).toHaveLength(2);
      expect(later[1]!.payload.count).toBe(1);
    });

    it("three places added one at a time after everyone voted, the worker run after each: one notice for all three, no later vote", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1, places: 6, options: 2, mode: "open" });
      const [voter] = friends as [Who];
      await say(org, plan.id, pitch(places[0]!));
      await say(voter, plan.id, pitch(places[1]!));
      await afterVote(plan.id);
      expect(await notes(plan.id, "plan_new_places")).toHaveLength(0);
      for (const p of places.slice(2, 5)) {
        await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: p } });
        await afterVote(plan.id); // the worker runs as it does in production, right after each place
      }
      expect(await notes(plan.id, "plan_new_places"), "the first place is not told alone").toHaveLength(0);
      await gathered(plan.id);
      const told = await notes(plan.id, "plan_new_places");
      expect(told.map((n) => n.userId)).toEqual([voter.userId]);
      expect(told[0]!.payload).toMatchObject({ count: 3 });
    });

    it("a place added inside the 30-minute window is told when the window ends, with no vote", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1, places: 6, options: 2, mode: "open" });
      const [voter] = friends as [Who];
      await say(org, plan.id, pitch(places[0]!));
      await say(voter, plan.id, pitch(places[1]!));
      await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[2]! } });
      await gathered(plan.id);
      expect(await notes(plan.id, "plan_new_places")).toHaveLength(1);
      await org.client.call("createPitch", { params: { planId: plan.id }, body: { placeId: places[3]! } });
      await gathered(plan.id);
      expect(await notes(plan.id, "plan_new_places"), "held by the window").toHaveLength(1);
      // A delayed check waits for the window to end, under its own key.
      const [job] = await env.admin.sql<{ inMinutes: number }[]>`
        select extract(epoch from run_at - now()) / 60 as in_minutes from public.jobs
         where kind = 'plan.check_lock' and state = 'queued' and dedupe_key = ${`plan.check_lock:new_places:${plan.id}`}`;
      expect(job, "a delayed check is queued").toBeDefined();
      expect(Number(job!.inMinutes)).toBeGreaterThan(25);
      expect(Number(job!.inMinutes)).toBeLessThanOrEqual(30.1);
      // The window ends: the notice goes out when that job runs, with no vote.
      await env.admin.sql`update public.notifications set created_at = created_at - interval '31 minutes'
                           where type = 'plan_new_places' and payload ->> 'planId' = ${plan.id}`;
      await env.admin.sql`update public.jobs set run_at = now() where dedupe_key = ${`plan.check_lock:new_places:${plan.id}`} and state = 'queued'`;
      await afterVote(plan.id);
      const later = await notes(plan.id, "plan_new_places");
      expect(later).toHaveLength(2);
      expect(later[1]!.payload.count).toBe(1);
    });
  });

  describe("the nudge timer: one reminder with everything", () => {
    it("a group-loop plan is no longer skipped: each friend who owes an answer gets one, and never a second", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 3 });
      await say(friends[0]!, plan.id, pitch(places[0]!));
      const run = () => env.deps.db.service(null, (tx) => nudgePlan(tx, plan.id, null));
      expect(await run()).toEqual({ nudged: 2 });
      const rows = await notes(plan.id, "plan_nudge");
      expect(rows.map((r) => r.userId).sort()).toEqual([friends[1]!.userId, friends[2]!.userId].sort());
      expect(rows[0]!.payload.missing).toEqual(["vote"]);
      expect(rows.map((r) => r.userId)).not.toContain(org.userId);
      expect(await run()).toEqual({ nudged: 0 });
      expect(await notes(plan.id, "plan_nudge")).toHaveLength(2);
    });

    it("a stale timer and a decided plan are skipped", async () => {
      const { org, friends, plan, places, pitch } = await loopPlan({ friends: 1 });
      await say(friends[0]!, plan.id, pitch(places[0]!));
      expect(await env.deps.db.service(null, (tx) => nudgePlan(tx, plan.id, -1))).toEqual({ skipped: "stale" });
      await org.client.call("lockPlan", { params: { planId: plan.id } });
      expect(await env.deps.db.service(null, (tx) => nudgePlan(tx, plan.id, null))).toEqual({ skipped: "closed" });
    });
  });
});
