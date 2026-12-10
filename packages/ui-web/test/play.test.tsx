import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  CrewBoard, DropCard, MOTIONS, playsOnMount, popShape, NewFromFriendsPill, PLAY_COPY, Pop, ReactionBar, SAMPLE_BOARD, SAMPLE_DROP_WRAPPED, SAMPLE_REACTIONS, SAMPLE_STAMP,
  SAMPLE_STREAK, StampEarned, StreakCard, ThemeProvider, XP_RULES, countdownText, motionPlan, reactionLine,
} from "../src/v2";
import { StoryFrame, stories } from "../src/v2/stories";
import { PLAY_TRIAD } from "../src/v2/playStories";

const pkg = resolve(import.meta.dirname, "..");
const story = (id: string) => {
  const found = stories.find((x) => x.id === id);
  if (!found) throw new Error(`no story ${id}`);
  return found;
};

describe("play: shared files", () => {
  it("play rules and sample data are the same files as in the native kit", () => {
    for (const f of ["play.ts", "playSample.ts"]) {
      expect(readFileSync(resolve(pkg, "src/v2", f), "utf8")).toBe(readFileSync(resolve(pkg, "../ui-native/src/v2", f), "utf8"));
    }
  });

  it("the native and web kits have the same play stories", async () => {
    const native = readFileSync(resolve(pkg, "../ui-native/src/v2/playStories.tsx"), "utf8");
    const ids = (src: string) => [...src.matchAll(/s\("(\w+)", "([\w-]+)"/g)].map((m) => `${m[1]}-${m[2]}`);
    expect(ids(readFileSync(resolve(pkg, "src/v2/playStories.tsx"), "utf8"))).toEqual(ids(native));
  });

  it("the play styles use token variables only, and the crew board never uses the error colour", () => {
    const css = readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
    const play = css.slice(css.indexOf("/* ---------- play and rewards"));
    expect(play.length).toBeGreaterThan(1000);
    expect([...new Set(play.match(/#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])/g) ?? [])].sort()).toEqual(["#fff"]);
    const board = play.slice(play.indexOf("/* crew board"), play.indexOf("/* drop"));
    expect(board).not.toMatch(/error/);
    expect(play).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});

describe("play: every part has its states (decision 43)", () => {
  for (const component of PLAY_TRIAD) {
    it(`${component} has a default, an empty and a loading story`, () => {
      const states = stories.filter((x) => x.component === component).map((x) => x.state);
      expect(states).toEqual(expect.arrayContaining(["default", "empty", "loading"]));
    });
    it(`${component} loading shows busy placeholders`, () => {
      const { container } = render(<StoryFrame story={story(`${component}-loading`)} theme="dark" />);
      expect(container.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThan(0);
    });
    it(`${component} renders in light and dark`, () => {
      for (const theme of ["light", "dark"] as const) {
        const { container, unmount } = render(<StoryFrame story={story(`${component}-default`)} theme={theme} />);
        expect(container.querySelector(`.p2-${theme}`)).toBeTruthy();
        expect(container.textContent!.length).toBeGreaterThan(0);
        unmount();
      }
    });
  }

  it("empty states say what to do, never shame", () => {
    render(<StoryFrame story={story("StreakCard-empty")} theme="light" />);
    expect(screen.getByText(PLAY_COPY.streakEmpty)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start a plan" })).toBeTruthy();
    for (const line of Object.values(PLAY_COPY)) expect(line).not.toMatch(/\blast\b|broke|lost your|you failed/i);
  });
});

describe("play: reactions", () => {
  it("a tap fills the reaction, ticks the count and pops once (no particles); a second tap takes it back", () => {
    const onToggle = vi.fn();
    const { container } = render(<ReactionBar reactions={SAMPLE_REACTIONS} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole("button", { name: "Helpful, 4" }));
    expect(screen.getByRole("button", { name: "Helpful, 5" }).getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelectorAll(".pts")).toHaveLength(0);
    expect(container.querySelector(".pl-bounce")).toBeTruthy();
    expect(onToggle).toHaveBeenLastCalledWith("helpful", true);
    fireEvent.click(screen.getByRole("button", { name: "Helpful, 5" }));
    expect(screen.getByRole("button", { name: "Helpful, 4" }).getAttribute("aria-pressed")).toBe("false");
    expect(onToggle).toHaveBeenLastCalledWith("helpful", false);
  });

  it("Reduce Motion: the count still ticks, with a fade and no particles", () => {
    const { container } = render(<ReactionBar reactions={SAMPLE_REACTIONS} reduceMotion />);
    fireEvent.click(screen.getByRole("button", { name: "Found it, 2" }));
    expect(screen.getByRole("button", { name: "Found it, 3" })).toBeTruthy();
    expect(container.querySelector(".pts")).toBeNull();
    expect(container.querySelector(".pl-fade")).toBeTruthy();
  });

  it("new counts from the server replace the local ones", () => {
    const { rerender } = render(<ReactionBar reactions={SAMPLE_REACTIONS} />);
    rerender(<ReactionBar reactions={[{ key: "yummy", count: 20, on: true }]} />);
    expect(screen.getByRole("button", { name: "Yummy, 20" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Helpful, 0" })).toBeTruthy();
  });

  it("the summary line uses real counts", () => {
    expect(reactionLine("Wanjiru", 12)).toBe("Wanjiru and 11 others found this yummy");
    // Real counts with no friend to name (round 3 major): never "1 person" for 12.
    expect(reactionLine(undefined, 1)).toBe("1 person found this yummy");
    expect(reactionLine(undefined, 12)).toBe("12 people found this yummy");
    expect(reactionLine("", 3)).toBe("3 people found this yummy");
  });
});

describe("play: motion wrapper", () => {
  it("does not play on first render, plays the spec's motion when the trigger changes", () => {
    const { container, rerender } = render(<Pop motionId="reaction-burst" trigger={1}>x</Pop>);
    expect(container.querySelector(".pl-bounce")).toBeNull();
    rerender(<Pop motionId="reaction-burst" trigger={2}>x</Pop>);
    const el = container.querySelector(".pl-bounce") as HTMLElement;
    expect(el.style.getPropertyValue("--pl-dur")).toBe("240ms");
    rerender(<Pop motionId="booking-pass" trigger={3}>x</Pop>);
    rerender(<Pop motionId="booking-pass" trigger={4}>x</Pop>);
    expect(container.querySelector(".pl-rise")).toBeTruthy();
    expect(container.querySelector(".pl-bounce")).toBeNull();
  });
});

describe("play: live feed and drop", () => {
  it("the new-from-friends pill shows nothing at 0", () => {
    const { container } = render(<NewFromFriendsPill count={0} />);
    expect(container.innerHTML).toBe("");
    render(<NewFromFriendsPill count={3} />);
    expect(screen.getByRole("button", { name: "3 new from friends. Show" })).toBeTruthy();
  });

  it("wrapped shows the real countdown; ready shows Unwrap", () => {
    render(<DropCard drop={SAMPLE_DROP_WRAPPED} />);
    expect(screen.getByText("01:12:40")).toBeTruthy();
    const onUnwrap = vi.fn();
    render(<DropCard drop={{ ...SAMPLE_DROP_WRAPPED, countdown: undefined }} onUnwrap={onUnwrap} />);
    fireEvent.click(screen.getByRole("button", { name: "Unwrap" }));
    expect(onUnwrap).toHaveBeenCalled();
    expect(countdownText([0, 0, 9])).toBe("00:00:09");
  });
});

describe("play: Stamp, board and streak", () => {
  it("the Stamp moment has no confetti (retired 4 Dec), with or without Reduce Motion", () => {
    const a = render(<ThemeProvider theme="light"><StampEarned stamp={SAMPLE_STAMP} reduceMotion={false} /></ThemeProvider>);
    expect(a.container.querySelector(".pl-confetti")).toBeNull();
    a.unmount();
    const b = render(<StampEarned stamp={SAMPLE_STAMP} reduceMotion />);
    expect(b.container.querySelector(".pl-confetti")).toBeNull();
    expect(screen.getByRole("img", { name: "Rooftop regular Stamp" })).toBeTruthy();
  });

  it("the board orders by XP and speaks moves without shame", () => {
    render(<CrewBoard rows={[...SAMPLE_BOARD].reverse()} />);
    expect(screen.getByLabelText("2. You, 590 XP, up 2")).toBeTruthy();
    expect(screen.getByLabelText("5. Brian, 180 XP, no change")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\blast\b/i);
  });

  it("the streak speaks its count and weeks", () => {
    render(<StreakCard streak={SAMPLE_STREAK} />);
    expect(screen.getByRole("group", { name: "Amani's crew streak: 3 Fridays in a row" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "5 of the last 9 weeks counted" })).toBeTruthy();
  });
});

describe("play: rules", () => {
  it("14 motions; money and booking never bounce; Reduce Motion is a short fade", () => {
    expect(MOTIONS).toHaveLength(14);
    expect(motionPlan("booking-pass", false).easing).toBe("enter");
    for (const m of MOTIONS) expect(motionPlan(m.id, true).duration).toBeLessThanOrEqual(250);
    expect(XP_RULES.some((r) => /rating/i.test(r.title))).toBe(false);
  });
});

describe("play: rule 10 motions, one test per moment", () => {
  it("a reaction goes 1 to 1.2 to 1, a vote 1 to 1.12 to 1, a Stamp lands 1.12 to 1 with a fade", () => {
    expect(popShape("reaction-burst")).toEqual({ kind: "pop", peak: 1.2 });
    expect(popShape("vote-swipe")).toEqual({ kind: "pop", peak: 1.12 });
    expect(popShape("stamp-earned")).toEqual({ kind: "land", from: 1.12 });
  });
  it("the streak number rolls and the flame grows 0.92 to 1; counts roll", () => {
    expect(popShape("streak-grow")).toEqual({ kind: "grow", from: 0.92 });
    expect(popShape("count-tick")).toEqual({ kind: "roll" });
  });
  it("only the Stamp plays on mount (it is shown on the next app open)", () => {
    expect(MOTIONS.filter((m) => playsOnMount(m.id)).map((m) => m.id)).toEqual(["stamp-earned"]);
  });
  it("the vote swipe plays the selection haptic", () => {
    expect(MOTIONS.find((m) => m.id === "vote-swipe")!.haptic).toBe("selection");
  });
});

describe("play: rule 10 motions on screen (web)", () => {
  it("a reaction grows 1 to 1.2 to 1 with no fade, a count rolls, the flame grows", () => {
    const css = readFileSync(resolve(pkg, "src/v2/v2.css"), "utf8");
    expect(css).toMatch(/@keyframes pl-pop \{[^\n]*scale\(1\)[^\n]*scale\(var\(--pl-peak, 1\.2\)\)[^\n]*scale\(1\)/);
    expect(css.match(/@keyframes pl-pop \{[^\n]*/)![0]).not.toMatch(/opacity/);
    expect(css).toMatch(/@keyframes pl-roll \{[^\n]*translateY\(6px\)/);
    expect(css).toMatch(/@keyframes pl-grow \{[^\n]*scale\(0\.92\)/);
    const { container } = render(<Pop motionId="reaction-burst" trigger={1}>x</Pop>);
    expect(container.querySelector(".pl-pop")).toBeTruthy();
  });
  it("a count rolls on a reaction and the Stamp plays on mount", () => {
    const { container, rerender } = render(<Pop motionId="count-tick" trigger={1}>1</Pop>);
    expect(container.querySelector(".pl-roll")).toBeNull();
    rerender(<Pop motionId="count-tick" trigger={2}>2</Pop>);
    expect((container.querySelector(".pl-roll") as HTMLElement).style.getPropertyValue("--pl-dur")).toBe("180ms");
    const stamp = render(<Pop motionId="stamp-earned" trigger="a">x</Pop>);
    expect(stamp.container.querySelector(".pl-land")).toBeTruthy();
    const peak = render(<Pop motionId="reaction-burst" trigger={1}>x</Pop>);
    peak.rerender(<Pop motionId="reaction-burst" trigger={2}>x</Pop>);
    expect((peak.container.querySelector(".pl-bounce") as HTMLElement).style.getPropertyValue("--pl-peak")).toBe("1.2");
  });
});
