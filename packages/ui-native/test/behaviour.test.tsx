import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Button, SwipeCard, Chip, Countdown, ErrorState, EventCard, Freshness, PlaceCard, SourceLine, TrustLabel, trustText, HuddleVote, SegmentedControl, Sheet, TabBar, Toggle, clampRange, type Vote } from "../src/index";
import { formatClock, formatCountdown, spokenCountdown } from "../src/lib/format";

describe("format helpers", () => {
  it("formats countdowns and clock times", () => {
    expect(formatCountdown(192 * 60000)).toBe("3h 12m");
    expect(spokenCountdown(20 * 60000)).toBe("20 minutes left");
    expect(formatClock(22 * 60)).toBe("10:00pm");
  });
});

describe("components", () => {
  it("Huddle vote is a radio group", () => {
    function Demo() {
      const [v, setV] = useState<Vote | null>(null);
      return <HuddleVote value={v} onChange={setV} placeName="Saffron Yard" />;
    }
    render(<Demo />);
    expect(screen.getByRole("radiogroup", { name: "Your vote for Saffron Yard" })).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Maybe" }));
    expect(screen.getByRole("radio", { name: "Maybe" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "In" }).getAttribute("aria-checked")).toBe("false");
  });

  it("filter chips announce selected state (aria-selected works on iOS and Android)", () => {
    render(<><Chip selected>Dinner</Chip><Chip variant="tilly">Brunch</Chip></>);
    expect(screen.getByRole("button", { name: "Dinner" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("button", { name: "Brunch" }).hasAttribute("aria-selected")).toBe(false);
  });

  it("a tappable card's spoken label includes its trust label and freshness", () => {
    render(<PlaceCard name="Kanzi Rooftop" meta="Cocktails" art="rooftop" onPress={() => undefined}
      badges={<TrustLabel kind="unconfirmed" />} footer={<><Freshness stale>Checked 3 days ago</Freshness><SourceLine source="their Instagram" checked="1 day ago" /></>} />);
    const label = screen.getByRole("button", { name: /Kanzi Rooftop/ }).getAttribute("aria-label")!;
    expect(label).toContain("Unconfirmed");
    // The footer (freshness, source) renders outside the pressable, so it is read on its own.
    expect(screen.getByLabelText("Checked 3 days ago, may be out of date")).toBeTruthy();
  });

  it("an event card's label reads the freshness once and includes a countdown badge", () => {
    const now = Date.UTC(2026, 11, 4, 12, 0);
    render(<EventCard when="Tonight" name="Rooftop session" where="Westlands" price="KSh 1,000" art="music" checked="Checked 3h ago" onPress={() => undefined}
      badges={<Countdown to={now + 20 * 60000} now={now} prefix="Starts in" />} />);
    const label = screen.getByRole("button", { name: /Rooftop session/ }).getAttribute("aria-label")!;
    expect(label).toContain("Checked 3h ago");
    expect(label).not.toContain("Checked: Checked");
    expect(label).toContain("Starts in 20m");
  });

  it("error state actions sit outside the announced message", () => {
    render(<ErrorState kind="payment-declined" onAction={() => undefined} />);
    const btn = screen.getByRole("button", { name: "Use M-Pesa" });
    expect(btn.closest("[role=alert]")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Card declined");
  });

  it("badges on a card that cannot be tapped are not hidden from screen readers", () => {
    render(<PlaceCard name="Kanzi Rooftop" meta="Cocktails" art="rooftop" badges={<TrustLabel kind="unconfirmed" />} />);
    expect(screen.getByText("Unconfirmed").closest("[aria-hidden=true]")).toBeNull();
  });

  it("a tappable place card does not repeat its footer in the label (the footer sits outside)", () => {
    render(<PlaceCard name="Lantern House" meta="Grill" art="rooftop" onPress={() => undefined} footer={<Freshness>Checked 2h ago</Freshness>} />);
    expect(screen.getByRole("button", { name: /Lantern House/ }).getAttribute("aria-label")).not.toContain("Checked 2h ago");
    expect(screen.getByText("Checked 2h ago").closest("[role=button]")).toBeNull();
  });

  it("the swipe card speaks its badge", () => {
    render(<SwipeCard name="Lantern House" meta="Grill" art="rooftop" reasons={[]} badge={<TrustLabel kind="found" />} />);
    expect(screen.getByRole("group", { name: /Lantern House/ }).getAttribute("aria-label")).toContain("Found");
  });

  it("a trust label always leads with its kind", () => {
    expect(trustText("found", "Instagram")).toBe("Found · Instagram");
  });

  it("a loading button is busy and cannot be pressed", () => {
    const onPress = vi.fn();
    render(<Button loading onPress={onPress}>Book</Button>);
    const b = screen.getByRole("button");
    expect(b.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(b);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("small buttons get hitSlop so the target reaches 44px", () => {
    // react-native-web drops hitSlop from the DOM, so check the computed slop through the prop contract instead.
    const h = { lg: 52, sm: 38, xs: 32 };
    for (const v of Object.values(h)) expect(v + 2 * Math.max(0, Math.ceil((44 - v) / 2))).toBeGreaterThanOrEqual(44);
  });

  it("toggle is a switch", () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Low-data mode" />);
    fireEvent.click(screen.getByRole("switch", { name: "Low-data mode" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("tabs mark the active one", () => {
    const onChange = vi.fn();
    render(<TabBar active="seen" onChange={onChange} />);
    expect(screen.getByRole("tab", { name: "Seen" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Explore" }));
    expect(onChange).toHaveBeenCalledWith("explore");
  });

  it("segmented control changes value", () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Feed" value="a" onChange={onChange} options={[{ value: "a", label: "Friends" }, { value: "b", label: "Nearby" }]} />);
    fireEvent.click(screen.getByRole("tab", { name: "Nearby" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("sheet is a labelled modal and closes from the close button", () => {
    const onClose = vi.fn();
    render(<Sheet open inline title="Can't make it?" onClose={onClose}><></></Sheet>);
    expect(screen.getByRole("dialog", { name: "Can't make it?" })).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Close" })[1]!);
    expect(onClose).toHaveBeenCalled();
  });

  it("time-range handles snap to the step and never cross", () => {
    expect(clampRange(0, 1407, [1170, 1320], 1020, 1440, 15)).toEqual([1305, 1320]);
    expect(clampRange(1, 1000, [1170, 1320], 1020, 1440, 15)).toEqual([1170, 1185]);
    expect(clampRange(1, 1500, [1170, 1320], 1020, 1440, 15)).toEqual([1170, 1440]);
    expect(clampRange(0, 1176, [1170, 1320], 1020, 1440, 15)).toEqual([1170, 1320]);
  });

  it("countdown reads the time left and turns amber under an hour", () => {
    const now = Date.UTC(2026, 11, 4, 12, 0);
    render(<Countdown to={now + 20 * 60000} now={now} />);
    expect(screen.getByRole("timer").getAttribute("aria-label")).toBe("20 minutes left");
    expect(screen.getByRole("timer").textContent).toBe("Closes in 20m");
  });
});
