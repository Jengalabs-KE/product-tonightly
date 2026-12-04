import { describe, expect, it } from "vitest";
import { checkEvent } from "../src/validate.js";

const now = new Date("2027-02-05T12:00:00Z");
const ok = {
  id: "0d9a3c56-6a43-4b8e-9d7c-1f2a3b4c5d6e",
  name: "swipe",
  occurred_at: "2027-02-05T11:59:00Z",
  platform: "ios",
  properties: { value: "love" },
};

describe("checkEvent", () => {
  it("accepts a good event", () => expect(checkEvent(ok, now)).toBeNull());
  it.each([
    [{ ...ok, id: "nope" }, "bad_id"],
    [{ ...ok, name: "made_up" }, "unknown_event"],
    [{ ...ok, occurred_at: "yesterday" }, "bad_time"],
    [{ ...ok, occurred_at: "2027-01-01T00:00:00Z" }, "too_old"],
    [{ ...ok, occurred_at: "2027-02-07T00:00:00Z" }, "in_future"],
    [{ ...ok, platform: "fax" }, "bad_platform"],
    [{ ...ok, area_id: "Westlands" }, "bad_field"],
    [{ ...ok, screen: "plan/0712345678" }, "bad_field"],
    [{ ...ok, screen: "Plan Vote" }, "bad_field"],
    [{ ...ok, lat: -1.29 }, "bad_shape"],
    [{ ...ok, properties: { value: "love", phone: "+254712345678" } }, "unknown_property"],
    [{ ...ok, properties: { value: "love", constructor: "x" } }, "unknown_property"],
    [{ ...ok, properties: { value: "hate" } }, "bad_property"],
    [{ ...ok, name: "alert_opened", properties: {} }, "missing_property"],
    [{ ...ok, name: "vote_cast", properties: { value: "love" } }, "server_only"],
    [{ ...ok, screen: "profile/9b2e4c1a-7d3f-4e2b-a1c9-5f8e7d6c4b3a" }, "bad_field"],
    [{ ...ok, screen: "u/wanjiru.kamau" }, "bad_field"],
    [{ ...ok, occurred_at: "2027-02-05" }, "bad_time"],
    [{ ...ok, occurred_at: "Fri, 05 Feb 2027 11:59:00 GMT" }, "bad_time"],
    [{ ...ok, properties: [] }, "bad_shape"],
    [null, "bad_shape"],
  ])("refuses %j as %s", (e, why) => expect(checkEvent(e, now)).toBe(why));

  it("int properties are small whole numbers (a phone number does not fit)", () => {
    const e = { ...ok, name: "card_tapped", properties: { position: 254712345678 } };
    expect(checkEvent(e, now)).toBe("bad_property");
    expect(checkEvent({ ...e, properties: { position: 3.5 } }, now)).toBe("bad_property");
    expect(checkEvent({ ...e, properties: { position: -1 } }, now)).toBe("bad_property");
    expect(checkEvent({ ...e, properties: { position: 3 } }, now)).toBeNull();
  });

  it("occasions are words from the New plan screen, nothing typed", () => {
    const e = { ...ok, name: "plan_created", properties: { occasion: "birthday" } };
    expect(checkEvent(e, now, "server")).toBeNull();
    for (const bad of ["Amani's birthday", "wanjiru_kamau_birthday", "0712345678", "a@b.test"]) {
      expect(checkEvent({ ...e, properties: { occasion: bad } }, now, "server")).toBe("bad_property");
    }
  });

  it("the API may send server events; a phone may not", () => {
    const e = { ...ok, name: "plan_locked", properties: { how: "deadline" } };
    expect(checkEvent(e, now)).toBe("server_only");
    expect(checkEvent(e, now, "server")).toBeNull();
  });

  it("a screen from the list is fine", () => expect(checkEvent({ ...ok, screen: "plan/vote" }, now)).toBeNull());
});

// The group loop's pilot events (plan/12 section 10.2, marks B1 to B8).
describe("pilot events", () => {
  const planId = "7b1e0c52-3a4d-4f6e-8a9b-0c1d2e3f4a5b";
  const ev = (name: string, properties: Record<string, unknown>) => ({ ...ok, name, plan_id: planId, properties });

  const serverGood: [string, Record<string, unknown>][] = [
    ["plan_shared", { mode: "simple", shape: "pick_place", create_to_share_ms: 42_000, create_to_share_taps: 6 }],
    ["plan_shared", { mode: "open", shape: "rsvp" }],
    ["first_friend_reply", {}],
    ["guest_joined", { kind: "light" }],
    ["guest_joined", { kind: "named" }],
    ["plan_happened", {}],
    ["plan_expired", {}],
    ["message_sent", { capped: true }],
    ["message_sent", { capped: false }],
  ];
  const clientGood: [string, Record<string, unknown>][] = [
    ["link_opened", {}],
    ["taps_to_in", { taps: 1 }],
    ["organiser_taps_total", { taps: 6 }],
  ];

  it.each(serverGood)("the server may send %s %j", (name, props) => {
    expect(checkEvent(ev(name, props), now, "server")).toBeNull();
  });
  it.each(serverGood)("a phone may not send %s %j", (name, props) => {
    expect(checkEvent(ev(name, props), now, "client")).toBe("server_only");
  });
  it.each(clientGood)("a phone may send %s %j", (name, props) => {
    expect(checkEvent(ev(name, props), now, "client")).toBeNull();
    expect(checkEvent(ev(name, props), now, "server")).toBeNull();
  });

  it.each([
    ["plan_shared", { mode: "simple" }, "missing_property"],
    ["plan_shared", { shape: "rsvp" }, "missing_property"],
    ["plan_shared", { mode: "Wanjiru's plan", shape: "rsvp" }, "bad_property"],
    ["plan_shared", { mode: "simple", shape: "pick_everything" }, "bad_property"],
    ["plan_shared", { mode: "simple", shape: "rsvp", create_to_share_ms: -1 }, "bad_property"],
    ["plan_shared", { mode: "simple", shape: "rsvp", create_to_share_ms: 12.5 }, "bad_property"],
    ["plan_shared", { mode: "simple", shape: "rsvp", create_to_share_taps: "six" }, "bad_property"],
    ["plan_shared", { mode: "simple", shape: "rsvp", title: "Dinner at Amani's" }, "unknown_property"],
    ["plan_shared", { mode: "simple", shape: "rsvp", plan_id: planId }, "unknown_property"],
    ["first_friend_reply", { name: "Amani" }, "unknown_property"],
    ["first_friend_reply", { friend_id: planId }, "unknown_property"],
    ["guest_joined", {}, "missing_property"],
    ["guest_joined", { kind: "Amani" }, "bad_property"],
    ["guest_joined", { kind: "member" }, "bad_property"],
    ["guest_joined", { kind: "light", phone: "+254712345678" }, "unknown_property"],
    ["plan_happened", { place: "Nyama Choma Hut" }, "unknown_property"],
    ["plan_expired", { reason: "no replies" }, "unknown_property"],
    ["message_sent", {}, "missing_property"],
    ["message_sent", { capped: "yes" }, "bad_property"],
    ["message_sent", { capped: true, text: "Are you in tonight?" }, "unknown_property"],
    ["message_sent", { capped: true, to: "0712345678" }, "unknown_property"],
    ["link_opened", { source: "whatsapp" }, "unknown_property"],
    ["taps_to_in", {}, "missing_property"],
    ["taps_to_in", { taps: 254712345678 }, "bad_property"],
    ["taps_to_in", { taps: 2.5 }, "bad_property"],
    ["taps_to_in", { taps: 1, name: "Amani" }, "unknown_property"],
    ["organiser_taps_total", {}, "missing_property"],
    ["organiser_taps_total", { taps: -3 }, "bad_property"],
    ["organiser_taps_total", { taps: 6, steps: 4 }, "unknown_property"],
  ])("refuses %s %j as %s", (name, props, why) => {
    expect(checkEvent(ev(name, props), now, "server")).toBe(why);
  });

  it("a milliseconds count over the int limit is refused whole, so the sender must cap it", () => {
    const e = (ms: number) => ev("plan_shared", { mode: "simple", shape: "rsvp", create_to_share_ms: ms });
    expect(checkEvent(e(999_999), now, "server")).toBeNull();
    expect(checkEvent(e(1_000_000), now, "server")).toBeNull();
    expect(checkEvent(e(1_000_001), now, "server")).toBe("bad_property");
  });

  it("plan_locked takes every lock reason of the group loop and still the four old words", () => {
    const oldWords = ["all_voted", "deadline", "organiser", "extension"];
    const newWords = ["early_agree", "default_pick", "organiser_pick", "concierge_pick", "outside", "repick_swap",
      "repick_vote"];
    for (const how of [...oldWords, ...newWords]) {
      expect(checkEvent(ev("plan_locked", { how }), now, "server"), how).toBeNull();
    }
    for (const how of ["", "early agree", "Early_Agree", "repick", "tilly_pick", "0712345678"]) {
      expect(checkEvent(ev("plan_locked", { how }), now, "server"), how).toBe("bad_property");
    }
    expect(checkEvent(ev("plan_locked", {}), now, "server")).toBe("missing_property");
    expect(checkEvent(ev("plan_locked", { how: "early_agree", tilly_pick_won: false }), now, "server")).toBeNull();
  });

  it("the old web_guest_joined event stays", () => {
    expect(checkEvent(ev("web_guest_joined", {}), now, "server")).toBeNull();
  });

  it("a plan ID rides on the event, and a made-up one is refused", () => {
    const good = ev("first_friend_reply", {});
    expect(checkEvent(good, now, "server")).toBeNull();
    expect(checkEvent({ ...good, plan_id: "the-plan" }, now, "server")).toBe("bad_field");
  });
});
