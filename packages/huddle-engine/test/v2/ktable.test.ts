import { describe, expect, it } from "vitest";
import {
  k1Cutoff,
  k2LockAt,
  k3SuggestionsClose,
  k4RsvpBy,
  k5EarlyAgreement,
  k6InsideSendingWindow,
  k6SendUntil,
  k7HoldConfirmBy,
  k8LatestCutoffWithHold,
  k9HelperAskAt,
  k13WalkInAt,
  k14StillOnAt,
  k16RepickCloseAt,
  k17AskLapsesAt,
  k18QuickRepickEndsAt,
  k24InsideDeskHours,
} from "../../src/v2/index.js";
import { HR, MIN, OFFSET, at } from "./helpers.js";

/**
 * plan/12 section 1.6, worked example: three plans for a table at 8:00pm,
 * each made the same day. Every cell is checked. `null` is "no" / "never" / "none" / "not run" / "skipped".
 */
const table = at(20);
const WORKED = [
  {
    made: at(13),
    k3: at(14, 30),
    k1: at(15),
    k2: at(15, 15),
    k7: at(15, 20),
    agentUntil: at(18),
    k9: at(16, 15),
    k13: at(18),
    repick: { from: at(15, 15), to: at(18, 30), toConfirmed: at(17) },
    k18: at(18, 45),
    k14: at(17),
  },
  {
    made: at(16),
    k3: at(17),
    k1: at(17, 30),
    k2: at(17, 45),
    k7: at(17, 50),
    agentUntil: at(18),
    k9: at(18, 15),
    k13: at(18),
    repick: { from: at(17, 45), to: at(18, 30), toConfirmed: null },
    k18: at(18, 45),
    k14: null,
  },
  {
    made: at(18, 30),
    k3: at(18, 50),
    k1: at(18, 50),
    k2: at(19, 5),
    k7: null,
    agentUntil: null,
    k9: null,
    k13: at(19, 5),
    repick: null,
    k18: null,
    k14: null,
  },
];

describe("K-table: the worked example in plan/12 1.6 is a fixture and every cell matches", () => {
  for (const row of WORKED) {
    const name = new Date(row.made + OFFSET * MIN).toISOString().slice(11, 16);
    it(`plan made ${name}`, () => {
      const k1 = k1Cutoff({ createdAt: row.made, tableTime: table, utcOffsetMin: OFFSET });
      expect(k3SuggestionsClose(row.made, k1)).toBe(row.k3);
      expect(k1).toBe(row.k1);
      const k2 = k2LockAt(k1);
      expect(k2).toBe(row.k2);

      // Hold offered? K7 (only inside K6).
      expect(k7HoldConfirmBy(k1, table, OFFSET) ?? null).toBe(row.k7);

      // K6: the agent may send a new request until...
      const canSendNow = k6InsideSendingWindow(row.made, table, OFFSET);
      expect(canSendNow ? k6SendUntil(table) : null).toBe(row.agentUntil);

      // K9: helper asked after the automatic lock's unanswered "book it?" prompt.
      expect(k9HelperAskAt(k2, k1, table) ?? null).toBe(row.k9);

      // K13: walk-in places (lock at K2).
      expect(k13WalkInAt(table, k2)).toBe(row.k13);

      // K16: re-pick asks accepted from the lock until K16.
      const close = k16RepickCloseAt(table, { tableConfirmed: false });
      const closeConfirmed = k16RepickCloseAt(table, { tableConfirmed: true });
      if (row.repick === null) {
        expect(close).toBeLessThanOrEqual(k2);
      } else {
        expect(k2).toBe(row.repick.from);
        expect(close).toBe(row.repick.to);
        if (row.repick.toConfirmed === null) expect(closeConfirmed).toBeLessThanOrEqual(k2);
        else expect(closeConfirmed).toBe(row.repick.toConfirmed);
      }

      // K18: a quick re-pick must end by (started as late as allowed).
      if (row.k18 === null) expect(close).toBeLessThan(k2);
      else expect(k18QuickRepickEndsAt(close - 1 * MIN, close)).toBe(row.k18);

      // K14: still-on check. The hold confirms at K7 with no new tap.
      const confirmedAt = k7HoldConfirmBy(k1, table, OFFSET);
      expect(confirmedAt === undefined ? null : (k14StillOnAt(table, confirmedAt) ?? null)).toBe(row.k14);
    });
  }

  it("no clock in a column comes before that plan's cutoff, except the hold", () => {
    for (const row of WORKED) {
      for (const v of [row.k2, row.k9, row.k13, row.k18, row.k14]) {
        if (v !== null) expect(v).toBeGreaterThanOrEqual(row.k1);
      }
    }
  });
});

describe("K1 cutoff rules", () => {
  it("evening plan made a day ahead: 12:00 on the day", () => {
    expect(k1Cutoff({ createdAt: at(15, 0, -1), tableTime: at(20), utcOffsetMin: OFFSET })).toBe(at(12));
  });
  it("plan before 15:00 made a day ahead: 20:00 the evening before", () => {
    expect(k1Cutoff({ createdAt: at(10, 0, -2), tableTime: at(13), utcOffsetMin: OFFSET })).toBe(at(20, 0, -1));
  });
  it("never less than 20 minutes after creation", () => {
    expect(k1Cutoff({ createdAt: at(19, 30), tableTime: at(20), utcOffsetMin: OFFSET })).toBe(at(19, 50));
    expect(k1Cutoff({ createdAt: at(21, 0, -1), tableTime: at(12), utcOffsetMin: OFFSET })).toBe(at(21, 20, -1));
  });
});

describe("K4, K5, K8, K14, K16, K17, K24", () => {
  it("K4: 20:00 two days before for a plan 3 or more days ahead; otherwise as K1", () => {
    expect(k4RsvpBy({ createdAt: at(10, 0, -5), tableTime: at(20), utcOffsetMin: OFFSET })).toBe(at(20, 0, -2));
    expect(k4RsvpBy({ createdAt: at(13), tableTime: at(20), utcOffsetMin: OFFSET })).toBe(at(15));
  });
  it("K5: 2 In on the leader, nobody passed, and more than half the head count or 2 hours", () => {
    const base = { inOnLeader: 2, passOnLeader: 0, headCount: 6, sharedAt: at(13), now: at(13, 30) };
    expect(k5EarlyAgreement(base)).toBe(false);
    expect(k5EarlyAgreement({ ...base, now: at(15) })).toBe(true);
    expect(k5EarlyAgreement({ ...base, inOnLeader: 4 })).toBe(true);
    expect(k5EarlyAgreement({ ...base, inOnLeader: 4, passOnLeader: 1 })).toBe(false);
    expect(k5EarlyAgreement({ ...base, inOnLeader: 1, headCount: 1 })).toBe(false);
  });
  it("K8: the cutoff cannot pass K7 minus 20 minutes", () => {
    expect(k8LatestCutoffWithHold(at(15, 20))).toBe(at(15));
  });
  it("K14: skipped after an own tap in the last 3 hours", () => {
    expect(k14StillOnAt(at(20), at(12), at(15))).toBeUndefined();
    expect(k14StillOnAt(at(20), at(12), at(13, 30))).toBe(at(17));
  });
  it("K16: never after a deposit is marked paid; K17: 30 minutes or K16", () => {
    expect(k16RepickCloseAt(at(20), { tableConfirmed: false, depositPaidAt: at(16) })).toBe(at(16));
    expect(k17AskLapsesAt(at(16), at(18, 30))).toBe(at(16, 30));
    expect(k17AskLapsesAt(at(18, 15), at(18, 30))).toBe(at(18, 30));
  });
  it("K24: desk hours Thursday to Sunday, 10:00 to 21:00", () => {
    expect(k24InsideDeskHours(at(10), OFFSET)).toBe(true); // Friday
    expect(k24InsideDeskHours(at(21), OFFSET)).toBe(false);
    expect(k24InsideDeskHours(at(12, 0, -2), OFFSET)).toBe(false); // Wednesday
    expect(k6InsideSendingWindow(at(9, 30), at(20), OFFSET, { deskStandsIn: true })).toBe(false);
    expect(k6InsideSendingWindow(at(10, 30), at(20), OFFSET, { deskStandsIn: true })).toBe(true);
    expect(HR).toBe(60 * MIN);
  });
});
