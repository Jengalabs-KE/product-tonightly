// Everything the end-to-end test of the group plan (src/consumer/e2e/specs/f04-group-plan.spec.ts)
// looks for is still on the page after the re-skin: one case per thing it finds, in its order.
// Also here: what a person keeps private stays out of everyone else's page.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { block, draw, inner, tags, text } from "./views";

const view = (name: string) => inner(draw(name));
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
/** Every element of this kind with its words: `all(html, "button")`. */
const all = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => ({ open: `<${tag}${m[1]}>`, words: text(m[2]!), html: m[0] }));
const buttons = (html: string, name: string | RegExp) => all(html, "button").filter((b) => (typeof name === "string" ? (attr(b.open, "aria-label") ?? b.words) === name : name.test(attr(b.open, "aria-label") ?? b.words)));
const links = (html: string, name: string) => all(html, "a").filter((a) => (attr(a.open, "aria-label") ?? a.words).includes(name));
/** The field a visible or screen-reader label points at (what getByLabel finds). */
function field(html: string, label: string): string | undefined {
  const l = all(html, "label").find((x) => x.words === label);
  const id = l && attr(l.open, "for");
  return id ? [...tags(html, "input"), ...tags(html, "select")].find((t) => attr(t, "id") === id) : undefined;
}
const group = (html: string, label: string) => block(html, new RegExp(`<(?:div|fieldset)[^>]*role="group"[^>]*aria-label="${label}"`)) ?? "";
const heading = (html: string, level: number, name: string) => all(html, `h${level}`).filter((h) => h.words === name);

describe("New plan", () => {
  const html = view("new-plan-from-place");
  it("heading New plan", () => expect(heading(html, 1, "New plan")).toHaveLength(1));
  it("text Starting with <place>", () => expect(text(html)).toContain("Starting with Saffron Yard"));
  it("group Occasion with one pressed button", () => expect(tags(group(html, "Occasion"), "button").filter((b) => attr(b, "aria-pressed") === "true")).toHaveLength(1));
  it("group Day with one pressed button, and a Tomorrow button", () => {
    const day = group(html, "Day");
    expect(tags(day, "button").filter((b) => attr(b, "aria-pressed") === "true")).toHaveLength(1);
    expect(buttons(day, "Tomorrow")).toHaveLength(1);
  });
  it("label Name it (optional)", () => expect(field(html, "Name it (optional)")).toMatch(/^<input /));
  it("button Start the plan submits the form", () => expect(attr(buttons(html, "Start the plan")[0]!.open, "type")).toBe("submit"));
});

describe("the plan page, organiser, voting", () => {
  const html = view("plan-voting");
  it("heading level 1 with the plan's title", () => expect(heading(html, 1, "Saturday dinner")).toHaveLength(1));
  it("text Your plan is ready.", () => expect(text(html)).toContain("Your plan is ready."));
  it("a list item with the pitched place", () => expect(all(html, "li").some((li) => li.words.includes("Saffron Yard"))).toBe(true));
  it("link Share on WhatsApp to wa.me with the /p/ link", () => {
    const wa = links(html, "Share on WhatsApp");
    expect(wa).toHaveLength(1);
    expect(attr(wa[0]!.open, "href")).toMatch(/^https:\/\/wa\.me\/\?text=.*%2Fp%2F/);
  });
  it("label Plan link holds the /p/ link", () => expect(all(html, "code").find((c) => attr(c.open, "aria-label") === "Plan link")?.words).toContain("/p/abc123"));
  it("text Or say the code out loud, and .c-keycode holds six letters", () => {
    expect(text(html)).toMatch(/Or say the code out loud/);
    expect(all(html, "span").find((s) => attr(s.open, "class") === "c-keycode")?.words).toMatch(/^[A-Z]{6}$/);
  });
  it("label New deadline is a select with the choice In 3 hours", () => {
    expect(field(html, "New deadline")).toMatch(/^<select /);
    expect(html).toContain('<option value="In 3 hours">');
  });
  it("button Change (exact) submits", () => {
    const b = buttons(html, "Change");
    expect(b).toHaveLength(1);
    expect(attr(b[0]!.open, "type")).toBe("submit");
  });
  it("text Voting deadline changed. The crew sees the new time.", () => expect(text(view("plan-deadline-changed"))).toContain("Voting deadline changed. The crew sees the new time."));
  it("text N coming · N maybe · N of N answered the time", () => expect(text(html)).toMatch(/2 coming · 1 maybe · 2 of 3 answered the time/));
  it("li.c-pitch rows, each with a radio In that says if it is checked", () => {
    const rows = [...html.matchAll(/<li class="c-pitch">/g)].map((m) => block(html.slice(m.index), /<li class="c-pitch">/)!);
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      const radio = all(row, "button").filter((b) => attr(b.open, "role") === "radio" && b.words === "In");
      expect(radio).toHaveLength(1);
      expect(attr(radio[0]!.open, "aria-checked")).toMatch(/^(true|false)$/);
      expect(buttons(row, /^Love /)).toHaveLength(0);
    }
    expect(attr(all(rows[0]!, "button").find((b) => b.words === "In")!.open, "aria-checked")).toBe("true");
  });
  it("text In a small plan, the totals can show how each person voted", () => expect(text(html)).toMatch(/In a small plan, the totals can show how each person voted/));
  it("button Can't make it", () => expect(buttons(html, /Can't make it/)).toHaveLength(1));
  it("button Lock it now", () => expect(buttons(html, "Lock it now")).toHaveLength(1));
  it("text Deciding…", () => expect(text(view("plan-deciding"))).toContain("Deciding…"));
});

describe("the Plans list", () => {
  const html = view("plans-list");
  it("label Plan code", () => expect(field(html, "Plan code")).toMatch(/^<input /));
  it("button Join submits", () => expect(attr(buttons(html, "Join")[0]!.open, "type")).toBe("submit"));
  it("ids live-h, past-h and join-h name their sections", () => {
    for (const id of ["live-h", "past-h", "join-h"]) {
      expect(html).toContain(`aria-labelledby="${id}"`);
      expect(html).toMatch(new RegExp(`<h2 id="${id}"`));
    }
  });
});

describe("the plan page, a friend", () => {
  const html = view("plan-voting-member");
  it("button Works for me, and the element that holds those words says it is pressed", () => {
    const b = buttons(html, "Works for me");
    expect(b).toHaveLength(1);
    expect(attr(b[0]!.open, "aria-pressed")).toBe("true");
    // The words sit straight in the button (getByText finds the button itself, not a span in it).
    expect(b[0]!.html).toMatch(/>Works for me<\/button>$/);
  });
  it("label Most I want to spend a head (KSh)", () => expect(field(html, "Most I want to spend a head (KSh)")).toMatch(/^<input /));
  it("group Not tonight with a Seafood button", () => expect(buttons(group(html, "Not tonight"), "Seafood")).toHaveLength(1));
  it("button Save privately (Update once saved) submits", () => {
    expect(attr(buttons(view("plan-voting"), "Save privately")[0]!.open, "type")).toBe("submit");
    expect(attr(buttons(html, "Update")[0]!.open, "type")).toBe("submit");
  });
  it("text Saved. Only you can see it.", () => expect(text(html)).toContain("Saved. Only you can see it."));
  it("text pitch(es) left", () => expect(text(html)).toMatch(/pitch(es)? left/));
  it("button Pitch a spot", () => expect(buttons(html, "Pitch a spot")).toHaveLength(1));
  it("text Your pitch", () => expect(all(html, "span").filter((s) => s.words === "Your pitch")).toHaveLength(1));
  it("tabs Swipe and List", () => {
    const tabs = all(html, "button").filter((b) => attr(b.open, "role") === "tab");
    expect(tabs.map((t) => t.words)).toEqual(["List", "Swipe"]);
    expect(tabs.map((t) => attr(t.open, "aria-selected"))).toEqual(["true", "false"]);
  });
});

describe("the pitch sheet", () => {
  const html = view("plan-pitch-search");
  const dialog = block(html, /<div [^>]*role="dialog"[^>]*aria-label="Pitch a spot"/)!;
  it("dialog Pitch a spot", () => expect(dialog).toBeTruthy());
  it("label Search places", () => expect(field(dialog, "Search places")).toMatch(/^<input /));
  it("button Search", () => expect(buttons(dialog, /Search/)).toHaveLength(1));
  it("a list item for the place with a Pitch button", () => {
    const li = all(dialog, "li").find((x) => x.words.includes("Mango Tree Kitchen"))!;
    expect(buttons(li.html, "Pitch")).toHaveLength(1);
  });
  it("text that starts with Pitched", () => expect(all(dialog, "div").some((d) => /^Pitched/.test(d.words))).toBe(true));
  it("one Close button inside the dialog", () => expect(buttons(dialog, /Close/)).toHaveLength(1));
});

describe("swipe", () => {
  const html = view("plan-swipe");
  it("button In for <place>", () => expect(buttons(html, /^In for /)).toHaveLength(1));
  it("button Maybe <place>", () => expect(buttons(html, /^Maybe /)).toHaveLength(1));
  it("no Love button (founder decision 17)", () => expect(buttons(html, /^Love /)).toHaveLength(0));
  it("text You've voted on every pitch.", () => expect(text(view("plan-swipe-done"))).toContain("You've voted on every pitch."));
});

describe("It's on", () => {
  const html = view("plan-itson");
  const region = block(html, /<section [^>]*aria-labelledby="itson-h"/)!;
  it("a named region holds #itson-h", () => {
    expect(region).toMatch(/<h2 id="itson-h"/);
    expect(text(all(region, "h2")[0]!.html)).toBe("Saffron Yard");
  });
  it("exactly one element in it says It's on, and nothing else", () => {
    const own = [...region.matchAll(/>([^<>]+)</g)].map((m) => text(m[1]!)).filter((t) => t === "It's on");
    expect(own).toHaveLength(1);
  });
  it("heading The plan for the night", () => expect(heading(html, 2, "The plan for the night")).toHaveLength(1));
  it("the people's names", () => expect(text(html)).toMatch(/Amani|Wanjiru/));
  it("one link Square up, to the square up that saves the split", () => {
    const l = links(html, "Square up");
    expect(l).toHaveLength(1);
    expect(attr(l[0]!.open, "href")).toBe("/night/44444444-4444-4444-8444-444444444444/square-up");
  });
  it("the friend sees #itson-h too", () => expect(view("plan-itson-member")).toMatch(/<h2 id="itson-h"/));
  it("directions keep their address and their name for screen readers", () => {
    const l = all(html, "a").find((a) => a.words.startsWith("Directions"))!;
    expect(attr(l.open, "href")).toBe("https://www.openstreetmap.org/directions?to=-1.2641%2C36.8029");
    expect(attr(l.open, "aria-label")).toBe("Directions to Saffron Yard (opens a map in a new tab)");
  });
});

describe("Square up", () => {
  const html = view("square-up-shares");
  it("heading level 1 Square up", () => expect(heading(html, 1, "Square up")).toHaveLength(1));
  it("label Bill total (KSh)", () => expect(field(html, "Bill total (KSh)")).toMatch(/^<input /));
  it("button Work it out submits", () => expect(attr(buttons(html, "Work it out")[0]!.open, "type")).toBe("submit"));
  it("#shares-h's parent holds three KSh 1,100 and the = KSh 3,300 line", () => {
    const parent = block(html, /<section [^>]*aria-labelledby="shares-h"/)!;
    expect(parent).toMatch(/^<section class="plw-card" aria-labelledby="shares-h"><h2 id="shares-h"/);
    const own = [...parent.matchAll(/>([^<>]+)</g)].map((m) => text(m[1]!));
    expect(own.filter((t) => t.includes("KSh 1,100"))).toHaveLength(3);
    expect(own.filter((t) => /= KSh 3,300/.test(t))).toHaveLength(1);
  });
});

describe("section ids stay", () => {
  it.each([
    ["plan-voting", ["invite-h", "time-h", "needs-h", "pitches-h", "lock-h", "deadline-h", "chat-h"]],
    ["plan-waiting", ["waiting-h"]],
    ["plan-itson", ["itson-h", "night-h", "runners-h"]],
    ["plan-no-winner", ["nowin-h"]],
    ["square-up-shares", ["bill-h", "shares-h"]],
  ])("%s", (name, ids) => {
    const html = view(name);
    for (const id of ids) {
      expect(html, id).toMatch(new RegExp(`<h2 id="${id}"`));
      expect(html, id).toContain(`aria-labelledby="${id}"`);
    }
  });
});

describe("what is private stays private", () => {
  it("the friend sees her own budget in her own field", () => {
    const html = view("plan-voting-member");
    expect(field(html, "Most I want to spend a head (KSh)")).toContain('value="4321"');
    expect(text(html)).toContain("Only you see this.");
  });
  it.each(["plan-voting", "plan-waiting", "plan-deciding", "plan-itson", "plan-itson-confirm", "plan-no-winner", "plan-call-off", "square-up-shares"])("the organiser's %s has no trace of it", (name) => {
    const html = draw(name);
    expect(html).not.toContain("4321");
    expect(html).not.toContain("4,321");
    expect(html).not.toContain("seafood");
  });
  it("a flag on a pitch never says whose limit it is", () => {
    const t = text(view("plan-voting"));
    expect(t).toContain("Over one person's budget");
    for (const who of ["Wanjiru's budget", "Otieno's budget", "Amani's budget"]) expect(t).not.toContain(who);
  });
  it("the vote totals are counts, never names", () => {
    const tallies = all(view("plan-voting"), "p").filter((p) => attr(p.open, "class")?.includes("plw-tally")).map((p) => p.words);
    expect(tallies.length).toBeGreaterThan(0);
    for (const t of tallies) expect(t).not.toMatch(/Amani|Wanjiru|Otieno/);
  });
});

describe("a plan made on the web", () => {
  // Decision 36. A shared link opens only a group-loop plan, so the mode is always sent (apps/api/test/guests/web-plan.test.ts).
  it("is Simply decide unless changed, and says which it sends", () => {
    const source = readFileSync(new URL("../NewPlan.tsx", import.meta.url), "utf8");
    expect(source).toContain('useState<"simple" | "open">("simple")');
    expect(source).toMatch(/call\("createPlan",[\s\S]{0,300}\n {10}mode,\n/);
  });
  it("shows Simply decide picked, and the full vote under More options, not picked", () => {
    const html = view("new-plan");
    const more = block(html, /<details>/) ?? "";
    expect(attr(buttons(html, "Simply decide")[0]!.open, "aria-pressed")).toBe("true");
    expect(text(more)).toContain("More options");
    expect(attr(buttons(more, "Vote together")[0]!.open, "aria-pressed")).toBe("false");
    expect(buttons(more, "Simply decide")).toHaveLength(0);
  });
});
