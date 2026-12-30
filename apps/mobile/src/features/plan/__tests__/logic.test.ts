import { describe, expect, it, vi } from "vitest";
import { histogram } from "../logic/availability";
import { hashNumbers, toE164 } from "../logic/contacts";
import { pitchReasons, shownVote, swipeQueue, votablePitches, voteMap } from "../logic/huddle";
import { callScript, inviteMessage, openingMessage, selfRequest, tillyRequest, timesInWindow, whatsappShareUrl, whatsappToUrl } from "../logic/invite";
import { canBringBack, defaultDeadline, memberLine, nobodyAnswered, organiserAlone, planSteps, tallyText } from "../logic/rules";
import { dayChoices, dayOf, deadlineText, isoAt, minutesOf, rangeText, windowText } from "../logic/time";
import type { Pitch } from "../logic/types";

const DAY = "2027-02-05"; // a Friday
const win = { start: isoAt(DAY, 19 * 60 + 30), end: isoAt(DAY, 22 * 60) };

describe("time", () => {
  it("builds Nairobi times and reads them back, past midnight too", () => {
    expect(isoAt(DAY, 19 * 60 + 30)).toBe("2027-02-05T19:30:00+03:00");
    expect(isoAt(DAY, 25 * 60)).toBe("2027-02-06T01:00:00+03:00");
    expect(minutesOf("2027-02-05T16:30:00.000Z", DAY)).toBe(19 * 60 + 30);
    expect(minutesOf("2027-02-05T22:00:00Z", DAY)).toBe(25 * 60);
    expect(dayOf(new Date("2027-02-05T22:30:00Z"))).toBe("2027-02-06");
  });
  it("writes windows like the prototype", () => {
    expect(windowText(win, DAY)).toBe("7:30 – 10pm");
    expect(rangeText(11 * 60, 13 * 60)).toBe("11am – 1pm");
    expect(rangeText(21 * 60, 25 * 60)).toBe("9pm – 1am");
  });
  it("offers Tonight, Tomorrow, then short days", () => {
    expect(dayChoices(new Date(`${DAY}T12:00:00+03:00`)).map((d) => d.label)).toEqual(["Tonight", "Tomorrow", "Sun 7", "Mon 8", "Tue 9", "Wed 10"]);
  });
  it("says a deadline in plain words", () => {
    const now = new Date("2027-02-05T09:00:00Z");
    expect(deadlineText("2027-02-05T15:00:00Z", now)).toBe("6pm");
    expect(deadlineText("2027-02-06T15:00:00Z", now)).toBe("Tomorrow, 6pm");
  });
});

describe("rules", () => {
  it("default deadline is the earlier of 2h before the start and 3h after creation", () => {
    const created = new Date("2027-02-05T06:00:00Z");
    expect(defaultDeadline(win.start, created).toISOString()).toBe("2027-02-05T09:00:00.000Z");
    expect(defaultDeadline(win.start, new Date("2027-02-05T12:00:00Z")).toISOString()).toBe("2027-02-05T14:30:00.000Z");
  });
  it("love shows as In: three votes in the app (decision 17)", () => {
    expect(tallyText({ love: 1, in: 2, maybe: 1, pass: 0 })).toBe("3 In · 1 Maybe · 0 Pass");
    expect(shownVote("love")).toBe("in");
  });
  it("status steps", () => {
    expect(planSteps({ status: "voting", agreedWindow: null }, 2).map((s) => s.state)).toEqual(["next", "done", "now", "next", "next"]);
    // One step at a time is now (F23), and Time gets its tick when the time is agreed.
    const window = { start: "2027-02-05T16:00:00Z", end: "2027-02-05T19:00:00Z" };
    expect(planSteps({ status: "gathering", agreedWindow: null }, 0).map((s) => s.state)).toEqual(["now", "next", "next", "next", "next"]);
    expect(planSteps({ status: "gathering", agreedWindow: window }, 0).map((s) => s.state)).toEqual(["done", "now", "next", "next", "next"]);
    expect(planSteps({ status: "voting", agreedWindow: window }, 2).map((s) => s.state)).toEqual(["done", "done", "now", "next", "next"]);
    expect(planSteps({ status: "booked", agreedWindow: null }, 2).map((s) => s.state)).toEqual(["done", "done", "done", "done", "done"]);
  });
  it("after the night, Booked is there only when there was a table", () => {
    const over = { status: "happened" as const, agreedWindow: null };
    expect(planSteps(over, 2).map((s) => s.key)).toEqual(["time", "pitch", "vote", "decided"]);
    expect(planSteps(over, 2, true).at(-1)).toMatchObject({ key: "booked", state: "done" });
    expect(planSteps({ status: "locked", agreedWindow: null }, 2, true).at(-1)!.state).toBe("next");
  });
  it("member lines never carry a private answer", () => {
    const m = { state: "in" as const, answered: true, joinApproved: true, joinedVia: "app" };
    expect(memberLine(m, "works").text).toBe("Works for me");
    expect(memberLine({ ...m, state: "out" }).text).toBe("Can't make it");
    expect(memberLine({ ...m, state: "invited" }, undefined).text).toBe("Invited");
  });
});

describe("messages", () => {
  const d = { venue: "Ndizi Grill", planDate: DAY, time: 20 * 60, window: win, partySize: 5, name: "Amani", notes: "" };
  it("invite names Plansy, the time and the link", () => {
    const m = inviteMessage({ organiser: "Amani", occasion: "dinner", planDate: DAY, window: win, linkCode: "abc123", keycode: "KPTRWZ" });
    expect(m).toBe("Amani started a plan: Dinner, Friday 7:30 – 10pm. Say if you're in and vote: http://127.0.0.1:5180/p/abc123 Or open Plansy and enter the code KPTRWZ.");
    expect(openingMessage("dinner", DAY, win)).toBe("Hey, does Dinner on Friday 7:30 – 10pm work for you?");
    expect(whatsappShareUrl("a b&c")).toBe("https://wa.me/?text=a%20b%26c");
    expect(whatsappToUrl("+254 000 000 111", "hi")).toBe("https://wa.me/254000000111?text=hi");
  });
  it("booking words are exact and say the assistant is AI", () => {
    expect(tillyRequest(d)).toBe("Hello, this is Plansy's booking assistant (AI) for a guest. Could you hold a table for 5 on Fri 5 Feb at 8:00pm (7:30 – 10pm works) under the name Amani? Please reply YES, NO, or another time.");
    expect(selfRequest(d)).toContain("table for 5 on Fri 5 Feb at 8:00pm");
    expect(callScript({ ...d, notes: "A birthday" })).toContain("A birthday.");
    expect(timesInWindow(win, DAY, 0)).toEqual([19 * 60 + 30, 19 * 60 + 45, 20 * 60, 20 * 60 + 15, 20 * 60 + 30, 20 * 60 + 45, 21 * 60, 21 * 60 + 15, 21 * 60 + 30]);
  });
});

describe("contacts", () => {
  it("reads Kenyan numbers into E.164 and refuses junk", () => {
    expect(toE164("0712 345 678")).toBe("+254712345678");
    expect(toE164("254712345678")).toBe("+254712345678");
    expect(toE164("+44 20 7946 0000")).toBe("+442079460000");
    expect(toE164("0044 20 7946 0000")).toBe("+442079460000");
    expect(toE164("call me")).toBeNull();
  });
  it("hashes on the phone, once per number, sorted (order and repeats don't leak)", async () => {
    const seen: string[] = [];
    const hasher = { sha256Hex: vi.fn(async (t: string) => (seen.push(t), `h(${t})`)) };
    const out = await hashNumbers(["0712345678", "+254712345678", "0700 000 001", "x"], hasher);
    expect(out).toEqual(["h(+254700000001)", "h(+254712345678)"]);
    expect(seen.every((s) => s.startsWith("+"))).toBe(true);
  });
});

describe("huddle", () => {
  const listed = { name: "Test Terrace", category: "food", areaId: null, startsAt: null, priceBand: null, pricePerHeadMinor: null, currency: "KES", label: "verified" as const };
  const pitch = (id: string, flags: string[] = [], at = 0): Pitch => ({ id, placeId: id, eventId: null, byTilly: false, note: null, source: "search", reason: null, flags, status: "active", target: listed, pitchedBy: null, mine: false, createdAt: new Date(at).toISOString() });
  it("swipe stack holds only places I haven't voted on; flagged ones last", () => {
    const votes = voteMap([{ pitchId: "b", value: "love", via: "list", castAt: new Date().toISOString() }]);
    expect(votes.get("b")).toBe("in");
    expect(swipeQueue([pitch("c", ["Closed then"], 1), pitch("a", [], 2), pitch("b", [], 3)], votes).map((p) => p.id)).toEqual(["a", "c"]);
  });
  it("a pitch whose place or event has gone is not on the swipe stack and takes no vote", () => {
    const gone = { ...pitch("a"), target: null };
    expect(swipeQueue([gone, pitch("b")], new Map()).map((p) => p.id)).toEqual(["b"]);
    expect(votablePitches([gone, pitch("b")]).map((p) => p.id)).toEqual(["b"]);
  });
  it("a card says the table status it was given, and nothing when it has none", () => {
    expect(pitchReasons({ ...pitch("a"), tableStatus: "typical_hours" }).map((r) => r.text)).toEqual(["Pitched by your crew", "Typical hours only · table not checked"]);
    expect(pitchReasons(pitch("a")).map((r) => r.text)).toEqual(["Pitched by your crew"]);
  });
  it("histogram counts who is free per half hour", () => {
    const list = { answers: [{ userId: "1", answer: "works" as const, ranges: [] }, { userId: "2", answer: "other_time" as const, ranges: [{ start: isoAt(DAY, 21 * 60), end: isoAt(DAY, 22 * 60) }] }, { userId: "3", answer: "cant" as const, ranges: [] }], options: [] };
    const h = histogram(list, win, DAY, 19 * 60, 23 * 60);
    expect(h.map((x) => Math.round(x * 3))).toEqual([0, 1, 1, 1, 2, 2, 0, 0]);
  });
});

describe("alone and bring it back (F19, F17)", () => {
  const m = (userId: string, state: "in" | "out" | "invited", joinApproved = true) => ({ userId, state, joinApproved });
  it("the organiser is alone when nobody else is let in and not out", () => {
    expect(organiserAlone({ organiserId: "o", members: [m("o", "in")] } as never)).toBe(true);
    expect(organiserAlone({ organiserId: "o", members: [m("o", "in"), m("f", "out"), m("g", "in", false)] } as never)).toBe(true);
    expect(organiserAlone({ organiserId: "o", members: [m("o", "in"), m("f", "invited")] } as never)).toBe(false);
  });
  it("nobody has answered while every other invite is still open", () => {
    const quiet = { ...m("f", "invited"), answered: false };
    expect(nobodyAnswered({ organiserId: "o", members: [m("o", "in"), quiet, m("g", "out")] } as never)).toBe(true);
    expect(nobodyAnswered({ organiserId: "o", members: [m("o", "in"), quiet, m("g", "in")] } as never)).toBe(false);
    expect(nobodyAnswered({ organiserId: "o", members: [m("o", "in"), { ...quiet, answered: true }] } as never)).toBe(false);
  });
  it("only the organiser, only a called-off plan, only before its time", () => {
    const now = Date.parse(win.start) - 3600_000;
    const p = { status: "cancelled" as const, myRole: "organiser" as const, agreedWindow: null, proposedWindow: win };
    expect(canBringBack(p, now)).toBe(true);
    expect(canBringBack({ ...p, myRole: "member" }, now)).toBe(false);
    expect(canBringBack({ ...p, status: "expired" }, now)).toBe(false);
    expect(canBringBack(p, Date.parse(win.start))).toBe(false);
  });
});
