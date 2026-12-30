// The C-AI ask on the Ask page: two facts first, every agreed word one tap away, a no as easy as a yes. And the answer
// cards: four lines, what is further away apart (F11). Made-up data only.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { AI_FACTS, AiAsk } from "../components/AiAsk";
import { OptionRow, PickCard } from "../components/OptionCard";
import { byArea } from "../components/TurnView";
import { C_AI } from "../aiConsent";
import type { AskOption } from "../model/contract";

afterEach(cleanup);

describe("the ask before Tilly's first question", () => {
  it("opens with two facts, and Read more shows the full agreed words", () => {
    render(<AppTheme theme="light"><AiAsk onAnswer={() => undefined} /></AppTheme>);
    expect(AI_FACTS).toHaveLength(2);
    for (const f of AI_FACTS) expect(screen.getByText(f.text)).toBeTruthy();
    expect(screen.queryByText(C_AI.body)).toBeNull();
    fireEvent.click(screen.getByTestId("ask-ai-more"));
    expect(screen.getByText(C_AI.body)).toBeTruthy();
    // Both answers stay there with the full words open.
    expect(screen.getByTestId("ask-ai_assistant-yes")).toBeTruthy();
    expect(screen.getByTestId("ask-ai_assistant-no")).toBeTruthy();
  });

  it("names every service and every kind of detail that the agreed words name", () => {
    const facts = AI_FACTS.map((f) => f.text).join(" ");
    for (const word of ["Groq", "Cerebras", "Google Gemini", "Brave Search", "outside AI service", "area", "time", "budget", "group size", "name, phone number or contacts", "leave personal details out", "may keep"]) {
      expect(C_AI.body).toContain(word);
      expect(facts).toContain(word);
    }
  });

  it("yes and no are the same button, and nothing is answered by reading more", () => {
    const answer = vi.fn();
    render(<AppTheme theme="light"><AiAsk onAnswer={answer} /></AppTheme>);
    const [yes, no] = ["yes", "no"].map((k) => screen.getByTestId(`ask-ai_assistant-${k}`));
    expect(yes!.className).toBe(no!.className);
    expect(yes!.getAttribute("style")).toBe(no!.getAttribute("style"));
    fireEvent.click(screen.getByTestId("ask-ai-more"));
    expect(answer).not.toHaveBeenCalled();
    fireEvent.click(no!);
    expect(answer).toHaveBeenLastCalledWith(false);
    fireEvent.click(yes!);
    expect(answer).toHaveBeenLastCalledWith(true);
  });
});

const NOW = Date.parse("2026-12-10T15:00:00Z");
const option = (over: Partial<AskOption> = {}): AskOption => ({
  refId: "p1", origin: "database", kind: "place", title: "Made-up Grill", subtitle: "Street food", area: "Westlands", priceFromKes: 300, category: "food", why: "Under KSh 1,000 a head",
  trust: "found", confidence: 0.9, freshness: { checkedAt: "2026-11-30T09:00:00Z", label: "checked 10 days ago" }, sources: [{ label: "Their website", url: "https://made-up.example", seenAt: "2026-11-30T09:00:00Z" }],
  cautions: ["Allergy info not confirmed by the venue", "18+"], actions: [{ kind: "plan_this" }], level: 1, ...over,
} as AskOption);
const h = { onOpen: () => undefined, onPlan: () => undefined, onSave: () => undefined, onLink: () => undefined };

describe.each([["pick", PickCard], ["row", OptionRow]] as const)("an answer card, %s (F11)", (_kind, Card) => {
  it("has its four lines once, Plan this and Save, and no second way to its page", () => {
    render(<AppTheme theme="light"><Card o={option()} now={NOW} h={h} /></AppTheme>);
    for (const line of ["Made-up Grill", "Street food · Westlands · about KSh 300 a head", "Under KSh 1,000 a head", "Checked 10 days ago"]) expect(screen.getAllByText(line)).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Checked 10 days ago. Open the source: their website" })).toBeTruthy();
    expect(screen.getAllByRole("button").map((b) => b.textContent).filter((t) => t === "Plan this" || t === "Save" || t === "Details" || t === "Source")).toEqual(["Plan this", "Save"]);
    expect(screen.queryByText(/^Found/)).toBeNull();
  });
  it("still shows every caution, and that a find is not confirmed", () => {
    render(<AppTheme theme="light"><Card o={option({ trust: "unconfirmed" })} now={NOW} h={h} /></AppTheme>);
    for (const line of ["Allergy info not confirmed by the venue", "18+", "Unconfirmed"]) expect(screen.getByText(line)).toBeTruthy();
  });
});

describe("answers from another area (F11)", () => {
  const here = option(), far = option({ refId: "p2", area: "Karen" }), none = option({ refId: "p3", area: undefined });
  it("are apart when an area was asked for, near it or in it", () => {
    for (const u of ["Westlands", "Near Westlands"]) expect(byArea([here, far, none], ["Dinner", u])).toEqual({ here: [here, none], further: [far] });
  });
  it("are not called further away when no area was asked for", () => {
    expect(byArea([here, far], ["Dinner", "Tonight"]).further).toEqual([]);
  });
});
