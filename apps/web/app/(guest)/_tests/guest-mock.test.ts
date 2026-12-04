import { beforeEach, describe, expect, it } from "vitest";
import { isGuestCard, type GuestCard } from "../_lib/guest/contract";
import { mockBackend, resetMock, setMockStatus } from "../_lib/guest/mock";

const be = mockBackend();
const card = async (code: string, token: string | null = null): Promise<GuestCard> => {
  const r = await be.card(code, token);
  if (!r.ok) throw new Error(`card: ${r.reason}`);
  return r.value;
};
const join = async (code: string, name: string | null = null) => {
  const r = await be.join(code, name);
  if (!r.ok) throw new Error(`join: ${r.reason}`);
  return r.value;
};

beforeEach(() => resetMock());

describe("guest card: what a stranger and a guest may see", () => {
  it("every card the mock sends is a valid card", async () => {
    for (const code of ["FRIDINNER", "OPENVOTE1", "LOCKEDPLAN", "RSVPNIGHT"]) expect(isGuestCard(await card(code))).toBe(true);
  });
  it("gives a stranger the options and a count, with no friend's name anywhere", async () => {
    const c = await card("FRIDINNER");
    expect(c.names).toBeNull();
    expect(c.you).toBeNull();
    const text = JSON.stringify(c);
    for (const n of ["Wanjiru", "Kamau", "Zara"]) expect(text).not.toContain(n);
    expect(c.options.map((o) => o.name)).toEqual(["Saffron Yard", "Lantern House"]);
  });
  it("gives names only to a guest who is in, never to one who is out or has not answered", async () => {
    const { token } = await join("FRIDINNER");
    expect((await card("FRIDINNER", token)).names).toBeNull(); // joined, not yet in
    await be.answer("FRIDINNER", token, "in");
    expect((await card("FRIDINNER", token)).names).toContain("Wanjiru");
    await be.answer("FRIDINNER", token, "out");
    expect((await card("FRIDINNER", token)).names).toBeNull();
  });
  it("hides open-vote totals until the guest has voted (GD-10), and shows Simple-mode counts", async () => {
    expect((await card("OPENVOTE1")).options.every((o) => o.counts === null)).toBe(true);
    expect((await card("FRIDINNER")).options.every((o) => o.counts !== null)).toBe(true);
    const { token } = await join("OPENVOTE1");
    const v = await be.vote("OPENVOTE1", token, "p-saffron", "in");
    expect(v.ok && v.value.options.every((o) => o.counts !== null)).toBe(true);
  });
});

describe("tokens", () => {
  it("refuses a wrong token even with a good link, and a token from another plan", async () => {
    expect(await be.card("FRIDINNER", "x".repeat(32))).toMatchObject({ ok: false, reason: "bad_token" });
    const { token } = await join("OPENVOTE1");
    expect(await be.card("FRIDINNER", token)).toMatchObject({ ok: false, reason: "bad_token" });
    expect(await be.vote("FRIDINNER", token, "p-saffron", "in")).toMatchObject({ ok: false, reason: "bad_token" });
  });
  it("answers an unknown or malformed link as gone", async () => {
    expect(await be.card("NOSUCHLINK", null)).toMatchObject({ ok: false, reason: "gone" });
    expect(await be.card("../../etc", null)).toMatchObject({ ok: false, reason: "gone" });
  });
  it("issues a different long token to each guest", async () => {
    const a = await join("FRIDINNER");
    const b = await join("FRIDINNER");
    expect(a.token).not.toBe(b.token);
    expect(a.token.length).toBeGreaterThanOrEqual(24);
  });
});

describe("voting without signing up", () => {
  it("Simple mode: In on a place is the pick, and moves to another place", async () => {
    const { token } = await join("FRIDINNER");
    const a = await be.vote("FRIDINNER", token, "p-saffron", "in");
    expect(a.ok && a.value.options.find((o) => o.pitchId === "p-saffron")?.picked).toBe(true);
    expect(a.ok && a.value.you?.state).toBe("in");
    const b = await be.vote("FRIDINNER", token, "p-lantern", "in");
    expect(b.ok && b.value.options.filter((o) => o.picked).map((o) => o.pitchId)).toEqual(["p-lantern"]);
    // counts move with it: Saffron back to 3 seeded, Lantern 1 seeded + this guest
    expect(b.ok && b.value.options.map((o) => o.counts?.in)).toEqual([3, 2]);
  });
  it("Simple mode takes In only", async () => {
    const { token } = await join("FRIDINNER");
    expect(await be.vote("FRIDINNER", token, "p-saffron", "maybe")).toMatchObject({ ok: false, reason: "bad_request" });
  });
  it("open vote takes In, Maybe and Pass, one per place, and a change replaces it", async () => {
    const { token } = await join("OPENVOTE1");
    for (const [pitch, value] of [["p-saffron", "in"], ["p-lantern", "maybe"], ["p-kiko", "pass"]] as const) {
      const r = await be.vote("OPENVOTE1", token, pitch, value);
      expect(r.ok && r.value.options.find((o) => o.pitchId === pitch)?.mine).toBe(value);
    }
    const again = await be.vote("OPENVOTE1", token, "p-lantern", "pass");
    expect(again.ok && again.value.options.find((o) => o.pitchId === "p-lantern")?.mine).toBe("pass");
    expect(again.ok && again.value.options.find((o) => o.pitchId === "p-lantern")?.counts).toEqual({ in: 1, maybe: 1, pass: 2 });
  });
  it("refuses a vote value that is not In, Maybe or Pass, and a place that is not on the plan", async () => {
    const { token } = await join("OPENVOTE1");
    // @ts-expect-error a value the contract does not allow
    expect(await be.vote("OPENVOTE1", token, "p-saffron", "love")).toMatchObject({ ok: false, reason: "bad_request" });
    expect(await be.vote("OPENVOTE1", token, "p-nowhere", "in")).toMatchObject({ ok: false, reason: "bad_request" });
  });
  it("counts a guest who says they can't make it out of every total", async () => {
    const { token } = await join("FRIDINNER");
    await be.vote("FRIDINNER", token, "p-saffron", "in");
    const out = await be.answer("FRIDINNER", token, "out");
    expect(out.ok && out.value.options[0]!.counts?.in).toBe(3);
    expect(out.ok && out.value.inCount).toBe(4);
  });
  it("an RSVP plan is locked from the start: a friend joins and says in or out, and no vote is taken", async () => {
    expect((await card("RSVPNIGHT")).status).toBe("locked");
    const r = await join("RSVPNIGHT");
    // As the API (409 conflict): this plan has one place, so the vote is refused with that message.
    expect(await be.vote("RSVPNIGHT", r.token, "p-thornhill", "in")).toMatchObject({ ok: false, message: "This plan has one place: just say you're in." });
    const i = await be.answer("RSVPNIGHT", r.token, "in");
    expect(i.ok && i.value.you?.state).toBe("in");
    const o = await be.answer("RSVPNIGHT", r.token, "out");
    expect(o.ok && o.value.you?.state).toBe("out");
    expect(r.card.options).toEqual([]);
  });
  it("on a locked, booking or booked plan a guest can join, answer and rename, but not vote", async () => {
    for (const status of ["locked", "booking", "booked"] as const) {
      resetMock();
      const { token } = await join("FRIDINNER");
      await be.vote("FRIDINNER", token, "p-saffron", "in");
      setMockStatus("FRIDINNER", status);
      const out = await be.answer("FRIDINNER", token, "out");
      expect(out.ok && out.value.you?.state).toBe("out");
      expect(out.ok && out.value.options[0]).toMatchObject({ picked: false, counts: { in: 3 } });
      // Out clears the pick, also after the lock: back in, there is no old pick.
      const back = await be.answer("FRIDINNER", token, "in");
      expect(back.ok && back.value.options[0]).toMatchObject({ picked: false, mine: null });
      expect(await be.vote("FRIDINNER", token, "p-lantern", "in")).toMatchObject({ ok: false, reason: "closed" });
      const named = await be.rename("FRIDINNER", token, "Brian");
      expect(named.ok && named.value.you?.firstName).toBe("Brian");
      expect((await be.join("FRIDINNER", null)).ok).toBe(true);
    }
  });
  it("a happened plan takes no join, answer or name", async () => {
    const { token } = await join("FRIDINNER");
    setMockStatus("FRIDINNER", "happened");
    expect(await be.join("FRIDINNER", null)).toMatchObject({ ok: false, reason: "closed" });
    expect(await be.answer("FRIDINNER", token, "out")).toMatchObject({ ok: false, reason: "closed" });
    expect(await be.rename("FRIDINNER", token, "Brian")).toMatchObject({ ok: false, reason: "closed" });
  });
});

describe("names", () => {
  it("joins as 'Guest' with no name, accepts a first name later, refuses an empty or long one", async () => {
    const j = await join("FRIDINNER");
    expect(j.card.you?.firstName).toBe("Guest");
    const r = await be.rename("FRIDINNER", j.token, "  Brian  ");
    expect(r.ok && r.value.you?.firstName).toBe("Brian");
    expect(await be.rename("FRIDINNER", j.token, "   ")).toMatchObject({ ok: false, reason: "bad_request" });
    expect(await be.rename("FRIDINNER", j.token, "x".repeat(41))).toMatchObject({ ok: false, reason: "bad_request" });
  });
});
