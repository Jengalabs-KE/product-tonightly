// pui03 round 1, #13: nothing to buy or book on a sold out or cancelled card. Fixtures are made up.
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ExploreCard, ThemeProvider, exploreCardStories } from "../src/v2";
import { StoryFrame } from "../src/v2/stories";

const noop = () => undefined;

it("#13 sold out and cancelled drop Book and Get tickets; other actions and warnings keep theirs", () => {
  for (const [kind, name] of [["event", "Get tickets"], ["place", "Book"]] as const) {
    for (const [warning, offered] of [["sold-out", false], ["cancelled", false], ["not-rechecked", true], ["hours-stale", true]] as const) {
      const { unmount } = render(<ThemeProvider theme="light"><ExploreCard kind={kind} title="Jazz on the Terrace" meta="Sat 20:00" photo={null} warning={warning} onBook={noop} onTickets={noop} onPlanThis={noop} onSave={noop} /></ThemeProvider>);
      expect(screen.queryByRole("button", { name }) !== null, `${kind} ${warning}`).toBe(offered);
      expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
      unmount();
    }
  }
});

it("#13 the sold out event story offers no tickets", () => {
  const story = exploreCardStories.find((s) => s.id === "ExploreCard-event-warning")!;
  render(<StoryFrame story={story} theme="light" />);
  expect(screen.getByText("Sold out")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Get tickets" })).toBeNull();
});
