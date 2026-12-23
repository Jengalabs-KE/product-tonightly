import { fakePhone } from "@tonightly/fixtures";
import { describe, expect, it } from "vitest";
import { screenFor } from "../analytics";
import { pathFromLink, PLAN_SECTIONS, readTap, safeSystemPath } from "../links";
import { formatPhone, normalisePhone } from "../phone";

const ID = "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f";

describe("phone numbers", () => {
  // Only the fixtures' fake range (+254 000 ...), never a number that could be someone's.
  it("reads the ways Kenyans type a number", () => {
    expect(normalisePhone("0000 100 002")).toBe("+254000100002");
    expect(normalisePhone("000100002")).toBe("+254000100002");
    expect(normalisePhone("254000100002")).toBe("+254000100002");
    expect(normalisePhone("+254 000-100-002")).toBe("+254000100002");
    expect(normalisePhone("(0000) 100 002")).toBe("+254000100002");
  });

  it("keeps the fake fixture range intact", () => {
    const p = fakePhone("person", 2);
    expect(normalisePhone(p)).toBe(p);
    expect(normalisePhone(p.slice(4))).toBe(p);
  });

  it("refuses what is not a number", () => {
    for (const bad of ["", "00001", "hello", "0000 100 002 9", "+12", "0000;100002", "+2540001000029999"]) expect(normalisePhone(bad)).toBeNull();
  });

  it("shows a number back in groups", () => {
    expect(formatPhone("+254000100002")).toBe("+254 000 100 002");
    expect(formatPhone("+4400000000")).toBe("+4400000000");
  });
});

describe("deep links (B24's list)", () => {
  it("opens every plan section", () => {
    expect(pathFromLink(`tonightly://plan/${ID}`)).toBe(`/plan/${ID}`);
    for (const s of PLAN_SECTIONS) expect(pathFromLink(`tonightly://plan/${ID}/${s}`)).toBe(`/plan/${ID}/${s}`);
    expect(PLAN_SECTIONS).toEqual(["vote", "pitch", "members", "result", "directions", "booking", "square-up", "home-safe", "take"]);
  });

  it("opens a plan's own link, and a sent update, from our site alone (plan/25)", () => {
    const site = "http://127.0.0.1:5180";
    expect(pathFromLink(`${site}/p/Abc_-123xy`)).toBe("/p/Abc_-123xy");
    expect(pathFromLink(`${site}/p/Abc_-123xy/u/12`)).toBe("/p/Abc_-123xy");
    expect(pathFromLink("tonightly://p/Abc_-123xy")).toBe("/p/Abc_-123xy");
    for (const bad of ["https://elsewhere.example/p/Abc_-123xy", `${site}.example/p/Abc_-123xy`, `${site}/p/short`, `${site}/p/Abc_-123xy/u/x`, `${site}/p/Abc_-123xy/more`, `${site}/admin`]) expect(pathFromLink(bad), bad).toBeNull();
  });

  it("opens crews, places, events, Explore, Tonight and sign-in", () => {
    expect(pathFromLink(`tonightly://crew/${ID}/new-plan`)).toBe(`/crew/${ID}/new-plan`);
    expect(pathFromLink(`tonightly://place/${ID}`)).toBe(`/place/${ID}`);
    expect(pathFromLink(`tonightly://event/${ID.toUpperCase()}`)).toBe(`/event/${ID}`);
    expect(pathFromLink("tonightly://explore")).toBe("/explore");
    expect(pathFromLink("tonightly://tonight?from=push#x")).toBe("/tonight");
    expect(pathFromLink("tonightly://sign-in")).toBe("/sign-in");
    expect(pathFromLink(`/plan/${ID}/vote`)).toBe(`/plan/${ID}/vote`);
  });

  it("refuses anything else", () => {
    for (const bad of [
      "https://evil.example/plan/1",
      `tonightly://plan/${ID}/admin`,
      "tonightly://plan/not-an-id",
      `tonightly://plan/${ID}/../../settings`,
      "tonightly://settings",
      "tonightly://(dev)/kit",
      "javascript:alert(1)",
      42,
      null,
      `tonightly://place/${ID}${"x".repeat(400)}`,
    ]) expect(pathFromLink(bad)).toBeNull();
  });

  it("sends an unknown system path to Tonight and leaves a plain launch alone", () => {
    expect(safeSystemPath("/")).toBe("/");
    expect(safeSystemPath("tonightly://")).toBe("/");
    expect(safeSystemPath("tonightly:///")).toBe("/");
    expect(safeSystemPath("")).toBe("/");
    expect(safeSystemPath("tonightly://somewhere-else")).toBe("/tonight");
    expect(safeSystemPath(`tonightly://plan/${ID}/vote`)).toBe(`/plan/${ID}/vote`);
    // Path form and the empty-host form are links too, not a bare launch.
    expect(safeSystemPath(`/plan/${ID}/vote`)).toBe(`/plan/${ID}/vote`);
    expect(safeSystemPath(`tonightly:///plan/${ID}`)).toBe(`/plan/${ID}`);
    expect(safeSystemPath("/tonight")).toBe("/tonight");
    expect(safeSystemPath("/sign-in")).toBe("/sign-in");
    expect(safeSystemPath("tonightly:///?utm=x")).toBe("/");
  });

  it("reads a tapped notification's link and ID, and nothing else", () => {
    expect(readTap({ url: `tonightly://plan/${ID}/vote`, notificationId: ID, type: "plan_vote" })).toEqual({ path: `/plan/${ID}/vote`, notificationId: ID });
    expect(readTap({ url: "https://x.example", notificationId: "nope" })).toEqual({ path: null, notificationId: null });
    expect(readTap(undefined)).toEqual({ path: null, notificationId: null });
  });
});

describe("screen names for track()", () => {
  it("names screens from the tracking plan, never with IDs", () => {
    expect(screenFor("/first-open")).toBe("first_open");
    expect(screenFor("/code")).toBe("sign_in");
    expect(screenFor("/needs")).toBe("onboarding/allergies");
    expect(screenFor("/sign-in")).toBe("sign_in");
    expect(screenFor("/taste")).toBe("onboarding/taste");
    expect(screenFor(`/plan/${ID}/vote`)).toBe("plan/vote");
    expect(screenFor(`/plan/${ID}`)).toBe("plan");
    expect(screenFor("/plans")).toBe("crews");
    expect(screenFor("/unknown")).toBeUndefined();
  });
});
