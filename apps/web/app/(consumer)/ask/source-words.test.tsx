// "Open source" on a card: the words after it are for a screen reader and must not be drawn over the card.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null }));
const { AskCard } = await import("./AskCard");

const card = { id: "c1", ours: true, kindLine: "Place", title: "Made Up Garden", meta: "", price: "", trust: "verified", cautions: [], sources: [{ name: "Made-up listing", href: "https://example.org/a" }] } as unknown as Parameters<typeof AskCard>[0]["card"];

it("gives a source link its 44 px tap height, so it is not drawn over the source line", () => {
  expect(readFileSync(resolve(__dirname, "ask.css"), "utf8")).toMatch(/\.c-ask-sources\s*\{\s*--space-cell-min:\s*44px;/);
});

it("hides the screen reader words of a source link", () => {
  const html = renderToStaticMarkup(<AskCard card={card} />);
  expect(html).toMatch(/data-testid="card-sources" class="c-ask-sources"/);
  expect(html).toContain('<span class="sr"> (Made-up listing, opens in a new tab)</span>');
  expect(readFileSync(resolve(__dirname, "AskCard.tsx"), "utf8")).toContain('import "./ask.css";');
  expect(readFileSync(resolve(__dirname, "ask.css"), "utf8")).toMatch(/\.c-ask-sources \.sr\s*\{[^}]*position:\s*absolute[^}]*width:\s*1px[^}]*overflow:\s*hidden/);
});
