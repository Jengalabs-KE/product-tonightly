import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { Chip, Countdown, HuddleVote, Sheet, SwipeCard, TabBar, TimeRangeSlider, ThemeProvider, Toggle, Button, type Vote } from "../src/index";
import { formatClock, formatCountdown, spokenCountdown, initialOf, avatarColor, AVATAR_COLORS } from "../src/lib/format";

describe("format helpers", () => {
  it("formats countdowns, rounding down", () => {
    expect(formatCountdown((3 * 60 + 12) * 60000 + 59000)).toBe("3h 12m");
    expect(formatCountdown(42 * 60000)).toBe("42m");
    expect(formatCountdown(30000)).toBe("under a minute");
    expect(formatCountdown(0)).toBe("closed");
    expect(formatCountdown(2 * 86400000 + 3600000)).toBe("2d 1h");
    expect(spokenCountdown(61 * 60000)).toBe("1 hour 1 minute left");
  });
  it("formats clock times, wrapping past midnight", () => {
    expect(formatClock(19 * 60 + 30)).toBe("7:30pm");
    expect(formatClock(0)).toBe("12:00am");
    expect(formatClock(12 * 60)).toBe("12:00pm");
    expect(formatClock(25 * 60)).toBe("1:00am");
  });
  it("gives a stable avatar colour and initial", () => {
    expect(avatarColor("Amani")).toBe(avatarColor("Amani"));
    expect(AVATAR_COLORS).toContain(avatarColor("Zara"));
    expect(initialOf("  wanjiru k")).toBe("W");
  });
});

describe("components", () => {
  it("Huddle vote is a radio group that moves with arrow keys", () => {
    function Demo() {
      const [v, setV] = useState<Vote | null>("in");
      return <HuddleVote value={v} onChange={setV} placeName="Saffron Yard" />;
    }
    render(<Demo />);
    expect(screen.getByRole("radiogroup", { name: "Your vote for Saffron Yard" })).toBeTruthy();
    const inBtn = screen.getByRole("radio", { name: "In" });
    expect(inBtn.getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(inBtn, { key: "ArrowRight" });
    expect(screen.getByRole("radio", { name: "Maybe" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "Pass" }));
    expect(screen.getByRole("radio", { name: "Pass" }).getAttribute("aria-checked")).toBe("true");
  });

  it("filter chips announce pressed state; action chips do not", () => {
    render(<><Chip selected>Dinner</Chip><Chip variant="tilly">Brunch</Chip></>);
    expect(screen.getByRole("button", { name: "Dinner" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Brunch" }).hasAttribute("aria-pressed")).toBe(false);
  });

  it("a loading button is busy and cannot be pressed", () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Book</Button>);
    const b = screen.getByRole("button", { name: "Book" });
    expect(b.getAttribute("aria-busy")).toBe("true");
    fireEvent.click(b);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("sheet closes on Escape and is a labelled modal dialog", () => {
    const onClose = vi.fn();
    render(<Sheet open title="Can't make it?" onClose={onClose}><p>Body</p></Sheet>);
    const d = screen.getByRole("dialog", { name: "Can't make it?" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("tab bar moves with arrow keys and marks the active tab", () => {
    const onChange = vi.fn();
    render(<TabBar active="tonight" onChange={onChange} />);
    const t = screen.getByRole("tab", { name: "Tonight" });
    expect(t.getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(t, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenCalledWith("me");
  });

  it("time-range handles cannot cross", () => {
    const onChange = vi.fn();
    render(<TimeRangeSlider min={1020} max={1440} value={[1170, 1320]} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Earliest start"), { target: { value: "1400" } });
    expect(onChange).toHaveBeenCalledWith([1305, 1320]);
    expect(screen.getByLabelText("Latest start").getAttribute("aria-valuetext")).toBe("10:00pm");
  });

  it("countdown shows the deadline and turns amber under an hour", () => {
    const now = Date.UTC(2026, 11, 4, 12, 0);
    const { container, rerender } = render(<Countdown to={now + 192 * 60000} now={now} />);
    expect(screen.getByRole("timer").getAttribute("aria-label")).toBe("3 hours 12 minutes left");
    expect(container.textContent).toBe("Closes in 3h 12m");
    expect(container.querySelector(".tn-b-glow")).toBeTruthy();
    rerender(<Countdown to={now + 20 * 60000} now={now} />);
    expect(container.querySelector(".tn-b-warning")).toBeTruthy();
  });

  it("swipe card votes with the keyboard", () => {
    const onVote = vi.fn();
    render(<SwipeCard name="Lantern House" meta="Rooftop" art="rooftop" reasons={[]} onVote={onVote} />);
    const card = screen.getByRole("group", { name: /Lantern House/ });
    fireEvent.keyDown(card, { key: "ArrowRight" });
    fireEvent.keyDown(card, { key: "ArrowLeft" });
    expect(onVote.mock.calls).toEqual([["in"], ["pass"]]);
  });

  it("toggle is a switch", () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Low-data mode" />);
    fireEvent.click(screen.getByRole("switch", { name: "Low-data mode" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("theme provider sets the theme class and data attribute", () => {
    const { container } = render(<ThemeProvider theme="dark"><span>x</span></ThemeProvider>);
    const root = container.firstElementChild!;
    expect(root.className).toContain("tn-dark");
    expect(root.getAttribute("data-theme")).toBe("dark");
  });
});

describe("avatar stack colours", async () => {
  const { stackColors } = await import("../src/lib/format");
  it("neighbours never share a colour unless set by hand", () => {
    const names = ["Amani", "Wanjiru", "Kamau", "Brian", "Achieng", "Zara", "Dev", "Halima", "Otieno"].map((name) => ({ name }));
    const c = stackColors(names);
    for (let i = 1; i < c.length; i++) expect(c[i]).not.toBe(c[i - 1]);
    expect(stackColors([{ name: "A", color: "#000000" }, { name: "B", color: "#000000" }])).toEqual(["#000000", "#000000"]);
  });
});
