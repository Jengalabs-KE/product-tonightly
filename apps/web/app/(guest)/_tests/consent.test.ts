import { describe, expect, it } from "vitest";
import { reminderAnswer, remindersConsent, REMINDERS_WORDING } from "../_components/SignIn";

describe("WhatsApp reminders consent (C-WAR v1)", () => {
  it("uses the legal wording and version", () => {
    expect(REMINDERS_WORDING).toContain("Only messages about your plans and bookings. Reply STOP to end them.");
    expect(remindersConsent(true)).toEqual({ type: "whatsapp_reminders", granted: true, wordingVersion: "c-war-1", surface: "web" });
  });
  it("records yes when ticked, and no only for a new account", () => {
    expect(reminderAnswer({ remindersConsent: true, isNewAccount: false })).toBe(true);
    expect(reminderAnswer({ remindersConsent: false, isNewAccount: true })).toBe(false);
    // An unticked box never withdraws an earlier yes from the app.
    expect(reminderAnswer({ remindersConsent: false, isNewAccount: false })).toBeNull();
  });
});
