import { v2 } from "@tonightly/huddle-engine";
import { describe, expect, it } from "vitest";
import { deadlinesFor, lockTimeFor, DEFAULT_PEOPLE_CONFIG, pickWinner, type Participant, type PlanOption } from "../../../../../../services/whatsapp/src/people/index";

/**
 * "The cutoff picks by the huddle rules": the 1:1 flow keeps its own small copy of the Simple-mode rules
 * (services/whatsapp does not depend on the engine package). These tests run the engine's own functions
 * (packages/huddle-engine, v2) and the copy on the same random plans and require the same answer.
 */
let seed = 20261203;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const int = (n: number) => Math.floor(rnd() * n);

describe("the pick at the cutoff is the engine's Simple-mode decision", () => {
  it("2,000 random plans: same winner, same reason", () => {
    for (let run = 0; run < 2000; run++) {
      const nOptions = 2 + int(4);
      const fits = [0.5, 0.6, 0.7, 0.7, 0.8]; // repeated values make ties likely
      const options = Array.from({ length: nOptions }, (_, i) => ({ id: `o${i}`, fit: fits[int(fits.length)]! }));
      const nPeople = 1 + int(6);
      const people = Array.from({ length: nPeople }, (_, i) => ({ id: `p${i}`, in: rnd() < 0.85, pick: rnd() < 0.7 ? options[int(nOptions)]!.id : undefined }));
      const organiserId = "p0";

      const engine = v2.decideSimple({
        planId: `plan${run}`,
        organiserId,
        people: people.map((p, i) => ({ id: p.id, kind: i === 0 ? "member" : "light_guest", name: p.id, in: p.in, reachable: true, joinedAt: 0 })),
        options: options.map((o) => ({ placeId: o.id, name: o.id, fit: o.fit })),
        votes: people.filter((p) => p.pick).map((p, k) => ({ personId: p.id, placeId: p.pick!, value: "in" as const, kind: "pick" as const, at: k })),
      });

      const mine = pickWinner(
        options.map((o, i): PlanOption => ({ id: o.id, name: o.id, source: "tilly", fit: o.fit * 100, order: i })),
        Object.fromEntries(people.map((p) => [p.id, { hash: p.id, role: p.id === organiserId ? "organiser" : "friend", consent: "yes", rsvp: p.in ? "in" : "out", ideas: 0, sent: 0, sentKinds: [], joinedAt: "", ...(p.pick ? { vote: p.pick } : {}) } as Participant])),
        organiserId,
        false,
      )!;

      expect(engine.placeId, `run ${run}`).toBe(mine.winner.id);
      const expectedReason = { most_picks: "most_picks", tie_organiser_pick: "organiser_pick", tie_fit: "best_fit", no_picks_default: "first_nobody_picked" } as const;
      expect(expectedReason[engine.why.code as keyof typeof expectedReason], `run ${run}`).toBe(mine.reason);
    }
  });
});

describe("the times are the engine's K1, K2 and K3", () => {
  it("2,000 random plans: same cutoff, same lock time, same close of ideas", () => {
    const offset = 180;
    for (let run = 0; run < 2000; run++) {
      const created = Date.UTC(2026, 11, 1) + int(14 * 24 * 60) * 60_000;
      // The plan starts 1 minute to 6 days later, every other one within 90 minutes: the flow does not start a plan
      // closer than 45 minutes, but the organiser can take their time to say yes to the notice.
      const table = created + (1 + int(run % 2 ? 90 : 6 * 24 * 60)) * 60_000;
      const k1 = v2.k1Cutoff({ createdAt: created, tableTime: table, utcOffsetMin: offset });
      const mine = deadlinesFor(new Date(created), new Date(table), "Africa/Nairobi", DEFAULT_PEOPLE_CONFIG);
      expect(mine.cutoffAt.getTime(), `run ${run}`).toBe(Math.min(k1, v2.lastCutoff(created, table)!));
      expect(mine.lockAt.getTime(), `run ${run}`).toBe(v2.lockAtFor(mine.cutoffAt.getTime(), table));
      expect(mine.ideasCloseAt.getTime(), `run ${run}`).toBe(v2.k3SuggestionsClose(created, mine.cutoffAt.getTime()));
    }
  });

  it("the wait to confirm is skipped at the same minute, whenever the vote closes", () => {
    const start = Date.UTC(2026, 11, 4, 17);
    for (let before = -30; before <= 60; before++) {
      const closes = start - before * 60_000;
      expect(lockTimeFor(closes, start, DEFAULT_PEOPLE_CONFIG), `${before} minutes before`).toBe(v2.lockAtFor(closes, start));
    }
  });
});
