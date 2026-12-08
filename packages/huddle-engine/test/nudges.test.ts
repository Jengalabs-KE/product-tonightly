// Made-up test data only. No real people, phone numbers or locations.
import { describe, expect, it } from "vitest";
import {
  autoReminderMayGo,
  effectiveDeadline,
  manualNudgeWindow,
  olderFlowReminders,
  reminderAt,
  VOTE_NUDGE,
  voteReminderTimes,
  voterStatusesV1,
  votesOwed,
  voteWindowV1,
  v2,
  type VoterStatus,
} from "../src/index.js";
import { H, M, T0, pitch, plan as planV1, vote as voteV1 } from "./fixtures.js";
import { at, opt, person, pick, plan as planV2, vote as voteV2 } from "./v2/helpers.js";

const open = T0;

describe("T34 reminder times", () => {
  it("half-way between sharing and closing, and 1 hour before closing", () => {
    expect(voteReminderTimes({ openedAt: open, closesAt: open + 6 * H })).toEqual([
      { slot: "half", at: open + 3 * H },
      { slot: "hour_before", at: open + 5 * H },
    ]);
  });

  it("a time already past gives no reminder", () => {
    const w = { openedAt: open, closesAt: open + 6 * H };
    expect(voteReminderTimes(w, open + 4 * H)).toEqual([{ slot: "hour_before", at: open + 5 * H }]);
    expect(voteReminderTimes(w, open + 5 * H)).toEqual([]);
    expect(voteReminderTimes(w, open + 7 * H)).toEqual([]);
  });

  it("two times less than 30 minutes apart give one reminder, the later one", () => {
    // 2h20 vote: half at 1h10, an hour before at 1h20 (10 minutes apart).
    expect(voteReminderTimes({ openedAt: open, closesAt: open + 2 * H + 20 * M })).toEqual([{ slot: "hour_before", at: open + 80 * M }]);
    // 2h vote: both at 1h: one reminder.
    expect(voteReminderTimes({ openedAt: open, closesAt: open + 2 * H })).toHaveLength(1);
    // 1h10 vote: an hour before is 10 minutes in, half-way is 35 minutes in: the later, half-way, stays.
    expect(voteReminderTimes({ openedAt: open, closesAt: open + 70 * M })).toEqual([{ slot: "half", at: open + 35 * M }]);
    // Exactly 30 minutes apart: both stay (3h vote: 1h30 and 2h).
    expect(voteReminderTimes({ openedAt: open, closesAt: open + 3 * H })).toHaveLength(2);
  });

  it("a vote shorter than 1 hour gets the half-way reminder only; a closed or empty window none", () => {
    expect(voteReminderTimes({ openedAt: open, closesAt: open + 40 * M })).toEqual([{ slot: "half", at: open + 20 * M }]);
    expect(voteReminderTimes({ openedAt: open, closesAt: open })).toEqual([]);
    expect(voteReminderTimes({ openedAt: open, closesAt: open - H })).toEqual([]);
    expect(voteReminderTimes({ openedAt: open, closesAt: Number.NaN })).toEqual([]);
  });

  it("a fired timer finds its reminder only while the closing time is the same", () => {
    const w = { openedAt: open, closesAt: open + 6 * H };
    expect(reminderAt(w, open + 3 * H)).toEqual({ slot: "half", at: open + 3 * H });
    expect(reminderAt(w, open + 5 * H)?.slot).toBe("hour_before");
    // The deadline moved: the old timer stands for nothing.
    expect(reminderAt({ ...w, closesAt: open + 8 * H }, open + 5 * H)).toBeUndefined();
  });

  it("no automatic reminder within 30 minutes of the last one", () => {
    expect(autoReminderMayGo(null, open)).toBe(true);
    expect(autoReminderMayGo(open - 29 * M, open)).toBe(false);
    expect(autoReminderMayGo(open - VOTE_NUDGE.quietAfterLastMs, open)).toBe(true);
  });

  it("the hand nudge: once every 2 hours per plan, and it says when the next is allowed", () => {
    expect(manualNudgeWindow(null, open)).toEqual({ allowed: true, nextAllowedAt: null });
    expect(manualNudgeWindow(open - H, open)).toEqual({ allowed: false, nextAllowedAt: open + H });
    expect(manualNudgeWindow(open - 2 * H, open)).toEqual({ allowed: true, nextAllowedAt: null });
  });
});

describe("T34 reminder times on the real closing time", () => {
  it("older flow: the organiser's deadline, the extension and a re-open move the window", () => {
    const p = planV1(["a", "b"], { createdAt: open, deadline: open + 4 * H });
    expect(voteWindowV1(p)).toEqual({ openedAt: open, closesAt: open + 4 * H });
    const ext = { ...p, extended: true };
    expect(voteWindowV1(ext).closesAt).toBe(effectiveDeadline(ext));
    expect(voteWindowV1(ext).closesAt).toBe(open + 4 * H + 30 * M);
    // Re-opened 2 hours in with a new deadline: half-way runs from the re-open.
    const re = { ...p, deadline: open + 6 * H };
    expect(voteReminderTimes(voteWindowV1(re, open + 2 * H))[0]).toEqual({ slot: "half", at: open + 4 * H });
  });

  it("group loop: K1, the organiser's own cutoff and a re-open; shape D has none", () => {
    const p = planV2();
    const w = v2.voteWindow({ plan: p })!;
    expect(w.closesAt).toBe(v2.cutoffOf(p));
    expect(w.openedAt).toBe(p.sharedAt);
    const own = planV2({ cutoffOverride: at(18) });
    expect(v2.voteWindow({ plan: own })!.closesAt).toBe(at(18));
    expect(v2.voteWindow({ plan: own }, at(15))!.openedAt).toBe(at(15));
    expect(voteReminderTimes(v2.voteWindow({ plan: own }, at(15))!)).toEqual([
      { slot: "half", at: at(16, 30) },
      { slot: "hour_before", at: at(17) },
    ]);
    expect(v2.voteWindow({ plan: planV2({ shape: "rsvp" }) })).toBeUndefined();
  });
});

describe("T34 who still owes a vote", () => {
  const s = (id: string, over: Partial<VoterStatus> = {}): VoterStatus => ({
    id, kind: "member", in: true, approved: true, canVote: true, voted: false, reachable: true, ...over,
  });

  it("only people who are in, approved, can vote and have not voted", () => {
    const r = votesOwed([
      s("owes"),
      s("voted", { voted: true }),
      s("out", { in: false }),
      s("waiting", { approved: false }),
      s("named", { kind: "guest", canVote: false }),
      s("guest-wa", { kind: "guest" }),
      s("guest-silent", { kind: "guest", reachable: false }),
    ]);
    expect(r.owed).toEqual(["owes", "guest-wa", "guest-silent"]);
    expect(r.members).toEqual(["owes"]);
    expect(r.guestsOnWhatsApp).toEqual(["guest-wa"]);
    expect(r.unreachable).toEqual(["guest-silent"]);
  });

  it("the person who nudges is never nudged by their own tap", () => {
    expect(votesOwed([s("org"), s("b")], { exclude: ["org"] }).owed).toEqual(["b"]);
  });

  it("older flow: members who are in and have not voted on enough places", () => {
    const p = planV1(["a", "b", "c", "d"], { answers: { a: { kind: "works" }, b: { kind: "works" }, c: { kind: "works" }, d: { kind: "cant", at: T0 } } });
    const pool = [pitch("x", "a"), pitch("y", "a"), pitch("z", "a")];
    const votes = [voteV1("a", "x", "yes"), voteV1("a", "y", "yes"), voteV1("a", "z", "no"), voteV1("b", "x", "yes")];
    const r = votesOwed(voterStatusesV1(p, pool, votes));
    // a voted on all 3; b voted on 1 of the 3 needed; c none; d is out.
    expect(r.owed).toEqual(["b", "c"]);
    expect(r.unreachable).toEqual([]);
  });

  it("older flow: with no places yet nobody owes a vote", () => {
    expect(votesOwed(voterStatusesV1(planV1(["a", "b"]), [], [])).owed).toEqual([]);
  });

  it("group loop, Simple mode: a pick is a vote; members and guests both owe", () => {
    const people = [
      person("org"),
      person("ann"),
      person("ben", { in: false }),
      person("gia", { kind: "light_guest", reachable: true }),
      person("gus", { kind: "light_guest", reachable: false }),
      person("nat", { kind: "named_guest", reachable: false }),
      person("gwen", { kind: "light_guest", reachable: true }),
    ];
    const input: v2.PlanInput = {
      plan: planV2(),
      people,
      options: [opt("a"), opt("b")],
      votes: [pick("org", "a"), pick("gwen", "b")],
      now: at(14),
    };
    const r = votesOwed(v2.voterStatuses(input));
    expect(r.owed).toEqual(["ann", "gia", "gus"]);
    expect(r.members).toEqual(["ann"]);
    expect(r.guestsOnWhatsApp).toEqual(["gia"]);
    expect(r.unreachable).toEqual(["gus"]);
  });

  it("group loop, open vote: any In, Maybe or Pass counts; a vote on a removed place does not", () => {
    const input: v2.PlanInput = {
      plan: planV2({ mode: "open" }),
      people: [person("org"), person("ann"), person("bo"), person("cy")],
      options: [opt("a"), opt("b")],
      votes: [voteV2("org", "a", "pass"), voteV2("ann", "b", "maybe"), voteV2("bo", "gone", "in")],
      now: at(14),
    };
    expect(votesOwed(v2.voterStatuses(input)).owed).toEqual(["bo", "cy"]);
  });

  it("group loop, shapes B and C: saying a time works counts; shape D has no vote", () => {
    const base: v2.PlanInput = {
      plan: planV2({ shape: "pick_time" }),
      people: [person("org"), person("ann")],
      options: [opt("a")],
      votes: [],
      slots: [{ id: "s1", start: at(19) }],
      slotAnswers: [{ personId: "ann", slotId: "s1" }],
      now: at(14),
    };
    expect(votesOwed(v2.voterStatuses(base)).owed).toEqual(["org"]);
    expect(votesOwed(v2.voterStatuses({ ...base, plan: planV2({ shape: "rsvp" }), slotAnswers: [] })).owed).toEqual([]);
  });

  it("group loop: a friend invited from the app who has not replied still owes a vote; one who is out does not", () => {
    // `in` is false for both (the member row is 'invited' or 'out'); only the invited one is passed in.
    const input: v2.PlanInput = {
      plan: planV2(),
      people: [person("org"), person("ivy", { in: false }), person("oz", { in: false })],
      options: [opt("a")],
      votes: [pick("org", "a")],
      now: at(14),
    };
    expect(votesOwed(v2.voterStatuses(input)).owed).toEqual([]);
    const r = votesOwed(v2.voterStatuses(input, new Set(["ivy"])));
    expect(r.owed).toEqual(["ivy"]);
    expect(r.members).toEqual(["ivy"]);
    // The hand nudge by the organiser reaches ivy; one who has since voted is left alone.
    expect(votesOwed(v2.voterStatuses({ ...input, votes: [...input.votes, pick("ivy", "a")] }, new Set(["ivy"]))).owed).toEqual([]);
  });
});

describe("T34 older flow reminders: the time and the pitch as well as the vote", () => {
  it("a plan with no places yet still reminds who owes the time answer or a pitch, one message each", () => {
    const p = planV1(["a", "b", "c", "d"], { answers: { a: { kind: "works" }, b: { kind: "works" }, d: { kind: "cant", at: T0 } } });
    const pool = [pitch("x", "a")];
    // No votes yet and only 1 place: a, b, c owe the vote on it (1 needed). d is out.
    expect(olderFlowReminders(p, pool, [])).toEqual([
      { id: "a", owes: "vote" },
      { id: "b", owes: "vote" },
      { id: "c", owes: "vote" },
    ]);
    // Before anyone pitched: nobody owes a vote; c has not answered the time, the rest owe a pitch.
    expect(olderFlowReminders(p, [], [])).toEqual([
      { id: "a", owes: "pitch" },
      { id: "b", owes: "pitch" },
      { id: "c", owes: "answer_time" },
    ]);
  });

  it("someone who has answered and pitched and voted is left alone; the person who taps can be left out", () => {
    const p = planV1(["a", "b"]);
    const pool = [pitch("x", "a"), pitch("y", "b")];
    const votes = [voteV1("a", "x", "yes"), voteV1("a", "y", "yes"), voteV1("b", "x", "yes"), voteV1("b", "y", "yes")];
    expect(olderFlowReminders(p, pool, votes)).toEqual([]);
    expect(olderFlowReminders(p, [], [], { exclude: ["a"] }).map((r) => r.id)).toEqual(["b"]);
  });
});
