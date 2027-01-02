// The C-AI ask on the Ask page: every agreed word in view, a no as easy as a yes. And the answer cards: four lines,
// what is further away apart (F11), and a find on the web never like our own checked record. Made-up data only.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dimensions } from "react-native";
import { AppTheme } from "@/src/shell/AppTheme";
import { space } from "@/src/ui";
import { AiAsk } from "../components/AiAsk";
import { OptionRow, PickCard } from "../components/OptionCard";
import { byArea } from "../components/TurnView";
import { C_AI } from "../aiConsent";
import type { AskOption } from "../model/contract";

afterEach(cleanup);

/** The agreed text as docs/legal/07 has it, under the heading of one version. */
function agreed(version: number) {
  const doc = readFileSync(join(__dirname, "../../../../../../docs/legal/07-consent-wording.md"), "utf8");
  const part = doc.split(/^## /m).find((x) => x.startsWith(`C-AI v${version}:`))!;
  return { title: /\*\*Title:\*\* (.*)/.exec(part)![1]!, body: /\*\*Body:\*\* (.*)/.exec(part)![1]! };
}

describe("the ask before Tilly's first question", () => {
  it("has the whole agreed text open, of the version that is kept, and no other words", () => {
    render(<AppTheme theme="light"><AiAsk onAnswer={() => undefined} /></AppTheme>);
    const text = agreed(Number(/^c-ai-(\d+)$/.exec(C_AI.version)![1]));
    expect({ title: C_AI.title, body: C_AI.body }).toEqual(text);
    expect(screen.getByText(text.body)).toBeTruthy();
    expect(screen.getByTestId("ask-ai_assistant").textContent).toBe(`${text.title}${text.body}${C_AI.yes}${C_AI.no}`);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([C_AI.yes, C_AI.no]);
  });

  it("yes and no are the same button, and each gives its own answer", () => {
    const answer = vi.fn();
    render(<AppTheme theme="light"><AiAsk onAnswer={answer} /></AppTheme>);
    const [yes, no] = ["yes", "no"].map((k) => screen.getByTestId(`ask-ai_assistant-${k}`));
    expect(yes!.className).toBe(no!.className);
    expect(yes!.getAttribute("style")).toBe(no!.getAttribute("style"));
    expect(answer).not.toHaveBeenCalled();
    fireEvent.click(no!);
    expect(answer).toHaveBeenLastCalledWith(false);
    fireEvent.click(yes!);
    expect(answer).toHaveBeenLastCalledWith(true);
  });
});

describe("the two answers with large letters", () => {
  afterEach(() => void vi.restoreAllMocks());

  // Beside each other only while each has room for its words on one line: 32 at the sides of the page, 32 in the card.
  // "Allow and ask" is the longer: 13 letters of 15, about half of that wide each, and 32 inside the button.
  it("stand under each other before one of them takes a second line, at 320 to 430 wide", () => {
    for (const width of [320, 340, 360, 375, 393, 412, 430]) for (const fontScale of [1, 1.15, 1.2, 1.3, 1.35, 1.5, 1.75, 2]) {
      vi.spyOn(Dimensions, "get").mockReturnValue({ width, height: 852, scale: 2, fontScale });
      const { unmount } = render(<AppTheme theme="light"><AiAsk onAnswer={() => undefined} /></AppTheme>);
      const [yes, no] = ["yes", "no"].map((k) => screen.getByTestId(`ask-ai_assistant-${k}`).parentElement!);
      expect(yes!.getAttribute("style")).toBe(no!.getAttribute("style"));
      const least = parseFloat(getComputedStyle(yes!).minWidth);
      const room = width - space[4] * 4;
      const beside = least * 2 + space[2] <= room;
      const each = beside ? (room - space[2]) / 2 : room;
      const words = C_AI.yes.length * 15 * 0.5 * fontScale + space[4] * 2;
      if (beside) expect({ width, fontScale, fits: words <= each }).toEqual({ width, fontScale, fits: true });
      unmount();
    }
  });

  it("never ask for more room than the card has, with the largest letters a phone can set", () => {
    for (const width of [320, 340, 360, 375, 393, 412, 430]) for (const fontScale of [2, 2.3, 2.75, 3.1, 3.5]) {
      vi.spyOn(Dimensions, "get").mockReturnValue({ width, height: 852, scale: 2, fontScale });
      const { unmount } = render(<AppTheme theme="light"><AiAsk onAnswer={() => undefined} /></AppTheme>);
      const least = ["yes", "no"].map((k) => parseFloat(getComputedStyle(screen.getByTestId(`ask-ai_assistant-${k}`).parentElement!).minWidth));
      expect({ width, fontScale, same: least[0] === least[1], inside: least[0]! <= width - space[4] * 4 }).toEqual({ width, fontScale, same: true, inside: true });
      unmount();
    }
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

describe.each([["pick", PickCard], ["row", OptionRow]] as const)("a find on the web beside our own record, %s", (_kind, Card) => {
  const ours = (over: Partial<AskOption> = {}) => option({ refId: "ours", title: "Our Record", trust: "verified", freshness: { checkedAt: "2026-12-10T15:00:00Z", label: "checked just now" }, sources: [{ label: "Ticket page", url: "https://made-up.example/a", seenAt: "2026-12-10T15:00:00Z" }], ...over });
  const web = (over: Partial<AskOption> = {}) => option({ refId: "live:web", origin: "live", title: "Web Find", trust: "found", freshness: { checkedAt: "2026-12-10T15:00:00Z", label: "checked just now" }, sources: [{ label: "Ticket page", url: "https://made-up.example/b", seenAt: "2026-12-10T15:00:00Z" }], ...over });
  const both = (a: AskOption, b: AskOption, onLink: (url: string) => void = () => undefined) => render(<AppTheme theme="light"><Card o={a} now={NOW} h={{ ...h, onLink }} /><Card o={b} now={NOW} h={{ ...h, onLink }} /></AppTheme>);

  it("each says its own: ours was checked, the other was found on its page", () => {
    const opened = vi.fn();
    both(ours(), web(), opened);
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(["Checked just now\u00b7 the ticket page", "Found on the ticket page, just now"]);
    expect(screen.getAllByText(/checked/i)).toHaveLength(1);
    fireEvent.click(screen.getByRole("link", { name: "Found on the ticket page, just now. Open the source: the ticket page" }));
    expect(opened).toHaveBeenCalledWith("https://made-up.example/b");
  });

  it("our own record with the mark found keeps its source", () => {
    both(ours({ trust: "found", sources: [{ label: "OpenStreetMap", url: "/places/ours", seenAt: "" }] }), web());
    expect(screen.getByText("Checked just now")).toBeTruthy();
    expect(screen.getByText("\u00b7 the OpenStreetMap")).toBeTruthy();
    expect(screen.getByText("Found on the ticket page, just now")).toBeTruthy();
  });

  it("a find with no source, a hidden link or an older find is still a find, never checked", () => {
    both(web({ sources: [] }), web({ sources: [{ label: "Venue page", url: "", seenAt: "" }], freshness: { checkedAt: "2026-12-10T12:00:00Z", label: "checked 3h ago" } }));
    expect(screen.getByText("Found on the web, just now")).toBeTruthy();
    expect(screen.getByText("Found on the venue page, 3h ago")).toBeTruthy();
    expect(screen.queryByText(/checked/i)).toBeNull();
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
