// pb6: /me and /me/privacy load the kit styles and sit inside the .p2 root, or the v3 rows draw unstyled.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import MeLayout from "./layout";

describe("the Me route and the v3 kit", () => {
  it("draws its children inside the .p2 root", () => {
    const html = renderToStaticMarkup(<MeLayout><p data-testid="inside">hello</p></MeLayout>);
    expect(html).toMatch(/class="p2[^"]*"/);
    expect(html.indexOf('class="p2')).toBeLessThan(html.indexOf('data-testid="inside"'));
  });

  it("loads the kit styles", () => {
    const src = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/^import "@tonightly\/ui-web\/v2\.css";$/m);
  });
});
