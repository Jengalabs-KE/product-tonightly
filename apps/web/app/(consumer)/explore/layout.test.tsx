// The Explore route loads the v2 kit styles; the new Explore (not the place search) mounts the v2 root.
// The root's own checks are in explore-theme.test.tsx.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ExploreTheme } from "./ExploreTheme";
import ExploreLayout from "./layout";

describe("the Explore route and the v2 kit (pui30)", () => {
  it("the new Explore draws its children inside the .p2 root", () => {
    const html = renderToStaticMarkup(<ExploreTheme><p data-testid="inside">hello</p></ExploreTheme>);
    expect(html).toContain('<div class="p2 p2-system xpl-root">');
    expect(html).toContain('<p data-testid="inside">hello</p>');
    expect(html.indexOf('class="p2')).toBeLessThan(html.indexOf('data-testid="inside"'));
  });

  it("the layout does not wrap the place search in .p2", () => {
    const html = renderToStaticMarkup(<ExploreLayout><p data-testid="inside">hello</p></ExploreLayout>);
    expect(html).not.toContain("p2");
  });

  it("loads the v2 kit styles", () => {
    const src = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/^import "@tonightly\/ui-web\/v2\.css";$/m);
  });
});
