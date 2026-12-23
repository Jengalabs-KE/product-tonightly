// pui03 round 1, #14: a button holds phrasing content only. Web only: the phone has no HTML. Fixtures are made up.
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { exploreCardStories } from "../src/v2";
import { StoryFrame } from "../src/v2/stories";

it("#14 the card's main button holds no block element, in any story", () => {
  let seen = 0;
  for (const story of exploreCardStories) {
    const { container, unmount } = render(<StoryFrame story={story} theme="light" />);
    for (const button of container.querySelectorAll("button.xc-main")) {
      seen += 1;
      expect([...button.querySelectorAll("div, p, h1, h2, h3, ul, li")].map((e) => e.className), story.id).toEqual([]);
    }
    unmount();
  }
  expect(seen).toBeGreaterThan(10);
});
