/** An "I decide" plan whose event was called off: the guest's page and the link preview say so. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { iDecideMessage, type GuestIDecide } from "@tonightly/contracts";
import { IDecideView, type IDecideCardData } from "../_components/guest/IDecideGuest";
import { isGuestCard } from "../_lib/guest/contract";
import { askedBy, shareText } from "../_og/i-decide-text";

const facts = (over: Partial<GuestIDecide> = {}): GuestIDecide => ({
  phase: "asking", rev: 1, place: { name: "Sunrise yoga", area: "Karura", kind: "event" }, start: "2026-12-25T03:30:00Z", end: "2026-12-25T05:30:00Z", timeZone: "Africa/Nairobi",
  timeFixed: true, wallpaper: "night-dinner", inCount: 2, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null, calledOff: true, ...over,
});
const card = (over: Partial<GuestIDecide> = {}): IDecideCardData => ({
  planId: "p", status: "voting", mode: "simple", shape: "pick_place", title: "Event", area: "Karura", date: "2026-12-25", window: null, cutoff: null, organiser: "Amani", inCount: 2,
  options: [], winner: null, you: { firstName: "Baraka", state: "in" }, names: ["Amani", "Baraka"], plusGuests: 0, iDecide: facts(over),
});
const nothing = () => undefined;
const html = (c: IDecideCardData) => renderToStaticMarkup(<IDecideView card={c} busy={false} error={null} notice={null} name="" form={{ open: "no", day: "2026-12-25", time: "06:30", query: "", spots: null, text: "" }}
  code="ASKGROUP1" onCard={nothing} onWords={nothing} onDeleteWords={nothing} onAnswer={nothing} onForm={nothing} onFind={nothing} onSuggest={nothing} onName={nothing} onSaveName={nothing} />);
const words = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("an event that was called off", () => {
  it.each(["asking", "on"] as const)("is said on the guest's page while %s, with nothing to answer", (phase) => {
    const c = card({ phase });
    expect(isGuestCard(c)).toBe(true);
    const page = html(c);
    expect(words(page)).toContain("This event was called off: Sunrise yoga at 6:30am");
    expect(words(page)).not.toMatch(/It's on|Who wants to go|Are you in|Can you make it|is asking|Suggest/);
    expect(page).not.toMatch(/<button/);
  });
  it("is said by the link preview and by the message to send", () => {
    for (const phase of ["asking", "on"] as const) {
      const f = facts({ phase });
      expect(shareText(f)).toEqual({ title: "This event was called off: Sunrise yoga at 6:30am", description: "Fri 25 Dec." });
      expect(askedBy(f, "Amani")).toBeNull();
      for (const how of ["ask", "on", "changed", "back"] as const) {
        expect(iDecideMessage(f, "http://x.test/p/A", how)).toBe("This event was called off: Sunrise yoga, Fri 25 Dec, 6:30am. http://x.test/p/A");
      }
    }
  });
});
