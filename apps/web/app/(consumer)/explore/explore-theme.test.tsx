// The new Explore follows the page's theme (<html data-theme>), not only the device's, and the place search
// has no v2 root. How: ExploreTheme draws the kit root as "system" with both themes' colours from the kit's
// tokens, and explore-theme.css maps them onto the kit's roles when <html data-theme="light|dark"> is set.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kitV3, tokens } from "@tonightly/ui-web/v2";

// The made-up screens show only where the server says it is local, a test or staging (madeUpAllowed).
process.env.TONIGHTLY_ENV = "test";

vi.mock("@/src/consumer/components/ExploreMapLoader", () => ({ ExploreMapLoader: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));

const { default: ExplorePage } = await import("./page");
const { ExploreTheme, exploreThemeVars } = await import("./ExploreTheme");
const { default: ExploreLayout } = await import("./layout");

const here = import.meta.dirname;
const css = readFileSync(resolve(here, "explore-theme.css"), "utf8");
const kitCss = readFileSync(resolve(here, "../../../../../packages/ui-web/src/styles/kit.css"), "utf8");
const v2Css = readFileSync(resolve(here, "../../../../../packages/ui-web/src/v2/v2.css"), "utf8");
const roles = Object.keys(tokens.theme.light);
/** The kit v3 roles (prototype v3) the brand tokens do not carry: card, sheet, fills, hairline, glass and the rest. */
const kitRoles = Object.keys(kitV3.theme.light).filter((r) => !roles.includes(r));

const ruleFor = (theme: "light" | "dark") => {
  const open = `html[data-theme="${theme}"] .p2.xpl-root {`;
  const at = css.indexOf(open);
  expect(at, `explore-theme.css has no rule for ${theme}`).toBeGreaterThanOrEqual(0);
  return css.slice(at + open.length, css.indexOf("}", at));
};
const baseRule = () => {
  const open = "\n.p2.xpl-root {";
  const at = css.indexOf(open);
  expect(at, "explore-theme.css has no base rule").toBeGreaterThanOrEqual(0);
  return css.slice(at + open.length, css.indexOf("}", at));
};
const decl = (rule: string, name: string) => new RegExp(`(?:^|[;\\s])${name}:\\s*([^;]+);`).exec(rule)?.[1]?.trim();

beforeEach(() => { process.env.TONIGHTLY_EXPLORE = "fixtures"; vi.setSystemTime(new Date(Date.UTC(2026, 11, 5, 9))); });
afterEach(() => { delete process.env.TONIGHTLY_EXPLORE; vi.useRealTimers(); });

describe("the Explore route and where .p2 is drawn", () => {
  it("the layout loads v2.css and explore-theme.css, and draws no .p2 of its own", () => {
    const src = readFileSync(resolve(here, "layout.tsx"), "utf8");
    expect(src).toMatch(/^import "@tonightly\/ui-web\/v2\.css";$/m);
    expect(src).toMatch(/^import ".\/explore-theme\.css";$/m);
    const html = renderToStaticMarkup(<ExploreLayout><p>hello</p></ExploreLayout>);
    expect(html).toBe("<p>hello</p>");
  });

  it("the new Explore is drawn inside the .p2 root with the Explore root class", async () => {
    const html = renderToStaticMarkup(await ExplorePage({ searchParams: Promise.resolve({ when: "tonight" }) }));
    expect(html).toMatch(/^<div class="xpl-theme" style="[^"]*"><div class="p2 p2-system xpl-root">/);
    expect(html.indexOf('class="p2 p2-system xpl-root"')).toBeLessThan(html.indexOf('data-testid="explore-page"'));
    expect(html.indexOf('data-testid="explore-page"')).toBeLessThan(html.indexOf('data-testid="explore-list"'));
    // the loading state of the controls and the why sheet are inside it too: nothing is drawn outside the root
    expect(html.endsWith("</div></div>")).toBe(true);
  });

  it("the root carries both themes' colours, straight from the kit's tokens and kit v3 roles", () => {
    const vars = exploreThemeVars();
    expect(roles).toHaveLength(35);
    expect(kitRoles).toHaveLength(16);
    expect(Object.keys(vars)).toHaveLength((roles.length + kitRoles.length) * 2);
    const html = renderToStaticMarkup(<ExploreTheme>x</ExploreTheme>);
    for (const r of roles as Array<keyof typeof tokens.theme.light>) {
      expect(vars[`--xpl-light-${r}`]).toBe(tokens.theme.light[r]);
      expect(vars[`--xpl-dark-${r}`]).toBe(tokens.theme.dark[r]);
    }
    for (const r of kitRoles as Array<keyof typeof kitV3.theme.light>) {
      expect(vars[`--xpl-light-${r}`]).toBe(kitV3.theme.light[r]);
      expect(vars[`--xpl-dark-${r}`]).toBe(kitV3.theme.dark[r]);
    }
    for (const [name, value] of Object.entries(vars)) expect(html).toContain(`${name}:${value}`);
  });

  it("the default place search has no .p2 anywhere (see places-explore.test.tsx)", () => {
    const src = readFileSync(resolve(here, "places-explore.tsx"), "utf8");
    expect(src).not.toMatch(/ThemeProvider|ExploreTheme|\bp2\b/);
  });
});

describe("the new Explore follows the page's theme", () => {
  it.each(["light", "dark"] as const)("<html data-theme=\"%s\"> sets every role of the kit on the Explore root", (theme) => {
    const rule = ruleFor(theme);
    for (const r of roles) expect(decl(rule, `--${r}`), `--${r}`).toBe(`var(--xpl-${theme}-${r})`);
    expect(decl(rule, "color-scheme")).toBe(theme);
  });

  it.each(["light", "dark"] as const)("<html data-theme=\"%s\"> sets every kit v3 role and the depth roles the kit still derives", (theme) => {
    const rule = ruleFor(theme);
    for (const r of kitRoles) expect(decl(rule, `--${r}`), `--${r}`).toBe(`var(--xpl-${theme}-${r})`);
    const kitDark = /\.p2\.p2-dark \{([^}]*)\}/.exec(v2Css)![1]!;
    const names = [...kitDark.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!);
    expect(names).toEqual(["--glass-edge", "--dim", "--elev-lg", "--sheet-row"]);
    for (const n of names) expect(decl(rule, n), n).toBeTruthy();
  });

  it("the page's choice beats the device's: its rule is stronger than the kit's system rule", () => {
    // html[data-theme] .p2.xpl-root (0,3,1) against the kit's .p2.p2-system (0,2,0).
    expect(v2Css).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\.p2\.p2-system \{/);
    expect(css).toContain('html[data-theme="dark"] .p2.xpl-root {');
    expect(css).toContain('html[data-theme="light"] .p2.xpl-root {');
  });

  it("every variable the old kit's tones read is set on the Explore root, so none comes from :root", () => {
    // The old kit's notices (tn-n-*) and badges (tn-b-*) read these. v2 defines some of them (mapped above)
    // and not the others (set in the base rule). A name in neither list would come from :root and could
    // pair one theme's background with the other's text.
    const toneRules = [...kitCss.matchAll(/\.tn-[nb]-[a-z]+[^{]*\{([^}]*)\}/g)].map((m) => m[1]!);
    expect(toneRules.length).toBeGreaterThan(8);
    const read = new Set<string>();
    for (const body of toneRules) for (const m of body.matchAll(/var\((--[a-z0-9-]+)/g)) read.add(m[1]!);
    expect(read.has("--warning-soft")).toBe(true);
    expect(read.has("--text")).toBe(true);
    const covered = new Set([
      ...roles.map((r) => `--${r}`),
      ...kitRoles.map((r) => `--${r}`),
      ...[...baseRule().matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!),
      ...[...ruleFor("dark").matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!),
    ]);
    // fixed palette colours (--color-*) do not change with the theme
    const missing = [...read].filter((n) => !n.startsWith("--color-") && !covered.has(n));
    expect(missing).toEqual([]);
    // the soft fills are kit v3 roles (mapped above per theme, and set by the kit itself under .p2 otherwise);
    // the other tone variables are in the base rule, not only mapped from the kit's roles
    for (const n of ["--success-soft", "--warning-soft", "--error-soft"]) expect(decl(ruleFor("dark"), n), n).toBeTruthy();
    for (const n of ["--error-strong", "--on-glass", "--scrim", "--glow-text"]) {
      expect(decl(baseRule(), n), n).toBeTruthy();
    }
  });
});
