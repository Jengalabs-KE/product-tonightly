// The Explore route is a v2 page: the kit parts (time pills, kind chips, why sheet) are styled under .p2,
// so the route must mount the v2 ThemeProvider and load v2.css.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ExploreLayout from "./layout";

describe("the Explore route is a v2 page (pui30)", () => {
  it("draws its children inside the .p2 root", () => {
    const html = renderToStaticMarkup(<ExploreLayout><p data-testid="inside">hello</p></ExploreLayout>);
    expect(html).toMatch(/^<div class="p2 p2-system"/);
    expect(html).toContain('<p data-testid="inside">hello</p>');
    expect(html.indexOf('class="p2')).toBeLessThan(html.indexOf('data-testid="inside"'));
  });

  it("loads the v2 kit styles", () => {
    const src = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/^import "@tonightly\/ui-web\/v2\.css";$/m);
  });
});
