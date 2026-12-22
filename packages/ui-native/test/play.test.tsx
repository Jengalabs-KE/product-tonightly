import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  CrewBoard, DropCard, HapticsProvider, LEVELS, MOTIONS, playsOnMount, popShape, NewFromFriendsPill, PLAY_COPY, Pop, ReactionBar, SAMPLE_BOARD, SAMPLE_DROP_WRAPPED, SAMPLE_REACTIONS,
  SAMPLE_STAMP, StampEarned, StreakCard, SAMPLE_STREAK, ThemeProvider, XP_RULES, countdownText, levelName, levelProgress, motionPlan, reactionLine, sortBoard,
  themeColors, tokens,
} from "../src/v2";
import { StoryFrame, stories } from "../src/v2/stories";
import { PLAY_TRIAD } from "../src/v2/playStories";

const story = (id: string) => {
  const found = stories.find((x) => x.id === id);
  if (!found) throw new Error(`no story ${id}`);
  return found;
};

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
        expect(container.textContent!.length).toBeGreaterThan(0);
        unmount();
      }
    });
  }

  it("light and dark render with each theme's own colours", () => {
    const light = render(<StoryFrame story={story("ReactionBar-default")} theme="light" />).container.innerHTML;
    const dark = render(<StoryFrame story={story("ReactionBar-default")} theme="dark" />).container.innerHTML;
    expect(light).not.toBe(dark);
    expect(themeColors.light["primary-soft"]).not.toBe(themeColors.dark["primary-soft"]);
  });

  it("empty states say what to do, never shame", () => {
    render(<StoryFrame story={story("StreakCard-empty")} theme="light" />);
    expect(screen.getByText(PLAY_COPY.streakEmpty)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Start a plan" })).toBeTruthy();
    for (const line of Object.values(PLAY_COPY)) expect(line).not.toMatch(/\blast\b|broke|lost your|you failed/i);
  });
});

describe("play: reactions", () => {
  it("a tap fills the reaction, ticks the count up and plays a light haptic; a second tap takes it back", () => {
    const engine = vi.fn();
    const onToggle = vi.fn();
    render(<HapticsProvider engine={engine}><ReactionBar reactions={SAMPLE_REACTIONS} onToggle={onToggle} reduceMotion /></HapticsProvider>);
    const helpful = screen.getByRole("button", { name: "Helpful, 4" });
    expect(helpful.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(helpful);
    expect(screen.getByRole("button", { name: "Helpful, 5" }).getAttribute("aria-pressed")).toBe("true");
    expect(engine).toHaveBeenCalledWith("light");
    expect(onToggle).toHaveBeenLastCalledWith("helpful", true);
    fireEvent.click(screen.getByRole("button", { name: "Helpful, 5" }));
    expect(screen.getByRole("button", { name: "Helpful, 4" })).toBeTruthy();
    expect(onToggle).toHaveBeenLastCalledWith("helpful", false);
  });

  it("with no reactions yet shows the three pills without counts", () => {
    render(<ReactionBar reactions={[]} />);
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Yummy, 0", "Helpful, 0", "Found it, 0"]);
  });

  it("the summary line uses real counts", () => {
    expect(reactionLine("Wanjiru", 12)).toBe("Wanjiru and 11 others found this yummy");
    // Real counts with no friend to name (round 3 major): never "1 person" for 12.
    expect(reactionLine(undefined, 1)).toBe("1 person found this yummy");
    expect(reactionLine(undefined, 12)).toBe("12 people found this yummy");
    expect(reactionLine("", 3)).toBe("3 people found this yummy");
    expect(reactionLine("Wanjiru", 2, "helpful")).toBe("Wanjiru and 1 other found this helpful");
    expect(reactionLine("Wanjiru", 1)).toBe("Wanjiru found this yummy");
    expect(reactionLine(undefined, 0)).toBe("");
  });
});

describe("play: live feed", () => {
  it("the new-from-friends pill shows nothing at 0 and never buzzes on arrival", () => {
    const engine = vi.fn();
    const { container } = render(<HapticsProvider engine={engine}><NewFromFriendsPill count={0} /></HapticsProvider>);
    expect(container.innerHTML).toBe("");
    render(<HapticsProvider engine={engine}><NewFromFriendsPill count={3} reduceMotion /></HapticsProvider>);
    expect(screen.getByRole("button", { name: "3 new from friends. Show" })).toBeTruthy();
    expect(engine).not.toHaveBeenCalled();
  });
});

describe("play: the drop", () => {
  it("wrapped shows the real countdown; ready shows Unwrap with a medium haptic", () => {
    render(<DropCard drop={SAMPLE_DROP_WRAPPED} />);
    expect(screen.getByText("01:12:40")).toBeTruthy();
    const engine = vi.fn();
    const onUnwrap = vi.fn();
    render(<HapticsProvider engine={engine}><DropCard drop={{ ...SAMPLE_DROP_WRAPPED, countdown: undefined }} onUnwrap={onUnwrap} /></HapticsProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Unwrap" }));
    expect(engine).toHaveBeenCalledWith("medium");
    expect(onUnwrap).toHaveBeenCalled();
  });

  it("no drop today says why", () => {
    render(<DropCard drop={null} />);
    expect(screen.getByText(PLAY_COPY.dropEmpty)).toBeTruthy();
  });

  it("countdown text pads and never goes negative", () => {
    expect(countdownText([1, 2, 3])).toBe("01:02:03");
    expect(countdownText([0, -1, 5])).toBe("00:00:05");
  });
});

describe("play: Stamp earned", () => {
  it("plays one success haptic and shows no confetti, with or without Reduce Motion", () => {
    const engine = vi.fn();
    const { container, unmount } = render(<HapticsProvider engine={engine}><ThemeProvider theme="light"><StampEarned stamp={SAMPLE_STAMP} /></ThemeProvider></HapticsProvider>);
    expect(engine).toHaveBeenCalledTimes(1);
    expect(engine).toHaveBeenCalledWith("success");
    const withConfetti = container.querySelectorAll("[aria-hidden]").length;
    unmount();
    const calm = render(<StampEarned stamp={SAMPLE_STAMP} reduceMotion />).container.querySelectorAll("[aria-hidden]").length;
    expect(calm).toBe(withConfetti);
    expect(screen.getByRole("img", { name: "Rooftop regular Stamp" })).toBeTruthy();
    expect(screen.getByText("Kamau and Zara have this Stamp too")).toBeTruthy();
  });
});

describe("play: crew board", () => {
  it("orders by XP, marks you, and never shows a drop in red", () => {
    render(<CrewBoard rows={[...SAMPLE_BOARD].reverse()} reduceMotion />);
    expect(sortBoard(SAMPLE_BOARD).map((r) => r.person.name)).toEqual(["Wanjiru", "Amani", "Kamau", "Achieng", "Brian"]);
    expect(screen.getByLabelText("2. You, 590 XP, up 2")).toBeTruthy();
    expect(screen.getByLabelText("3. Kamau, 455 XP, down 1")).toBeTruthy();
    const html = document.body.innerHTML.toLowerCase();
    for (const red of [tokens.theme.light.error, tokens.color.status.error, tokens.color.status["error-300"]]) {
      expect(html).not.toContain(red.toLowerCase());
    }
  });
});

describe("play: streak", () => {
  it("speaks the count and the weeks", () => {
    render(<StreakCard streak={SAMPLE_STREAK} reduceMotion />);
    expect(screen.getByRole("group", { name: "Amani's crew streak: 3 Fridays in a row" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "5 of the last 9 weeks counted" })).toBeTruthy();
  });
});

describe("play: rules from MOTION-AND-PLAY.md", () => {
  it("has the 14 motions, with token durations", () => {
    expect(MOTIONS).toHaveLength(14);
    const durations = new Set(Object.values(tokens.motion.duration).map((d) => parseInt(d, 10)));
    expect(durations).toEqual(new Set([120, 150, 180, 240, 300, 350]));
  });

  it("money and booking never bounce; passive updates never buzz", () => {
    expect(motionPlan("booking-pass", false).easing).toBe("enter");
    expect(MOTIONS.find((m) => m.id === "booking-pass")!.pop).toBe(false);
    for (const id of ["count-tick", "new-pill", "skeleton"]) expect(MOTIONS.find((m) => m.id === id)!.haptic).toBeNull();
  });

  it("Reduce Motion swaps every motion for a fade of 100 to 250 ms", () => {
    for (const m of MOTIONS) {
      const p = motionPlan(m.id, true);
      expect(p.fadeOnly).toBe(true);
      expect(p.duration).toBeGreaterThanOrEqual(100);
      expect(p.duration).toBeLessThanOrEqual(250);
    }
    expect(() => motionPlan("nope", false)).toThrow();
  });

  it("XP is for going out and Takes, never ratings, money or opening the app", () => {
    expect(XP_RULES.find((r) => r.id === "night")!.xp).toBe(100);
    expect(XP_RULES.find((r) => r.id === "take")!.xp).toBe(60);
    for (const r of XP_RULES) expect(`${r.title} ${r.sub}`).not.toMatch(/rating|buy|pay|open the app|scroll/i);
  });

  it("levels run Newcomer to Local legend, per area", () => {
    expect(LEVELS.map((l) => l.name)).toEqual(["Newcomer", "Explorer", "Regular", "Insider", "Local legend"]);
    expect([1, 3, 7, 9, 12, 40].map(levelName)).toEqual(["Newcomer", "Explorer", "Regular", "Insider", "Local legend", "Local legend"]);
    expect(levelProgress({ xp: 1240, nextAt: 1500 })).toBeCloseTo(0.827, 2);
    expect(levelProgress({ xp: 10, nextAt: 0 })).toBe(0);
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

describe("play: rule 10 motions on screen (native)", () => {
  it("the Stamp is already landing when it mounts: 1.12 and transparent", () => {
    // Server render: no effects run, so this is the first frame the user sees.
    const html = renderToString(<ThemeProvider theme="light"><Pop motionId="stamp-earned" trigger="a">x</Pop></ThemeProvider>);
    expect(html).toMatch(/scale\(1\.12/);
    expect(html).toMatch(/opacity:\s?0/);
    // A reaction pops without a fade: opacity stays 1 on its first frame.
    expect(renderToString(<ThemeProvider theme="light"><Pop motionId="reaction-burst" trigger={0}>x</Pop></ThemeProvider>)).toMatch(/opacity:\s?1/);
  });
  it("a reaction count rolls when it changes", () => {
    const src = readFileSync(resolve(__dirname, "../src/v2/playParts.tsx"), "utf8");
    expect(src).toMatch(/<Pop motionId="count-tick"[^>]*shape=\{\{ kind: "roll" \}\}[^>]*trigger=\{r\.count\}|<Pop motionId="count-tick" trigger=\{r\.count\}/);
  });
});
