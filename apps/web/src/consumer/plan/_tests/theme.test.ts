// The plan pages follow the page's theme (<html data-theme>), not only the device's.
// How: the kit's root is drawn as "system" (it follows the device with no script), the theme wrapper
// carries both themes' colours from the kit's tokens, and plan.css maps them onto the kit's roles
// when <html data-theme="light|dark"> is set. Pure CSS: no script, so no flash on first paint.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { kitV3, tokens } from "@tonightly/ui-web/v2";
import { PlanTheme, themeVars } from "../kit";

const css = readFileSync(resolve(import.meta.dirname, "../plan.css"), "utf8");
const kitCss = readFileSync(resolve(import.meta.dirname, "../../../../../../packages/ui-web/src/v2/v2.css"), "utf8");
const roles = Object.keys(tokens.theme.light);
/** The kit v3 roles (prototype v3) the brand tokens do not carry: card, sheet, fills, hairline, glass and the rest. */
const kitRoles = Object.keys(kitV3.theme.light).filter((r) => !roles.includes(r));
const ruleFor = (theme: "light" | "dark") => {
  const open = `html[data-theme="${theme}"] .p2.plw-root {`;
  const at = css.indexOf(open);
  expect(at, `plan.css has no rule for ${theme}`).toBeGreaterThanOrEqual(0);
  return css.slice(at + open.length, css.indexOf("}", at));
};
const decl = (rule: string, name: string) => new RegExp(`(?:^|[;\\s])${name}:\\s*([^;]+);`).exec(rule)?.[1]?.trim();

describe("theme follows the page", () => {
  it("the kit has thirty-five colour roles in each theme, and they differ", () => {
    expect(roles).toHaveLength(35);
    expect(Object.keys(tokens.theme.dark)).toEqual(roles);
    expect(tokens.theme.dark.bg).not.toBe(tokens.theme.light.bg);
  });

  it("the wrapper carries both themes' colours, straight from the kit's tokens and kit v3 roles", () => {
    const vars = themeVars();
    expect(Object.keys(vars)).toHaveLength((roles.length + kitRoles.length) * 2);
    for (const r of roles as Array<keyof typeof tokens.theme.light>) {
      expect(vars[`--plw-light-${r}`]).toBe(tokens.theme.light[r]);
      expect(vars[`--plw-dark-${r}`]).toBe(tokens.theme.dark[r]);
    }
    for (const r of kitRoles as Array<keyof typeof kitV3.theme.light>) {
      expect(vars[`--plw-light-${r}`]).toBe(kitV3.theme.light[r]);
      expect(vars[`--plw-dark-${r}`]).toBe(kitV3.theme.dark[r]);
    }
    const html = renderToStaticMarkup(createElement(PlanTheme, null, "x"));
    expect(html).toMatch(/^<div class="plw-theme" style="[^"]*"><div class="p2 p2-system plw-root">x<\/div><\/div>$/);
    for (const [name, value] of Object.entries(vars)) expect(html).toContain(`${name}:${value}`);
  });

  it.each(["light", "dark"] as const)("<html data-theme=\"%s\"> sets every role of the kit", (theme) => {
    const rule = ruleFor(theme);
    for (const r of roles) expect(decl(rule, `--${r}`), `--${r}`).toBe(`var(--plw-${theme}-${r})`);
    expect(decl(rule, "color-scheme")).toBe(theme);
  });

  it.each(["light", "dark"] as const)("<html data-theme=\"%s\"> sets every kit v3 role and the depth roles the kit still derives", (theme) => {
    // Each kit v3 role, and each name the kit's own dark rule still sets (v2.css, .p2.p2-dark), is set here too,
    // in both themes, so a dark device with a light page (or the other way round) is right all through.
    const rule = ruleFor(theme);
    for (const r of kitRoles) expect(decl(rule, `--${r}`), `--${r}`).toBe(`var(--plw-${theme}-${r})`);
    const kitDark = /\.p2\.p2-dark \{([^}]*)\}/.exec(kitCss)![1]!;
    const names = [...kitDark.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]!);
    expect(names).toEqual(["--glass-edge", "--dim", "--elev-lg", "--sheet-row"]);
    for (const n of names) expect(decl(rule, n), n).toBeTruthy();
  });

  it("the page's choice beats the device's: its rule is stronger than the kit's system rule", () => {
    // html[data-theme] .p2.plw-root (0,3,1) against the kit's .p2.p2-system (0,2,0).
    expect(kitCss).toMatch(/@media \(prefers-color-scheme: dark\) \{\s*\.p2\.p2-system \{/);
    expect(css).toContain('html[data-theme="dark"] .p2.plw-root {');
    expect(css).toContain('html[data-theme="light"] .p2.plw-root {');
  });

  it("the root layout sets data-theme before first paint, from the saved choice", () => {
    const layout = readFileSync(resolve(import.meta.dirname, "../../../../app/layout.tsx"), "utf8");
    expect(layout).toContain("tn.theme");
    expect(layout).toMatch(/data-theme|dataset\.theme/);
  });
});
