// @vitest-environment jsdom
// PlanHome fetches the "I decide" view only for a plan that needs it (the page's first screen stays under
// 300 KB). Mounted as a browser would: the view arrives and is drawn. All data is made up.
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PlanHome } from "../PlanHome";
import { PlanTheme } from "../kit";
import { askedData } from "./views";
import { PLAN } from "./world";

Element.prototype.scrollTo = () => undefined; // jsdom has none

describe('an "I decide" plan', () => {
  it("loads its view on demand and draws it", async () => {
    const box = document.body.appendChild(document.createElement("div"));
    const root = createRoot(box);
    root.render(<PlanTheme><PlanHome planId={PLAN} initial={{ data: askedData() }} /></PlanTheme>);
    for (let i = 0; i < 150 && !box.textContent?.includes("Mlima Rooftop"); i++) await new Promise((r) => setTimeout(r, 20));
    const seen = box.textContent ?? "";
    root.unmount();
    expect(seen).toContain("Mlima Rooftop");
    expect(seen).not.toContain("Loading the plan");
  }, 20_000);
});
