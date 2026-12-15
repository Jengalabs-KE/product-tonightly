// pb6 web: Privacy and consents. Turning one off asks first and records the withdrawal against the words that were
// agreed to; turning contacts or location on shows the words and records only a Yes; health facts on goes through the
// food-needs form with nothing ticked and its own tick.
import { describe, expect, it } from "vitest";
import { CONSENT_ROWS, OFF, latestConsents, onAnswer, tapConsent, withdrawalBody } from "../me/consentFlow";

const row = (type: string, granted: boolean, at: string, wordingVersion = "v") => ({ type, granted, at, wordingVersion });

describe("consent state", () => {
  it("the newest answer per type wins", () => {
    const m = latestConsents([row("contacts", true, "2026-12-01T10:00:00Z"), row("contacts", false, "2026-12-02T10:00:00Z"), row("location", true, "2026-12-01T10:00:00Z")]);
    expect(m.get("contacts")?.granted).toBe(false);
    expect(m.get("location")?.granted).toBe(true);
    expect(m.get("sensitive_profile")).toBeUndefined();
  });

  it("shows contacts, location and health facts, in that order", () => {
    expect(CONSENT_ROWS.map((r) => r.title)).toEqual(["Contacts", "Location", "Health facts"]);
  });
});

describe("what a tap does", () => {
  it("on: asks before turning off; off: shows the consent words, or the food form for health facts", () => {
    expect(tapConsent("contacts", true)).toBe("confirm-off");
    expect(tapConsent("sensitive_profile", true)).toBe("confirm-off");
    expect(tapConsent("contacts", false)).toBe("ask");
    expect(tapConsent("location", false)).toBe("ask");
    expect(tapConsent("sensitive_profile", false)).toBe("food");
  });

  it("a withdrawal is recorded against the version that was agreed to", () => {
    const m = latestConsents([row("sensitive_profile", true, "2026-12-01T10:00:00Z", "c-sen-1")]);
    expect(withdrawalBody("sensitive_profile", m)).toEqual({ type: "sensitive_profile", granted: false, wordingVersion: "c-sen-1", surface: "web.privacy" });
    // With no row on record, the current words' version.
    expect(withdrawalBody("location", new Map()).wordingVersion).toBe("c-loc-1");
  });

  it("only a Yes is recorded; a No records nothing", () => {
    expect(onAnswer("contacts", true)).toEqual({ type: "contacts", granted: true, wordingVersion: "c-con-1", surface: "web.privacy" });
    expect(onAnswer("location", false)).toBeNull();
  });

  it("the turn-off words say what is deleted", () => {
    expect(OFF.contacts.body).toMatch(/deletes your matches/);
    expect(OFF.sensitive_profile.button).toBe("Turn off and delete");
    expect(OFF.location.done).toMatch(/Distances stop showing/);
  });
});
