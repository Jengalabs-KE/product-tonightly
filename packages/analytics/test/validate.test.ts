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
