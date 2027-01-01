import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BookingSheetHost, closeBookingSheet } from "../../plan/booking";
import { PLACES } from "../../plan/__tests__/fakePlanApi";
import { planHarness } from "../../plan/__tests__/harness";
import { openBookFromOption } from "../components/OptionCard";
import { TurnView, type TurnHandlers } from "../components/TurnView";
import type { AskOption } from "../model/contract";
import type { Turn } from "../model/thread";

vi.mock("expo-router", async () => {
  const { router } = await import("@/src/shell/__tests__/setup");
  return { router, useRouter: () => router, useLocalSearchParams: () => ({}), usePathname: () => "/ask" };
});

afterEach(() => {
  act(() => closeBookingSheet());
  cleanup();
});

const option = (refId: string, title: string, over: Partial<AskOption> = {}): AskOption => ({
  refId, origin: "database", kind: "place", title, category: "food", why: `Why ${title}`, trust: "verified", confidence: 0.9,
  freshness: { checkedAt: "2026-12-01T00:00:00Z", label: "checked 2 days ago" }, sources: [], cautions: [],
  actions: [{ kind: "plan_this" }, { kind: "request_table", route: "whatsapp_request" }], level: 1, ...over,
});
/** The same kind of place with no way to book it. */
const unbookable = (refId: string, title: string, over: Partial<AskOption> = {}) =>
  option(refId, title, { actions: [{ kind: "plan_this" }, { kind: "directions", url: "https://maps.example.test" }], ...over });

const turnWith = (options: AskOption[]): Turn => ({
  id: "t1", text: "Dinner", mode: "text", status: "done", understood: [], searching: null, usedWeb: false, options,
  answer: { kind: "options", runId: "run-1", intro: "Here you go.", options, notes: [], feedback: "Wrong or missing?", followUps: [], levelReached: 1 } as unknown as Turn["answer"],
});

const handlers = (over: Partial<TurnHandlers> = {}): TurnHandlers => ({
  saved: new Set(), onOpen: () => undefined, onOpenIn: () => undefined, onLink: () => undefined, onFollowUp: () => undefined,
  onFeedback: () => undefined, onPlanAll: () => undefined, onRetry: () => undefined, onNav: () => undefined, onBook: openBookFromOption, ...over,
});

async function draw(options: AskOption[], o: { theme: "light" | "dark"; chat?: boolean; h?: TurnHandlers }) {
  const t = await planHarness({ theme: o.theme });
  render(t.wrap(<><TurnView turn={turnWith(options)} first={!o.chat} chat={!!o.chat} now={Date.parse("2026-12-03T12:00:00Z")} latest h={o.h ?? handlers()} /><BookingSheetHost /></>));
  return t;
}

const bookButtons = () => screen.queryAllByRole("button", { name: /^Book / }).map((b) => b.getAttribute("aria-label"));

describe.each(["light", "dark"] as const)("Book on Tilly's rows, %s (spec 2.6)", (theme) => {
  it("a chat row has Book, spoken with the place's name, only where the place can be booked", async () => {
    await draw([option(PLACES[0]!.id, "Amani Grill"), unbookable("b", "Quiet Corner")], { theme, chat: true });
    expect(bookButtons()).toEqual(["Book Amani Grill"]);
    expect(screen.getByRole("button", { name: "Book Amani Grill" }).textContent).toBe("Book");
  });

  it("the second result has Book only where the place can be booked", async () => {
    await draw([unbookable("a", "Quiet Corner"), option(PLACES[0]!.id, "Amani Grill"), unbookable("c", "Side Street")], { theme });
    expect(screen.getByText("My pick")).toBeTruthy();
    expect(bookButtons()).toEqual(["Book Amani Grill"]);
  });

  it("a first result found further out (level 2) has Book only where the place can be booked", async () => {
    await draw([option(PLACES[0]!.id, "Amani Grill", { level: 2 })], { theme });
    expect(screen.queryByText("My pick")).toBeNull();
    expect(bookButtons()).toEqual(["Book Amani Grill"]);
    cleanup();
    await draw([unbookable("a", "Quiet Corner", { level: 2 })], { theme });
    expect(screen.queryByText("My pick")).toBeNull();
    expect(screen.queryByTestId("book-this")).toBeNull();
  });

  it("the row's Book opens the sheet for that row, and nothing is sent", async () => {
    const onOpenIn = vi.fn();
    const t = await draw([option("first", "Other Place"), option(PLACES[0]!.id, "Amani Grill")], { theme, chat: true, h: handlers({ onOpenIn }) });
    fireEvent.click(screen.getByRole("button", { name: "Book Amani Grill" }));
    const sheet = within(await screen.findByTestId("booking-venue"));
    expect(sheet.getByText("Amani Grill")).toBeTruthy();
    expect(screen.getAllByTestId("booking-reason").map((e) => e.textContent)).toEqual(["Why Amani Grill"]);
    expect(onOpenIn).not.toHaveBeenCalled();
    expect(t.bookings.approvals).toHaveLength(0);
  });
});

it("a row whose caller passes no onBook, and an event's row, show no Book", async () => {
  const h = handlers();
  delete h.onBook;
  await draw([option(PLACES[0]!.id, "Amani Grill")], { theme: "light", chat: true, h });
  expect(screen.queryByTestId("book-this")).toBeNull();
  cleanup();
  await draw([option("e", "Comedy Night", { kind: "event" })], { theme: "light", chat: true });
  expect(screen.queryByTestId("book-this")).toBeNull();
});

describe("a live find in the friends' test, its link taken out (pt4)", () => {
  const live = (url: string) => option("live:x", "Web Find", { origin: "live", trust: "found", sources: [{ label: "Their site", url }] as AskOption["sources"], actions: [] });

  it.each([false, true])("offers nothing to tap and says why (chat: %s)", async (chat) => {
    const onOpenIn = vi.fn();
    await draw([live("")], { theme: "light", chat, h: handlers({ onOpenIn }) });
    expect(screen.getByText("The link is hidden in this test.")).toBeTruthy();
    expect(screen.queryByTestId("option-source")).toBeNull();
    fireEvent.click(screen.getByTestId("option-live:x"));
    expect(onOpenIn).not.toHaveBeenCalled();
  });

  it("with its link, it opens as before", async () => {
    const onOpenIn = vi.fn();
    const onLink = vi.fn();
    await draw([live("https://find.example/x")], { theme: "light", h: handlers({ onOpenIn, onLink }) });
    expect(screen.queryByText("The link is hidden in this test.")).toBeNull();
    fireEvent.click(screen.getByTestId("option-source"));
    expect(onLink).toHaveBeenCalledWith("https://find.example/x");
    fireEvent.click(screen.getByTestId("option-live:x"));
    expect(onOpenIn).toHaveBeenCalledTimes(1);
  });
});
