import { describe, expect, it, vi } from "vitest";
import { isGuestCard, normaliseCard, type GuestCard } from "../../apps/web/app/(guest)/_lib/guest/contract";
import { answerLine, asksComingOnly, takesAnswers } from "../../apps/web/app/(guest)/_lib/guest/present";

vi.mock("next/headers", () => ({ headers: async () => new Map() }));
import { apiBackend } from "../../apps/web/app/(guest)/_lib/guest/backend";

const card: GuestCard = {
  planId: "p1", status: "voting", mode: "simple", shape: "pick_place", title: null, area: null, date: null, window: null,
  cutoff: null, organiser: "Amina", inCount: 0, options: [], winner: null, you: null, names: null, plusGuests: 0,
};

describe("plmn06 fix1: guest page", () => {
  it("finding 10: a card with fields left out (not null) still opens", () => {
    const { title, area, winner, you, names, plusGuests, ...thin } = card;
    void title; void area; void winner; void you; void names; void plusGuests;
    const withOption = { ...thin, options: [{ pitchId: "a", name: "Place" }] };
    expect(isGuestCard(withOption)).toBe(false);
    const fixed = normaliseCard(withOption);
    expect(isGuestCard(fixed)).toBe(true);
    expect((fixed as GuestCard).options[0]).toMatchObject({ meta: null, photoUrl: null, counts: null, mine: null, picked: false });
  });

  it("finding 10: a field of the wrong kind still fails", () => {
    expect(isGuestCard(normaliseCard({ ...card, inCount: "3" }))).toBe(false);
    expect(isGuestCard(normaliseCard(null))).toBe(false);
  });

  it("finding 10: the API backend accepts a card with a field left out", async () => {
    const { names, ...thin } = card;
    void names;
    const f = (async () => new Response(JSON.stringify(thin), { status: 200 })) as unknown as typeof fetch;
    const r = await apiBackend(f).card("FRIDINNER", null);
    expect(r.ok).toBe(true);
  });

  it("finding 5: rsvp and pick_time ask only 'are you coming?'; pick_place and pick_both keep their place choices", () => {
    expect(asksComingOnly({ shape: "pick_time" })).toBe(true);
    expect(asksComingOnly({ shape: "pick_both" })).toBe(false);
    expect(asksComingOnly({ shape: "rsvp" })).toBe(true);
    expect(asksComingOnly({ shape: "pick_place" })).toBe(false);
  });

  it("finding 1: a closed plan keeps the guest's own answer", () => {
    expect(answerLine({ organiser: "Amina", you: { firstName: "A", state: "in" } })).toContain("You said you were coming");
    expect(answerLine({ organiser: "Amina", you: { firstName: "A", state: "out" } })).toContain("You told Amina you couldn't make it");
    const never = answerLine({ organiser: "Amina", you: null });
    expect(never).toBe("Answers are closed.");
    expect(never).not.toContain("Message");
  });

  it("finding 8: a happened plan takes no answers", () => {
    expect(takesAnswers({ status: "happened" })).toBe(false);
  });
});
