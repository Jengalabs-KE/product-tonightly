import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TABS } from "@tonightly/ui-web/v2";
import { ASK_TILLY, BOTTOM_TABS, NAV_ITEMS, section, TOP_LINKS, topBarCurrent } from "../lib/nav";

const file = (fromHere: string) => fileURLToPath(new URL(fromHere, import.meta.url));
const read = (fromHere: string) => readFileSync(file(fromHere), "utf8");
const CONSUMER_ROUTES = "../../../app/(consumer)";

/** True when the consumer route group has a page at this path ("/" is the group's own page). */
function hasPage(path: string): boolean {
  const folder = path === "/" ? "" : path;
  return existsSync(file(`${CONSUMER_ROUTES}${folder}/page.tsx`));
}

/** The decided tabs as the kit's source file lists them, read as text so a stale build cannot hide a change. */
function kitSourceTabs(): Array<{ key: string; label: string; icon: string }> {
  const src = read("../../../../../packages/ui-web/src/v2/structure.tsx");
  const block = /export const TABS[^=]*=\s*\[([\s\S]*?)\];/.exec(src)?.[1] ?? "";
  return [...block.matchAll(/\{\s*key:\s*"([^"]+)",\s*label:\s*"([^"]+)",\s*icon:\s*"([^"]+)"\s*\}/g)].map((m) => ({ key: m[1]!, label: m[2]!, icon: m[3]! }));
}

describe("the web nav's labels are the phone's", () => {
  it("reads Today, Explore, Plans, Me, in the phone's order", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(["Today", "Explore", "Plans", "Me"]);
    expect(NAV_ITEMS.map((i) => i.key)).toEqual(["today", "explore", "plans", "me"]);
  });
  it("takes each label and icon from the kit's tab of the same key", () => {
    for (const item of NAV_ITEMS) {
      const tab = TABS.find((t) => t.key === item.key);
      expect(tab, item.key).toBeDefined();
      expect(item.label).toBe(tab!.label);
      expect(item.icon).toBe(tab!.icon);
    }
  });
  it("matches the kit's source file, tab for tab", () => {
    const source = kitSourceTabs();
    expect(source.map((t) => t.label)).toEqual(["Today", "Explore", "Plans", "Activity", "Me"]);
    expect(TABS.map(({ key, label, icon }) => ({ key, label, icon }))).toEqual(source);
    const order = source.map((t) => t.key);
    const positions = NAV_ITEMS.map((i) => order.indexOf(i.key));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
  it("never says Tonight", () => {
    const labels = [...NAV_ITEMS, ...TOP_LINKS, ...BOTTOM_TABS, ASK_TILLY].map((i) => i.label);
    expect(labels.filter((l) => /tonight/i.test(l))).toEqual([]);
  });
});

describe("one list feeds the top bar and the phone tabs", () => {
  it("builds both from NAV_ITEMS, the very same items", () => {
    for (const item of [...TOP_LINKS, ...BOTTOM_TABS]) expect(NAV_ITEMS.some((n) => n === item)).toBe(true);
  });
  it("shows all four tabs at 390", () => {
    expect(BOTTOM_TABS.map((i) => i.label)).toEqual(["Today", "Explore", "Plans", "Me"]);
  });
  it("shows Today, Explore, Plans in the top bar; Me there is the avatar or the sign-in button", () => {
    expect(TOP_LINKS.map((i) => i.label)).toEqual(["Today", "Explore", "Plans"]);
    expect(NAV_ITEMS.filter((i) => !TOP_LINKS.includes(i)).map((i) => i.key)).toEqual(["me"]);
  });
  it("leaves Nav.tsx with no tab label or path of its own", () => {
    const src = read("../components/Nav.tsx");
    expect(src).toMatch(/import \{[^}]*\bBOTTOM_TABS\b[^}]*\bTOP_LINKS\b[^}]*\} from "\.\.\/lib\/nav"/);
    expect(src).toContain("TOP_LINKS.map(");
    expect(src).toContain("BOTTOM_TABS.map(");
    for (const tab of TABS) {
      expect(src, tab.label).not.toContain(`"${tab.label}"`);
      expect(src, tab.label).not.toContain(`>${tab.label}<`);
    }
    expect(src).not.toMatch(/["'>]Tonight["'<]/);
    expect(src).not.toContain("Ask Tilly");
    // The nav element itself holds no link of its own: every one comes from the list or the Tilly item.
    const mainNav = /<nav className="c-top-links"[\s\S]*?<\/nav>/.exec(src)?.[0] ?? "";
    expect([...mainNav.matchAll(/href=\{?"/g)]).toEqual([]);
  });
});

describe("every nav item points at a page that exists", () => {
  it("finds a page for each path", () => {
    expect(NAV_ITEMS.map((i) => i.path)).toEqual(["/", "/explore", "/plans", "/me"]);
    for (const item of [...NAV_ITEMS, ASK_TILLY]) expect(hasPage(item.path), item.path).toBe(true);
  });
  it("leaves Activity out, because the web has no Activity page", () => {
    expect(TABS.some((t) => t.key === "activity")).toBe(true);
    expect(hasPage("/activity")).toBe(false);
    expect(NAV_ITEMS.some((i) => i.key === "activity" || i.label === "Activity")).toBe(false);
  });
});

describe("section(path) marks the right tab", () => {
  it.each([
    ["/", "today"],
    ["/?when=week", "today"],
    ["/explore", "explore"],
    ["/explore?kind=food", "explore"],
    ["/places/x", "explore"],
    ["/events", "explore"],
    ["/events/e1/jazz-night", "explore"],
    ["/ask", "explore"],
    ["/ask?q=rooftop", "explore"],
    ["/plans", "plans"],
    ["/plans/x", "plans"],
    ["/plans/new", "plans"],
    ["/me", "me"],
    ["/me/privacy", "me"],
    ["/sign-in", "me"],
    ["/sign-in?next=%2Fplans", "me"],
  ])("%s is %s", (path, key) => expect(section(path)).toBe(key));
  it.each(["/nowhere", "/privacy", "/get-the-app", "/menu", "/mexican", "/plansy", "/explorer", "/activity", "/toString", "/constructor", ""])(
    "%s marks none", (path) => expect(section(path)).toBeNull(),
  );
  it("only ever names a tab that is in the nav", () => {
    for (const path of ["/", "/explore", "/places/x", "/events", "/ask", "/plans/x", "/me", "/sign-in"]) {
      expect(NAV_ITEMS.map((i) => i.key)).toContain(section(path));
    }
  });
});

describe("the Ask Tilly item", () => {
  it("is named Ask Tilly, links to /ask and shows the / key", () => {
    expect(ASK_TILLY).toMatchObject({ label: "Ask Tilly", path: "/ask", shortcut: "/" });
  });
  it("is in the top bar, after the tab links", () => {
    const src = read("../components/Nav.tsx");
    const mainNav = /<nav className="c-top-links"[\s\S]*?<\/nav>/.exec(src)?.[0] ?? "";
    expect(mainNav).toContain("href={ASK_TILLY.path}");
    expect(mainNav).toContain("{ASK_TILLY.label}");
    expect(mainNav).toContain("{ASK_TILLY.shortcut}");
    expect(mainNav.indexOf("TOP_LINKS.map(")).toBeLessThan(mainNav.indexOf("ASK_TILLY.path"));
  });
  it("is the one current item on the Ask page; every other page marks its tab", () => {
    expect(topBarCurrent("/ask")).toBe(ASK_TILLY.key);
    expect(topBarCurrent("/ask?q=rooftop")).toBe(ASK_TILLY.key);
    expect(topBarCurrent("/")).toBe("today");
    expect(topBarCurrent("/explore")).toBe("explore");
    expect(topBarCurrent("/places/x")).toBe("explore");
    expect(topBarCurrent("/plans/x")).toBe("plans");
    expect(topBarCurrent("/me")).toBe("me");
    expect(topBarCurrent("/asking")).toBeNull();
    expect(topBarCurrent("/nowhere")).toBeNull();
  });
});

describe("keyboard focus shows on the nav", () => {
  const css = read("../consumer.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = /([^{}]*:focus-visible[^{}]*)\{([^}]*)\}/g;
  const focusRules = [...css.matchAll(rule)].map((m) => ({ selectors: m[1]!.split(",").map((s) => s.trim()), body: m[2]! }));
  const ringFor = (selector: string) => focusRules.find((r) => r.selectors.includes(selector));

  it.each([".c-top-links a:focus-visible", ".c-ask-tilly:focus-visible", ".c-tabs .tn-tab:focus-visible"])("%s has a ring drawn in a kit colour", (selector) => {
    const ring = ringFor(selector);
    expect(ring, selector).toBeDefined();
    expect(ring!.body).toMatch(/outline:\s*[\d.]+px solid var\(--primary\)/);
    expect(ring!.body).not.toMatch(/outline:\s*(0|none)/);
    expect(ring!.body).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
  it("uses the classes the nav really has", () => {
    const src = read("../components/Nav.tsx");
    expect(src).toContain('<nav className="c-top-links"');
    expect(src).toContain('className="c-ask-tilly"');
    expect(src).toContain('<nav className="c-tabs"');
    expect(src).toContain('className="tn-tab"');
  });
});
