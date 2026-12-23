// pui03 round 1, #7: an unrated place is not "0.0". Fixtures are made up.
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ExploreCard, ThemeProvider } from "../src/v2";

it("#7 a rating is drawn and spoken only from 1 to 5 with at least one rating behind it", () => {
  const drawn = (rating: number, count: number) => {
    const { container, unmount } = render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} social={{ rating, source: "Plansy", count }} /></ThemeProvider>);
    const all = `${container.textContent} ${container.querySelector('[role="group"]')?.getAttribute("aria-label")}`;
    unmount();
    return /Plansy/.test(all);
  };
  for (const [rating, count] of [[0, 0], [0, 12], [0.5, 3], [4.5, 0], [4.5, -1], [4.5, 0.4], [4.5, Number.NaN]] as const) {
    expect(drawn(rating, count), `${rating} from ${count}`).toBe(false);
  }
  expect(drawn(1, 1)).toBe(true);
  expect(drawn(5, 1)).toBe(true);
});
