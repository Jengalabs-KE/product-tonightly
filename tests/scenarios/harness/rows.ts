/**
 * The 45 rows of `plan/12` section 4, one entry each, with what the suite
 * checks today and the workstreams the end-to-end test waits for.
 *
 * `row(n, body)` opens the test `SC-<n>`: the body holds the checks that run
 * now (the merged engine, G1, and the plan walk); every row whose end-to-end
 * run needs unmerged work gets a pending test naming those workstreams.
 */
import { describe, it } from "vitest";

export const WORKSTREAMS = {
  G2: "G2 schema (B51)",
  G3: "G3 plan lifecycle API (B52)",
  G4: "G4 hand-off capture and approvals (B53)",
  G5: "G5 guest page v2 (B54)",
  G6: "G6 app plan flows (B55)",
  G7: "G7 WhatsApp booking side (B56)",
  G8: "G8 booking agent and desk (B57)",
  G9: "G9 place facts (B58)",
} as const;

export type Ws = keyof typeof WORKSTREAMS;

export interface Row {
  n: number;
  outcome: string;
  rule: string;
  /** Only in an open vote (rows 2, 3, 18, 26, 27, 42). */
  openVoteOnly: boolean;
  /** What runs now, in a few words. */
  now: string;
  /** What the end-to-end test waits for. Empty when nothing is left to wait for. */
  waitsFor: Ws[];
}

const r = (n: number, outcome: string, rule: string, now: string, waitsFor: Ws[], openVoteOnly = false): Row => ({
  n,
  outcome,
  rule,
  openVoteOnly,
  now,
  waitsFor,
});

export const ROWS: readonly Row[] = [
  r(1, "Agreement comes fast", "T3", "K5 and everyone-voted raise a prompt, never a lock; walk", ["G3", "G6"]),
  r(2, "New places added while voting", "1.5", "a new place joins, votes stay, leader holds; K3; walk", ["G3", "G5"], true),
  r(3, "Someone wants another time", "1.1", "slot vote, tie to the earlier slot; shape B needs the open vote; walk", ["G3", "G5", "G6"], true),
  r(4, "Tie", "1.9", "Simple and open tie steps, guard, coin at K2; walk", ["G3"]),
  r(5, "Nobody votes", "T4", "default pick, prompt at K1, lock at K2 as default_pick; walk", ["G3"]),
  r(6, "Only the organiser votes", "T4", "their pick stands; Just pick at once; walk ('shown as their pick' is a finding)", ["G3"]),
  r(7, "The group splits", "T14", "walk of both plans", ["G2", "G3", "G5"]),
  r(8, "Late joiner after the lock", "1.4", "vote closed, head count grows, change of 1 not sent; walk", ["G3", "G5"]),
  r(9, "Someone drops after booking", "1.4", "head-count rule (1 told on arrival, 2+ after a tap); walk", ["G3", "G8"]),
  r(10, "Venue says no after the vote", "T9a, T9b", "next place in one tap; walk on both routes", ["G3", "G4", "G8"]),
  r(11, "The organiser goes silent", "T16", "K9 times of the 1.6 table, reachable members only; walk", ["G3"]),
  r(12, "Decided outside the app", "T5", "reason outside, the chat line; walk", ["G3", "G6"]),
  r(13, "Plan cancelled", "T12", "cancel from locked, booking, booked; not from an end state", ["G3", "G4", "G8"]),
  r(14, "Plan moved to another day", "T13, 2.5", "new cutoff for the new day; walk", ["G3", "G8"]),
  r(15, "Same crew every week", "T15", "K23 value; repeat only from a past plan", ["G3"]),
  r(16, "Friends answer only in WhatsApp", "1.4", "named guests count, cannot vote; head count by hand; walk", ["G3", "G6"]),
  r(17, "Friends will not sign in", "1.4", "a light guest's one tap counts; walk", ["G2", "G5"]),
  r(18, "Everyone passes on everything", "T2", "nothing passes, never locks alone, Just pick works; walk", ["G3", "G6"], true),
  r(19, "Nothing passes the limits", "1.5", "nothing passes in both modes, a limit can't be picked; walk (the 'which setting' line is a finding)", ["G3", "G6"]),
  r(20, "Too few people", "T12, T13", "walk (go, move or cancel); engine prompt is a finding", ["G3", "G6"]),
  r(21, "No table when the time is near", "Rung 7", "K13 times; walk", ["G3", "G6"]),
  r(22, "The night happens, the app is not told", "T11", "K20 and K22 values; walk", ["G3", "G4"]),
  r(23, "A friend asks for another place", "T18 to T21", "who may ask, K16 to K18, quick re-pick tie keeps; walk", ["G3", "G6"]),
  r(24, "The organiser picks against the vote", "T2, 1.9", "asks first, line shows the vote; walk", ["G3", "G6"]),
  r(25, "A late joiner's profile limit rules out the place", "1.5", "re-check before the lock, free ask after; walk", ["G3", "G5"]),
  r(26, "One limit hides most of the list", "1.5", "the list is never empty (the count line waits for G6); walk", ["G3", "G6"], true),
  r(27, "The list is full", "1.5", "set-up refuses a 7th place (the 1.5 swap rule waits for G3, G5); walk", ["G3", "G5"], true),
  r(28, "The agent cannot reach the venue", "2.1", "K6 and K24 windows; walk", ["G4", "G8"]),
  r(29, "A held table is no longer wanted", "2.3", "K7 offered or not, K15; walk", ["G8"]),
  r(30, "The venue says yes, then cancels", "T25", "walk (booked back to locked)", ["G3", "G7", "G8"]),
  r(31, "Wrong or dead venue number", "3, GD-18", "next place; walk", ["G4", "G7", "G8", "G9"]),
  r(32, "A hold request is never answered", "2.3", "K11 value; walk", ["G8"]),
  r(33, "The venue sets its own hold limit", "2.2, K7", "K8 moves the cutoff to 20 minutes before; walk", ["G7", "G8"]),
  r(34, "The agent and the organiser would both book", "T7", "one active attempt per plan; walk incl. take-over (T7t)", ["G4", "G8"]),
  r(35, "The venue asks for money, a card or a pre-order", "2.2", "walk", ["G7", "G8"]),
  r(36, "Two plans, same crew, same night", "2.6 rule 8, 1.10", "walk of both plans with a shared crew-night hold register (the product rule waits for G2, G8)", ["G2", "G3", "G8"]),
  r(37, "The organiser leaves or deletes their account with a table", "1.4", "walk", ["G3", "G8"]),
  r(38, "A plan expires with a booking", "T17", "K21 and K22 values; walk", ["G3", "G8"]),
  r(39, "No-show", "2.6 rule 8", "walk", ["G8"]),
  r(40, "A self-sent booking is never answered", "T9b", "K12 values; walk (stays in booking)", ["G4"]),
  r(41, "A hold whose confirm needs the organiser, who is away", "2.3", "hold auto-confirms only within 1; walk", ["G8"]),
  r(42, "A guest taps Can't on the organiser's place", "1.5", "a guest's Can't flags, Keep or Remove, floor of 2; walk", ["G3", "G6"], true),
  r(43, "The link is forwarded to a stranger", "1.10", "walk", ["G2", "G3", "G5"]),
  r(44, "RSVP plan: friends tap after RSVP by", "1.1, 1.4", "shape D locked at share, K4, late joiner counted; walk", ["G3"]),
  r(45, "A confirmed table is released by the still-on check", "K14, T25", "K14 times and skips; walk", ["G8"]),
];

export function rowOf(n: number): Row {
  const found = ROWS.find((x) => x.n === n);
  if (!found) throw new Error(`No row ${n} in plan/12 section 4.`);
  return found;
}

export function pendingLabel(row: Row): string {
  return `pending: waits for ${row.waitsFor.map((w) => WORKSTREAMS[w]).join(", ")}`;
}

/** Open the test SC-<n> for one row of plan/12 section 4. */
export function row(n: number, body: (row: Row) => void): void {
  const rw = rowOf(n);
  describe(`SC-${n}: ${rw.outcome}`, () => {
    body(rw);
    if (rw.waitsFor.length > 0) it.todo(`end to end (${rw.rule}): ${pendingLabel(rw)}`);
  });
}

/** The coverage table of README.md, built from ROWS so the two cannot drift. */
export function coverageTable(): string {
  const lines = [
    "| Row | Outcome | Test | Runs now (passes) | End to end |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const x of ROWS) {
    const scope = x.openVoteOnly ? " (open vote only)" : "";
    const e2e = x.waitsFor.length > 0 ? pendingLabel(x) : "pass";
    lines.push(`| ${x.n} | ${x.outcome}${scope} | SC-${x.n} | ${x.now} | ${e2e} |`);
  }
  return lines.join("\n");
}
