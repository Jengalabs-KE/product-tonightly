// M7-06: holding a place or event card opens save, share and not for me.
import { HapticsProvider, ThemeProvider, type HapticKind } from "@tonightly/ui-native/v2";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { Share } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ItemRow, ItemTile } from "../components/ItemCard";
import { notForMe } from "../hub/notForMe";

const holds = vi.hoisted(() => [] as Array<{ onActivate?: () => void }>);
vi.mock("react-native-gesture-handler", async (real) => ({
  ...(await real<object>()),
  useLongPressGesture: (c: { onActivate?: () => void }) => { holds.push(c); return c; },
  GestureDetector: ({ children }: { children: ReactNode }) => children,
}));

const felt: HapticKind[] = [];
afterEach(() => { cleanup(); holds.length = 0; felt.length = 0; notForMe.undo("place:1"); notForMe.undo("event:2"); vi.restoreAllMocks(); });

const base = { meta: "Grill", travel: "", rating: null, match: null, why: null, badges: [], noLiveInfo: false, claimed: false, openNow: null, hoursStale: false, checked: { text: "Checked 20 Dec", stale: false }, source: "Made-up" };
const place = { ...base, kind: "place", key: "place:1", id: "1", name: "Made-up Grill" } as never;
const night = { ...base, kind: "event", key: "event:2", id: "2", title: "Made-up Night", when: "Fri · 8 PM", where: "Karen", price: "Free", label: "verified" } as never;
const Kit = ({ children }: { children: ReactNode }) => <ThemeProvider theme="light"><HapticsProvider engine={(k) => felt.push(k)}>{children}</HapticsProvider></ThemeProvider>;
const hold = async () => act(async () => holds.at(-1)!.onActivate!());
const tap = async (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

describe("holding a card (M7-06)", () => {
  it("opens save, share and not for me, with a haptic", async () => {
    const save = vi.fn();
    render(<Kit><ItemTile item={place} onPress={() => undefined} saved={false} onSave={save} /></Kit>);
    expect(screen.queryByRole("button", { name: "Not for me" })).toBeNull();
    await hold();
    expect(felt).toEqual(["medium"]);
    for (const name of ["Save", "Share", "Not for me"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    await tap("Save");
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("says Remove from saved for a saved card, and offers no save where the card cannot be saved", async () => {
    render(<Kit><ItemRow item={place} onPress={() => undefined} saved onSave={() => undefined} /></Kit>);
    await hold();
    expect(screen.getByRole("button", { name: "Remove from saved" })).toBeTruthy();
    cleanup();
    render(<Kit><ItemRow item={night} onPress={() => undefined} /></Kit>);
    await hold();
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Save$|Remove from saved/ })).toBeNull();
  });
  it("shares the name, the day for an event, and the page's link", async () => {
    vi.stubEnv("EXPO_PUBLIC_WEB_URL", "https://example.invalid/");
    const share = vi.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
    render(<Kit><ItemRow item={night} onPress={() => undefined} /></Kit>);
    await hold();
    await tap("Share");
    expect(share).toHaveBeenCalledWith({ message: "Made-up Night, Fri · 8 PM — found on Plansy https://example.invalid/events/2" });
    vi.unstubAllEnvs();
  });
  it("Not for me hides the card, on every screen that shows it, and Undo brings it back", async () => {
    render(<Kit><ItemTile item={place} onPress={() => undefined} /><ItemRow item={place} onPress={() => undefined} /></Kit>);
    await hold();
    await tap("Not for me");
    expect(screen.queryByRole("button", { name: /^Made-up Grill\./ })).toBeNull();
    expect(screen.getAllByText("Hidden.")).toHaveLength(2);
    await act(async () => void fireEvent.click(screen.getAllByRole("button", { name: "Undo, show Made-up Grill again" })[0]!));
    expect(screen.getAllByRole("button", { name: /^Made-up Grill\./ })).toHaveLength(2);
  });
  it("someone else on this phone starts with nothing hidden", () => {
    notForMe.forPerson("a");
    notForMe.hide("place:1");
    notForMe.forPerson("a");
    render(<Kit><ItemRow item={place} onPress={() => undefined} /></Kit>);
    expect(screen.getByText("Hidden.")).toBeTruthy();
    act(() => notForMe.forPerson("b"));
    expect(screen.queryByText("Hidden.")).toBeNull();
  });
});
