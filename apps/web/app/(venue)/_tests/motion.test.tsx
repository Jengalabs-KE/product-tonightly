// Premium feel on the venue pages: a press on everything tappable (M4-11), a progress bar that moves
// without layout (M8-14) and loading in the shape of what is coming (M9-14). Rules: design/MOTION.md.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/venues/p1", useRouter: () => ({ push: () => {} }) }));
vi.mock("../_lib/session", () => ({ useVenueSession: () => ({ state: { status: "loading" }, signOut: () => {} }) }));

const { Loading } = await import("../_components/ui");
const { VenueShell } = await import("../_components/Shell");

const file = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const css = file("../_styles/venue.css").replace(/\/\*[\s\S]*?\*\//g, "");
const kit = file("../../../../../packages/ui-web/src/styles/kit.css");

describe("a press answers (M4-11)", () => {
  const card = ":is(.v-option:not(:disabled), .v-file:not(.v-file-busy, :has(input:disabled)), .v-details > summary, .v-brand):active";
  const row = ":is(.v-link-row, .v-check-row, .v-check:not(:has(input:disabled))):active";
  const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split("}")[0]!;

  it("choice cards, file pickers, more-details and the logo scale and dim", () => {
    expect(rule(card)).toContain("transform: scale(0.97); opacity: 0.85; transition-duration: var(--motion-duration-press)");
  });
  it("list, checklist and tick rows are highlighted, not scaled", () => {
    expect(rule(row)).toContain("background: var(--surface-2); opacity: 0.85");
    expect(rule(row)).not.toContain("transform");
  });
  it("Reduce Motion drops the scale, with the same selector so it is not outweighed", () => {
    const reduced = css.slice(css.lastIndexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(`${card} { transform: none; }`);
  });
  it("the five venue tabs are the kit's tabs, which press", () => {
    const html = renderToStaticMarkup(<VenueShell placeId="p1" name="Saffron Yard" role="owner">x</VenueShell>);
    expect(html.match(/class="tn-tab"/g)).toHaveLength(5);
    expect(kit).toMatch(/:is\([^)]*\.tn-tab[^)]*\):active:not\(/);
  });
});

describe("the checklist bar (M8-14)", () => {
  it("moves by transform only, on the shared curve, and only when motion is allowed", () => {
    expect(css).not.toMatch(/transition: width/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.v-meter > span \{ transition: transform var\(--motion-duration-state\) var\(--motion-easing-standard\); \}/);
    expect(css.match(/\.v-meter > span \{[^}]*transition/g)).toHaveLength(1);
    expect(file("../_components/listing/ListingPage.tsx")).toContain("translateX(${(done / items.length) * 100 - 100}%)");
  });
});

describe("loading (M9-14)", () => {
  it("is a form in grey blocks, with the words for screen readers and no ring", () => {
    const html = renderToStaticMarkup(<Loading label="Opening your venue" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('<span class="tn-sr">Opening your venue…</span>');
    expect(html.match(/class="v-skel-field"/g)).toHaveLength(3);
    expect(html).not.toContain("tn-spinner");
  });
  it("is rows where a list is coming", () => {
    const html = renderToStaticMarkup(<Loading shape="rows" label="Loading bookings" />);
    expect(html.match(/tn-skel-row/g)).toHaveLength(3);
    expect(html).not.toContain("v-skel-field");
  });
  it("no venue page draws a still ring while it waits for the server", () => {
    for (const path of ["../_components/ui.tsx", "../_components/claim/ClaimFlow.tsx"]) expect(file(path)).not.toContain("tn-spinner");
    // The menu keeps one ring, inside its upload button while files go up.
    expect(file("../_components/menu/MenuPage.tsx").match(/<span className="tn-spinner /g)).toHaveLength(1);
  });
});
