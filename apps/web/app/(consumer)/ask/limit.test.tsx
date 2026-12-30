// At the daily limit the Ask page says so once, and nothing about matches. Made-up words.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { TillyResult } from "@/src/consumer/lib/ask";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
const { AskAnswerView } = await import("./AskAnswer");

const LINE = "You’ve used today’s 20 Asks. Come back tomorrow, or browse what’s on tonight.";
const limited = { status: "answer", answer: { kind: "rate_limited", message: LINE, notes: [] } } as unknown as TillyResult;

it.each(["visitor", "member"] as const)("%s: the limit once, in Tilly's words, and no talk of matches", (who) => {
  const html = renderToStaticMarkup(<AskAnswerView result={limited} now={new Date(0)} who={who} />);
  expect(html.match(/used today/g)).toHaveLength(1);
  expect(html).toContain("You’ve used today’s 20 Asks.");
  expect(html).not.toContain("answers again from midnight");
  expect(html).toContain("Your plans keep working");
  expect(html).not.toContain("Nothing matches");
  expect(html).not.toContain("Try fewer words");
  expect(html.includes("Back to my plan")).toBe(who === "member");
});
