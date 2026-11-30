import { describe, expect, it } from "vitest";
import { checkEvent } from "../src/validate.js";

const now = new Date("2027-02-05T12:00:00Z");
const ok = {
  id: "0d9a3c56-6a43-4b8e-9d7c-1f2a3b4c5d6e",
  name: "vote_cast",
  occurred_at: "2027-02-05T11:59:00Z",
  platform: "ios",
  properties: { value: "love", via: "swipe" },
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
    [{ ...ok, properties: { value: "hate" } }, "bad_property"],
    [{ ...ok, properties: { via: "swipe" } }, "missing_property"],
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

  it("slug properties cannot hold a sentence, a number or an email", () => {
    const e = { ...ok, name: "plan_created", properties: { occasion: "birthday" } };
    expect(checkEvent(e, now)).toBeNull();
    for (const bad of ["Amani's birthday", "0712345678", "a@b.test", "x".repeat(40)]) {
      expect(checkEvent({ ...e, properties: { occasion: bad } }, now)).toBe("bad_property");
    }
  });
});
