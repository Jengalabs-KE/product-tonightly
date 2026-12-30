// The plan pages draw with the v2 kit and with kit.tsx only, and style with the kit's tokens only.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dir = resolve(import.meta.dirname, "..");
const read = (f: string) => readFileSync(join(dir, f), "utf8");
const files = readdirSync(dir).filter((f) => /\.(tsx|ts|css)$/.test(f) && f !== "vitest.config.ts");
const views = files.filter((f) => f.endsWith(".tsx") && f !== "kit.tsx");
const importsOf = (src: string) => [...src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s+"([^"]+)"/g)].map((m) => m[1]!);
/** The file without its comments, so a comment may name a colour or a size. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

describe("kit-only imports", () => {
  it("finds the plan files", () => {
    for (const f of ["Chat.tsx", "Decided.tsx", "MyPlansStrip.tsx", "NewPlan.tsx", "Pitches.tsx", "PlanHeader.tsx", "PlanHome.tsx", "PlanSections.tsx", "PlansList.tsx"]) expect(views).toContain(f);
  });

  it.each(views)("%s takes nothing from the old kit or the shared consumer components", (f) => {
    const from = importsOf(read(f));
    expect(from.length).toBeGreaterThan(0);
    // The old kit's root, in any form.
    expect(from.filter((p) => p === "@tonightly/ui-web" || (p.startsWith("@tonightly/ui-web/") && p !== "@tonightly/ui-web/v2"))).toEqual([]);
    // Shared consumer components draw with the old kit. Home's strip keeps its Section: it is Home's.
    expect(from.filter((p) => p.includes("/components/") && !(f === "MyPlansStrip.tsx" && p === "../components/Section"))).toEqual([]);
    expect(from.filter((p) => /\.css$/.test(p))).toEqual([]);
  });

  it.each(views.filter((f) => f !== "MyPlansStrip.tsx"))("%s uses no old-kit or consumer.css class but the kept ones", (f) => {
    const classes = [...code(read(f)).matchAll(/className=(?:"([^"]*)"|\{[^}]*\})/g)].flatMap((m) => (m[0].match(/[a-zA-Z][\w-]*/g) ?? []));
    const old = classes.filter((c) => /^tn-/.test(c) || (/^c-/.test(c) && !["c-keycode", "c-pitch", "c-muted", "c-2"].includes(c)));
    expect(old).toEqual([]);
  });

  it("kit.tsx is the only file that names the old kit, and only for parts the v2 kit lacks", () => {
    const src = read("kit.tsx");
    const old = [...src.matchAll(/(?:import|export)\s*\{([^}]*)\}\s*from\s+"@tonightly\/ui-web";/g)].flatMap((m) => m[1]!.split(",").map((s) => s.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]!));
    // "Icon" and "IconName": nav.test.ts bans the v2 kit's Icon in consumer files (the shell does not
    // ship that icon map), so the plan's Icon wraps the old kit's Icon and keeps the p2-icon class.
    expect(old.sort()).toEqual(["Countdown", "EMPTY_COPY", "ERROR_COPY", "EmptyKind", "EmptyState", "ErrorKind", "HuddleVote", "Icon", "IconName", "PlanCard", "RoundVoteButtons", "SwipeCard", "Text", "TimeRangeSlider", "Vote"]);
  });

  it("pages outside /plans that borrow from the plan folder get what they got before", () => {
    // Me and Privacy take the old card (Privacy through PlanSections, Me straight from the kit, to keep
    // its first screen small); Home imports MyPlansStrip. None has the v2 styles, so all stay on the old
    // kit's parts.
    const sections = read("PlanSections.tsx");
    expect(sections).toContain('export { OldCard as Card } from "./kit";');
    const oldCard = /export function OldCard\([\s\S]*?\n\}/.exec(read("kit.tsx"))![0];
    expect(oldCard).toContain('className="c-panel-flat"');
    expect(oldCard).toContain('<OldText variant="title-3" as="h2" id={`${id}-h`}>');
    expect(oldCard).not.toMatch(/plw-|t-title|Heading/);
    const strip = read("MyPlansStrip.tsx");
    expect(strip).toContain('import { HomeEmptyState as EmptyState, HomePlanCard as PlanCard } from "./kit";');
    expect(strip).not.toMatch(/plw-|ui-web\/v2/);
    // Every other import of the plan folder from outside it is one of the four /plans pages, the
    // plans layout, or logic (words, deadlineChoices), which did not change.
    expect(readFileSync(resolve(dir, "../me/Privacy.tsx"), "utf8")).toMatch(/import \{ Card \} from "\.\.\/plan\/PlanSections";/);
    // My account and its privacy page have their own cards (design review F18): they borrow no part of the plan pages.
    for (const f of ["../me/Me.tsx", "../../../app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx"]) expect(readFileSync(resolve(dir, f), "utf8")).not.toMatch(/consumer\/plan\/|\.\.\/plan\//);
  });

  it("the plans layout loads v2.css and plan.css, and wraps the routes in the theme", () => {
    const layout = readFileSync(resolve(dir, "../../../app/(consumer)/plans/layout.tsx"), "utf8");
    expect(layout).toContain('import "@tonightly/ui-web/v2.css";');
    expect(layout).toContain('import "@/src/consumer/plan/plan.css";');
    expect(layout).toMatch(/<PlanTheme>\{children\}<\/PlanTheme>/);
  });
});

describe("tokens only", () => {
  it.each(files)("%s has no colour, font size or corner of its own", (f) => {
    const src = code(read(f));
    expect(src.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(src.match(/\b(?:rgba?|hsla?)\(/g) ?? []).toEqual([]);
    expect(src.match(/font-size\s*:\s*[\d.]+px|fontSize\s*:\s*["']?[\d.]+(?:px)?["']?/g) ?? []).toEqual([]);
    expect(src.match(/\bfont\s*:[^;]*?\b[\d.]+px/g) ?? []).toEqual([]);
    expect(src.match(/border-radius\s*:[^;]*\d+px|borderRadius\s*:/g) ?? []).toEqual([]);
  });

  it("plan.css sets every colour from the kit's variables", () => {
    const css = code(read("plan.css"));
    for (const m of css.matchAll(/(?:^|[;{\s])(color|background|background-color|border-color|outline-color)\s*:\s*([^;}]+)/g)) {
      const value = m[2]!.trim();
      expect(/^(?:var\(--|none$|inherit$|transparent$|color-mix\(in srgb, (?:var\(--|currentColor)|radial-gradient\(circle, var\(--)/.test(value), `${m[1]}: ${value}`).toBe(true);
    }
  });

  it("every plan.css rule sits under the kit's root, so nothing leaks to other pages", () => {
    const css = code(read("plan.css")).replace(/@(?:media|supports)[^{]*\{/g, "").replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
    for (const m of css.matchAll(/(^|\})\s*([^{}]+)\{/g)) {
      for (const sel of m[2]!.split(",").map((s) => s.trim()).filter(Boolean)) expect(sel, sel).toMatch(/^(?:html\[data-theme="(?:light|dark)"\] )?\.p2[ .]|^\.plw-theme\b/);
    }
  });
});

describe("controls are big enough and keep their focus ring", () => {
  const css = code(read("plan.css"));
  const rule = (sel: string) => {
    const at = css.indexOf(`${sel} {`);
    expect(at, `no rule for ${sel}`).toBeGreaterThanOrEqual(0);
    return css.slice(at, css.indexOf("}", at));
  };
  it.each([".p2 .plw-chip", ".p2 .plw-field", ".p2 .plw-input", ".p2 .plw-switch", ".p2 .plw-seg-opt", ".p2 .plw-back", ".p2 .tn-hud-opt", ".p2 .tn-round"])("%s is at least 44 by 44", (sel) => {
    const r = rule(sel);
    const n = (prop: string) => Number(new RegExp(`${prop}\\s*:\\s*(\\d+)px`).exec(r)?.[1] ?? 0);
    expect(n("min-height")).toBeGreaterThanOrEqual(44);
    expect(Math.max(n("min-width"), sel.endsWith("plw-input") ? 44 : 0)).toBeGreaterThanOrEqual(44);
  });
  it("the select and the date field are at least 44 high", () => {
    expect(css).toMatch(/\.p2 \.plw-select, \.p2 \.plw-date \{[^}]*min-height: 52px; min-width: 44px/);
  });
  it("the slider's thumbs are 44 by 44", () => {
    expect(css.match(/slider-thumb \{\s*width: 44px; height: 44px/g)).toHaveLength(1);
    expect(css).toMatch(/-moz-range-thumb \{\s*width: 44px; height: 44px/);
  });
  it("a sheet inside a card still gets the kit's gutter for its header and body", () => {
    // The card zeroes --gutter for its children; the sheet must set it back, and later in the file.
    const zero = css.indexOf(".p2 .plw-card-body > *");
    const back = css.search(/\.p2 \.plw-sheet \{[^}]*--gutter:\s*var\(--space-gutter\);/);
    expect(zero).toBeGreaterThanOrEqual(0);
    expect(back, "plan.css gives .plw-sheet no --gutter").toBeGreaterThan(zero);
    expect(css).toMatch(/\.plw-sheet-body \{[^}]*padding: [^;}]*var\(--gutter\)/);
  });
  it("nothing takes the focus ring away", () => {
    expect(css).not.toMatch(/outline\s*:\s*(?:none|0)\b/);
    expect(css).not.toMatch(/outline-width\s*:\s*0\b/);
    for (const f of files.filter((x) => x.endsWith(".tsx"))) expect(code(read(f))).not.toMatch(/outline:\s*["']?none/);
  });
});
