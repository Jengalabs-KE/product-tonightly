// Where a card is from: one line, the whole of it the link, 44 high to the finger. The words for a screen reader are not drawn.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null }));
const { AskCard } = await import("./AskCard");

const card = { id: "c1", ours: true, title: "Made Up Garden", meta: "", why: "", unsure: false, cautions: [], proof: { text: "Checked 2 days ago · their website", href: "https://example.org/a" } } as unknown as Parameters<typeof AskCard>[0]["card"];

it("gives the source link its 44 px tap height", () => {
  expect(readFileSync(resolve(__dirname, "ask.css"), "utf8")).toMatch(/\.c-ask-source > \*\s*\{[^}]*min-height:\s*44px/);
  expect(readFileSync(resolve(__dirname, "AskCard.tsx"), "utf8")).toContain('import "./ask.css";');
});

it("is one link, and says to a screen reader alone that it opens in a new tab", () => {
  const html = renderToStaticMarkup(<AskCard card={card} />);
  expect(html).toMatch(/data-testid="card-sources" class="c-ask-source"/);
  expect(html).toContain('<a href="https://example.org/a" target="_blank" rel="noopener noreferrer nofollow">Checked 2 days ago · their website<span class="tn-sr"> (opens in a new tab)</span></a>');
  expect(html.match(/example\.org/g)).toHaveLength(1);
});

it("has no link where the server gives no web address", () => {
  const html = renderToStaticMarkup(<AskCard card={{ ...card, proof: { text: "Checked 2 days ago · the Plansy listing", href: null } }} />);
  expect(html).toContain("<span>Checked 2 days ago · the Plansy listing</span>");
  expect(html).not.toContain("target=");
});
