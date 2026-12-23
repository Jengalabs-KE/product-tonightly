// Each state of the plan pages draws, reads right, and keeps the look's rules: one filled button a
// view, a name on every control, no colour of its own (so light and dark both come from the theme).
import { describe, expect, it } from "vitest";
import { routes } from "@tonightly/contracts";
import { block, draw, inner, tags, text, VIEWS } from "./views";
import { makeAvailability, makeData, makeHits, makeMessages, makePlace, makePlan, makeResult, makeSummaries } from "./world";

const names = Object.keys(VIEWS);
const classOf = (tag: string) => (/class="([^"]*)"/.exec(tag)?.[1] ?? "").split(/\s+/);
const filled = (html: string) => [...tags(html, "button"), ...tags(html, "a")].filter((t) => { const c = classOf(t); return c.includes("btn") && !c.includes("tinted") && !c.includes("plain"); });
/** The page without its sheet, and the sheet on its own: a sheet covers the page, so it is its own view. */
function parts(html: string): { page: string; sheet: string | null } {
  const sheet = block(html, /<div class="sheet-wrap[^"]*"/);
  return { page: sheet ? html.replace(sheet, "") : html, sheet };
}

describe("the made-up data is what the API would send", () => {
  it("parses with the routes' own schemas", () => {
    expect(() => routes.getPlan.response.parse({ plan: makePlan() })).not.toThrow();
    expect(() => routes.listPlans.response.parse({ plans: makeSummaries() })).not.toThrow();
    expect(() => routes.listPitches.response.parse({ pitches: makeData().pitches })).not.toThrow();
    expect(() => routes.getResult.response.parse({ result: makeResult() })).not.toThrow();
    expect(() => routes.getPlace.response.parse({ place: makePlace() })).not.toThrow();
    expect(() => routes.searchPlaces.response.parse({ places: makeHits() })).not.toThrow();
    expect(() => routes.listMessages.response.parse({ messages: makeMessages() })).not.toThrow();
    expect(() => routes.listAvailability.response.parse(makeAvailability())).not.toThrow();
  });
});

describe.each(["light", "dark"] as const)("each view draws in %s", (theme) => {
  it.each(names)("%s", (name) => {
    // The theme is the page's <html data-theme>; the plans layout wraps the view in the kit's root.
    const doc = `<html data-theme="${theme}"><body>${draw(name)}</body></html>`;
    expect(doc).toMatch(/<html data-theme="(light|dark)"><body><div class="plw-theme" style="[^"]*"><div class="p2 p2-system plw-root">/);
    const view = inner(doc);
    // Something a person can read, or (while loading) something a screen reader says.
    expect(text(view).length > 10 || /role="progressbar" aria-label="Loading[^"]*"/.test(view)).toBe(true);
    // No colour of its own: nothing in the view can stay light on a dark page or dark on a light one.
    // (The old kit's swipe card still draws its own picture; it is listed for the kit in the hand-over.)
    const own = view.replace(/<svg[\s\S]*?<\/svg>/g, "");
    expect(own).not.toMatch(/(?:style|fill|stroke|color)="[^"]*#[0-9a-fA-F]{3,8}\b/);
    expect(own).not.toMatch(/style="[^"]*(?:color|background)\s*:/);
    expect(own).not.toMatch(/rgba?\(/);
    // The old kit's own buttons, fields, chips, notes and sheets are gone from the plan pages.
    expect(view).not.toMatch(/class="[^"]*\btn-(btn|field|chip|notice|sheet|toggle|seg|empty|error)\b/);
    // The same markup serves both themes, so one picture of it is kept.
    if (theme === "light") expect(view).toMatchSnapshot();
  });
});

describe("one filled button per view", () => {
  it.each(names)("%s", (name) => {
    const { page, sheet } = parts(inner(draw(name)));
    expect(filled(page).length).toBeLessThanOrEqual(1);
    if (sheet) expect(filled(sheet).length).toBeLessThanOrEqual(1);
  });

  it.each([
    ["plans-list", "Start a plan"],
    ["plans-empty", "Start a plan"],
    ["new-plan", "Start the plan"],
    ["plan-voting", "Lock it now"],
    ["plan-voting-member", "Pitch a spot"],
    ["plan-no-pitches", "Pitch a spot"],
    ["plan-itson", "Book the table"],
    ["plan-itson-member", "Square up"],
    ["plan-itson-confirm", "Book the table"],
    ["booking-start", "Message them on your WhatsApp"],
    ["booking-opened", "I sent the message"],
    ["booking-no-number", "Copy the message"],
    ["plan-no-winner", "Open voting again"],
    ["plan-cancelled", "Bring it back"],
    ["plan-alone-no-pitches", "Pitch a spot"],
    ["plan-alone", "Lock it now"],
    ["square-up", "Work it out"],
  ])("%s: the filled one is %s", (name, label) => {
    const { page } = parts(inner(draw(name)));
    const one = filled(page);
    expect(one).toHaveLength(1);
    const el = block(page, new RegExp(one[0]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    expect(text(el ?? "")).toContain(label);
  });

  it.each([["plan-pitch-search", "Search"], ["plan-leave", "Leave"], ["plan-call-off", "Call it off"]])("%s: the sheet's filled one is %s", (name, label) => {
    const { sheet } = parts(inner(draw(name)));
    expect(sheet).not.toBeNull();
    const one = filled(sheet!);
    expect(one).toHaveLength(1);
    expect(text(block(sheet!, new RegExp(one[0]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))) ?? "")).toBe(label);
  });
});

describe("every control has a name", () => {
  it.each(names)("%s", (name) => {
    const view = inner(draw(name));
    for (const tag of ["button", "a"]) {
      for (const m of view.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, "g"))) {
        if (!text(m[2]!)) expect(m[1], `a ${tag} with no words needs aria-label`).toMatch(/aria-label="[^"]+"/);
      }
    }
    // Every field has a label that points at it.
    for (const m of view.matchAll(/<(?:input|select)\b[^>]*>/g)) {
      const id = /\bid="([^"]+)"/.exec(m[0])?.[1];
      const labelled = /aria-label="[^"]+"/.test(m[0]) || (!!id && view.includes(`for="${id}"`));
      expect(labelled, `no label for ${m[0]}`).toBe(true);
    }
    // Outside links open a new tab and do not hand over the opener.
    for (const m of view.matchAll(/<a [^>]*href="https?:\/\/[^"]*"[^>]*>/g)) expect(m[0]).toContain('rel="noopener noreferrer"');
  });
});

describe("each state says the right thing", () => {
  const words = (name: string) => text(inner(draw(name)));
  it("Plans list with plans", () => {
    const t = words("plans-list");
    for (const w of ["Plans", "On now", "Saturday dinner", "Voting", "Sunday drinks", "It's on", "Past plans", "Otieno's birthday", "Done", "Called off", "Got a code?"]) expect(t).toContain(w);
    expect(t).toContain("3 people · You're organising");
  });
  it("Plans list, empty, loading, failed and asked to join", () => {
    expect(words("plans-empty")).toContain("Got a code?");
    expect(words("plans-empty")).not.toContain("Past plans");
    expect(draw("plans-loading")).toContain('aria-label="Loading your plans"');
    expect(draw("plans-failed")).toContain('role="alert"');
    expect(words("plans-asked")).toContain("Asked to join. The organiser lets people in one by one; the plan shows up here once they do.");
  });
  it("New plan", () => {
    const t = words("new-plan");
    for (const w of ["New plan", "Pick a time, add your places, then your crew picks one.", "What for?", "Dinner", "Which day?", "Tonight", "Tomorrow", "Another day", "Name it (optional)", "Friday crew (6)", "Ask me before someone joins", "When voting closes", "How do we decide?", "Simply decide", "More options", "Vote together", "Start the plan"]) expect(t).toContain(w);
    expect(words("new-plan-from-place")).toContain("Starting with Saffron Yard as the first pitch. You can add 2 more.");
  });
  it("the plan page, voting", () => {
    const t = words("plan-voting");
    for (const w of ["You're organising · Dinner", "Saturday dinner", "2 coming · 1 maybe · 2 of 3 answered the time", "Your plan is ready. Share the link so the crew can pitch and vote.", "Invite your crew", "Share on WhatsApp", "Does the time work?", "Works for me", "Just for you: budget and no-gos", "Pitch and vote", "2 pitches left", "Saffron Yard", "Blue Door Bar", "Your pitch", "Tilly's pick", "Over one person's budget", "Ready to decide?", "2 people have voted.", "Lock it now", "When voting closes", "Plan chat", "Call the plan off", "Leave this plan"]) expect(t).toContain(w);
  });
  it("the plan page, deciding", () => {
    const html = draw("plan-deciding");
    expect(text(html)).toContain("Deciding… Counting votes and checking it fits everyone.");
    expect(html).toContain('aria-busy="true"');
    expect(text(html)).not.toContain("Lock it now");
  });
  it("the plan page, It's on", () => {
    const t = words("plan-itson");
    for (const w of ["It's on", "Saffron Yard", "2 coming · 1 maybe", "Saffron Yard won: most of you are in and it fits everyone.", "Most people are in", "It fits everyone's budget", "The plan for the night", "Where", "12 Riverside Lane, Westlands", "Who", "Amani, Wanjiru · 1 maybe", "Directions", "Square up", "Book the table", "Plansy has not messaged them.", "Runners-up", "Blue Door Bar"]) expect(t).toContain(w);
    // The booking page is the one way to book: no second way here that records nothing.
    expect(draw("plan-itson")).not.toMatch(/wa\.me|href="tel:/);
    expect(t).not.toContain("Lock it now");
    const m = words("plan-itson-member");
    expect(m).toContain("It was a tie, so we flipped a coin.");
    expect(m).toContain("Not everyone voted, so the organiser is confirming this choice.");
    expect(m).not.toContain("Book the table");
    expect(m).not.toContain("Pick the other one");
    const c = words("plan-itson-confirm");
    expect(c).toContain("Pick the other one");
    expect(c).toContain("Not everyone voted before the deadline. Happy with this choice?");
    expect(c).toContain("Confirm it");
  });
  it("the plan page, no winner, cancelled, missing and error", () => {
    expect(words("plan-no-winner")).toContain("No winner this time");
    expect(words("plan-no-winner")).toContain("Nothing on the list fits everyone's budget. Pitch a cheaper spot and vote again.");
    const off = words("plan-cancelled");
    expect(off).toContain("This plan was called off.");
    expect(off).not.toContain("Pitch and vote");
    expect(off).not.toContain("Leave this plan");
    expect(words("plan-missing")).toContain("We can't find that plan It may have ended, or you're not in it. Ask the organiser for the link. Your plans");
    expect(draw("plan-error")).toContain('role="alert"');
    expect(draw("plan-loading")).toContain('aria-label="Loading the plan"');
  });
  it("called off: Undo first, then Bring it back, for the organiser only and before its time (F17)", () => {
    const off = words("plan-cancelled");
    expect(off).toContain("Called it off by mistake?");
    expect(off).toContain("A cancelled booking stays cancelled.");
    const undo = words("plan-cancelled-undo");
    expect(undo).toContain("You called the plan off. Everyone in it was told. Undo");
    expect(undo).not.toContain("Bring it back");
    for (const [v, line] of [["plan-cancelled-member", "The organiser called this plan off."], ["plan-cancelled-past", "This plan was called off."]] as const) {
      expect(words(v)).toContain(line);
      expect(words(v)).not.toContain("Bring it back");
      expect(words(v)).not.toContain("Undo");
    }
    const back = words("plan-restored-booked");
    expect(back).toContain("It's back on, decided but not booked. The venue booking stays cancelled: book again if you still want the table.");
    expect(back).toContain("It's on");
    expect(words("plan-call-off")).toContain("You can undo it for a few seconds, or bring it back later, before it starts.");
  });
  it("the organiser alone: told what to do, and can lock without quorum (F19)", () => {
    const none = words("plan-alone-no-pitches");
    expect(none).toContain("It's just you so far Add a place, then lock it. Or invite friends to pitch and vote.");
    expect(none).not.toContain("Lock it now");
    const some = words("plan-alone");
    expect(some).toContain("It's just you so far, so you can lock it whenever you're ready.");
    expect(some).toContain("Lock it now");
    // With friends in, the usual line.
    expect(words("plan-voting")).toContain("You can lock it now once enough people have voted.");
    expect(words("plan-no-pitches")).not.toContain("It's just you so far");
  });
  it("invites nobody answered: the organiser is told they can lock; once the time is up too", () => {
    expect(words("plan-unanswered")).toContain("Nobody has answered yet, so you can lock it whenever you're ready.");
    const none = words("plan-unanswered-no-pitches");
    expect(none).toContain("Nobody has answered yet Add a place, then lock it.");
    expect(none).not.toContain("Lock it now");
    expect(words("plan-time-up")).toContain("The time to vote is over. Lock it when you're ready");
  });
  it("pitches: the list, the empty list, swipe and the search sheet", () => {
    const html = inner(draw("plan-voting-member"));
    expect(html.match(/<li class="c-pitch">/g)).toHaveLength(3);
    expect(words("plan-no-pitches")).toContain("3 pitches left");
    expect(inner(draw("plan-no-pitches"))).not.toContain("c-pitch");
    expect(words("plan-swipe")).toContain("3 left to vote on");
    const sheet = block(inner(draw("plan-pitch-search")), /<div [^>]*role="dialog"/)!;
    for (const w of ["Pitch a spot", "Search", "Add a note (optional)", "Pitched Mango Tree Kitchen. 1 left.", "Saffron Yard", "Already pitched", "Mango Tree Kitchen"]) expect(text(sheet)).toContain(w);
  });
  it("Simply decide: friends are told only what the plan lets them do", () => {
    const shared = (name: string) => decodeURIComponent(/href="https:\/\/wa\.me\/\?text=([^"]*)"/.exec(draw(name))![1]!);
    expect(shared("plan-simple-made")).toContain("Pick the place that works for you: ");
    expect(shared("plan-simple-made")).not.toMatch(/pitch|vote/i);
    expect(shared("plan-voting")).toContain("Pitch a spot and vote: ");

    const organiser = words("plan-simple-made");
    expect(organiser).toContain("Your plan is ready. Share the link so the crew can pick a place.");
    expect(organiser).toContain("3 pitches left You can add up to 3.");
    expect(organiser).not.toContain("Everyone gets");
    expect(words("plan-no-pitches")).toContain("Everyone gets 3.");

    const friend = words("plan-simple-member-no-places");
    expect(friend).toContain("No places yet. The organiser adds them.");
    for (const w of ["Pitch a spot", "Pitch the first spot", "pitches left", "Everyone gets", "One tap"]) expect(friend).not.toContain(w);

    const alone = words("plan-simple-alone-time-up");
    expect(alone).toContain("Add a place, then lock it. Or invite friends to pick.");
  });
  it("chat", () => {
    const chat = block(inner(draw("plan-voting")), /<div class="plw-chat"/)!;
    expect(chat).toContain('aria-live="polite"');
    const t = text(chat);
    for (const w of ["Plansy · ", "Wanjiru · ", "Saffron Yard has the best nyama choma.", "You · ", "I'm in. 7pm works.", "Tilly · "]) expect(t).toContain(w);
    expect(chat.match(/class="plw-msg plw-msg-me"/g)).toHaveLength(1);
    expect(words("plan-voting")).toContain("Send");
    // Called off: you can read the chat, not write in it.
    expect(inner(draw("plan-cancelled"))).not.toContain("Message the crew");
  });
  it("Square up, before and after Work it out", () => {
    const before = words("square-up");
    for (const w of ["← Saturday dinner", "Square up", "Everyone pays Amani from their own M-Pesa. Plansy never touches the money.", "The bill", "Bill total (KSh)", "Tip", "No tip", "10%", "Split evenly", "Some pay a set amount", "Who's paying", "Amani (organiser)", "Wanjiru", "Otieno", "Work it out"]) expect(before).toContain(w);
    expect(before).not.toContain("Each person's share");
    const after = words("square-up-shares");
    expect(after).toContain("Each person's share Bill KSh 3,000 + tip KSh 300 = KSh 3,300");
    expect(after).toContain("Shares are whole shillings and add up to the total. Pay Amani from your own M-Pesa.");
    expect(draw("square-up-custom")).toContain("Set amount for Wanjiru (optional)");
    expect(words("square-up-problem")).toContain("Enter the bill total in shillings.");
    expect(draw("square-up-loading")).toContain('aria-label="Loading"');
  });
});

// pfgaps: the booking page (/plans/<id>/booking) must be reachable from the plan page.
describe("the plan page links the booking page", () => {
  const href = () => `href="/plans/${makePlan().id}/booking"`;
  it("leads the organiser of a decided plan there to book", () => {
    const html = draw("plan-itson");
    expect(html).toContain(href());
    expect(text(html)).toContain("Book the table");
  });
  it("offers a member nothing before there is a booking", () => {
    expect(draw("plan-itson-member")).not.toContain(href());
  });
  it.each(["plan-itson-booking", "plan-itson-booked"])("lets the organiser see the booking: %s", (view) => {
    const html = draw(view);
    expect(html).toContain(href());
    expect(text(html)).toContain("See the booking");
  });
});

describe("vote totals follow the one rule", () => {
  it("wait for your own vote", () => {
    expect(draw("plan-voting-unvoted")).not.toContain("plw-tally");
  });
  it("show once you have voted", () => {
    expect(draw("plan-voting")).toContain("plw-tally");
  });
});
