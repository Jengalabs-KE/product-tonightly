// A food warning on a card is read whole: it wraps inside the card instead of being cut at its edge.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null }));
const { AskCard } = await import("./AskCard");

const warning = "Allergen info for tree nuts not confirmed. Tell the venue before you order.";
const card = { id: "c1", ours: true, title: "Saffron Yard", meta: "", why: "", unsure: false, cautions: [warning], proof: { text: "Checked 2 days ago · their website", href: null } } as unknown as Parameters<typeof AskCard>[0]["card"];

describe("Ask card warning", () => {
  it("is all there, on a badge that may wrap", () => {
    const html = renderToStaticMarkup(<AskCard card={card} />);
    expect(html).toContain(warning);
    expect(html).toMatch(/class="tn-badge tn-b-warning tn-badge-wrap"/);
    const css = readFileSync(resolve(__dirname, "../../../../../packages/ui-web/src/styles/kit.css"), "utf8");
    expect(css).toMatch(/\.tn-badge\.tn-badge-wrap\s*\{[^}]*white-space:\s*normal/);
  });
});
