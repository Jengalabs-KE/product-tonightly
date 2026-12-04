import { describe, expect, it, vi } from "vitest";
import { isGuestCard, normaliseCard, type GuestCard } from "../../apps/web/app/(guest)/_lib/guest/contract";
import { answerLine, asksComingOnly, createRequestOrder, itsOnWords, takesAnswers } from "../../apps/web/app/(guest)/_lib/guest/present";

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

  it("finding 5 (fix2 1): rsvp and pick_time ask only 'are you coming?'; pick_both and pick_place keep the place options", () => {
    expect(asksComingOnly({ shape: "pick_time" })).toBe(true);
    expect(asksComingOnly({ shape: "rsvp" })).toBe(true);
    expect(asksComingOnly({ shape: "pick_both" })).toBe(false);
    expect(asksComingOnly({ shape: "pick_place" })).toBe(false);
  });

  it("fix2 2: an open pick_time plan says the organiser will pick the time and shows the closes line", () => {
    const w = itsOnWords({ ...card, shape: "pick_time", status: "voting", cutoff: "2026-12-05T15:00:00.000Z" });
    expect(w.heading).toBe("You're invited.");
    expect(w.lead).toBe("Say if you're coming. Amina will pick the time.");
    expect(w.showCloses).toBe(true);
    expect(itsOnWords({ ...card, shape: "rsvp", status: "voting" }).lead).toBe("Amina has it sorted.");
    expect(itsOnWords({ ...card, shape: "rsvp", status: "voting" }).showCloses).toBe(false);
    expect(itsOnWords({ ...card, shape: "pick_place", status: "locked" })).toMatchObject({ heading: "It's on.", lead: "Amina locked the plan." });
    expect(itsOnWords({ ...card, status: "happened" })).toMatchObject({ heading: "It happened.", lead: "This plan has already taken place." });
  });

  it("fix2 3: an older card answer never replaces a newer one", () => {
    const seq = createRequestOrder();
    const poll1 = seq.start();
    const poll2 = seq.start();
    expect(seq.accept(poll2)).toBe(true);
    expect(seq.accept(poll1)).toBe(false);
    const change = seq.start();
    const refresh = seq.start();
    expect(seq.accept(refresh)).toBe(true);
    expect(seq.accept(change)).toBe(false);
    expect(seq.accept(seq.start())).toBe(true);
  });

  it("finding 1: a closed plan keeps the guest's own answer", () => {
    expect(answerLine({ organiser: "Amina", you: { firstName: "A", state: "in" } })).toContain("You said you were coming");
    expect(answerLine({ organiser: "Amina", you: { firstName: "A", state: "out" } })).toContain("You told Amina you couldn't make it");
    const never = answerLine({ organiser: "Amina", you: null });
    expect(never).toBe("Answers are closed.");
    expect(never).not.toContain("Message");
  });

  it("finding 8: a happened plan takes no answers; a decided plan still does", () => {
    expect(takesAnswers({ status: "happened" })).toBe(false);
    expect(takesAnswers({ status: "locked" })).toBe(true);
    expect(takesAnswers({ status: "voting" })).toBe(true);
  });
});
