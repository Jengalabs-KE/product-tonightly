// pb6 web: Privacy and consents. Turning one off asks first and records the withdrawal against the words that were
// agreed to; turning contacts or location on shows the words and records only a Yes; health facts on goes through the
// food-needs form with nothing ticked and its own tick.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { C_AI, CONSENT_ROWS, OFF, latestConsents, onAgainNote, onAnswer, tapConsent, withdrawalBody } from "../me/consentFlow";

const row = (type: string, granted: boolean, at: string, wordingVersion = "v") => ({ type, granted, at, wordingVersion });

describe("consent state", () => {
  it("the newest answer per type wins", () => {
    const m = latestConsents([row("contacts", true, "2026-12-01T10:00:00Z"), row("contacts", false, "2026-12-02T10:00:00Z"), row("location", true, "2026-12-01T10:00:00Z")]);
    expect(m.get("contacts")?.granted).toBe(false);
    expect(m.get("location")?.granted).toBe(true);
    expect(m.get("sensitive_profile")).toBeUndefined();
  });

  it("shows contacts, location, health facts and Tilly, in that order", () => {
    expect(CONSENT_ROWS.map((r) => r.title)).toEqual(["Contacts", "Location", "Health facts", "Tilly, the AI helper"]);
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

describe("Tilly", () => {
  const flat = (t: string) => t.replace(/\*\*/g, "").replace(/\s+/g, " ");
  const legal = flat(readFileSync(new URL("../../../../../docs/legal/07-consent-wording.md", import.meta.url), "utf8"));
  const phone = readFileSync(new URL("../../../../mobile/src/features/ask/aiConsent.ts", import.meta.url), "utf8");
  const phoneList = readFileSync(new URL("../../../../mobile/src/features/settings/consents.ts", import.meta.url), "utf8");

  it("has the words and the version of the legal text and of the phone", () => {
    for (const t of [C_AI.title, C_AI.body, C_AI.yes, C_AI.no, C_AI.ifNo, C_AI.version]) expect(phone).toContain(JSON.stringify(t));
    for (const t of [C_AI.title, C_AI.body, C_AI.yes, C_AI.no, C_AI.ifNo]) expect(legal).toContain(t);
    const row = CONSENT_ROWS.find((r) => r.type === "ai_assistant")!;
    for (const t of [row.title, row.line]) expect(phoneList).toContain(JSON.stringify(t));
  });

  it("a yes is the phone's record; every no is recorded too, also a second one", () => {
    const row = (granted: boolean) => ({ type: "ai_assistant", granted, wordingVersion: "c-ai-1", surface: "web.privacy" });
    expect(tapConsent("ai_assistant", false)).toBe("ask");
    expect(onAnswer("ai_assistant", true)).toEqual(row(true));
    expect(onAnswer("ai_assistant", false)).toEqual(row(false));
    expect(onAnswer("location", false)).toBeNull();
  });
});

describe("on again after a no", () => {
  it("says what must be set again, and where", () => {
    expect(onAgainNote("personalisation", false)).toMatch(/taste profile was deleted.*Interests.*New near you/);
    expect(onAgainNote("notifications", false)).toMatch(/open it again/);
    expect(onAgainNote("whatsapp_reminders", false)).toMatch(/linked again.*START/);
  });

  it("says nothing on a first yes, a yes after a yes, or where all is back", () => {
    expect(onAgainNote("personalisation", undefined)).toBeNull();
    expect(onAgainNote("personalisation", true)).toBeNull();
    expect(onAgainNote("marketing", false)).toBeNull();
  });
});

describe("the line under Privacy and consents on Me", () => {
  it("names Tilly, as the refusal sends people there", () => {
    expect(readFileSync(new URL("../me/Me.tsx", import.meta.url), "utf8")).toMatch(/title="Privacy and consents" subtitle="[^"]*Tilly[^"]*"/);
  });
});
