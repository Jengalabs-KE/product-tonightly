// pui03 round 1, #6: no flag puts a friend's face or name on a shared card. Fixtures are made up.
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ExploreCard, ThemeProvider, type ExploreCardProps } from "../src/v2";

const draw = (props: Partial<ExploreCardProps>) =>
  render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} {...props} /></ThemeProvider>);

it("#6 faces marked personal: false are still not drawn or spoken on a shared card", () => {
  for (const audience of [{ shared: true, personalised: true }, { personalised: true }, { shared: false }, {}]) {
    for (const people of [[{ name: "Kamau" }], []]) {
      const { container, unmount } = draw({ social: { people, text: "Kamau went", personal: false }, ...audience });
      expect(container.innerHTML).not.toContain("Kamau");
      unmount();
    }
  }
});

it("#6 a line that is about nobody has its own prop, and shows on any card", () => {
  const { container } = draw({ social: { publicText: "Hosted by the venue" }, shared: true });
  expect(container.textContent).toContain("Hosted by the venue");
  expect(container.querySelector('[role="group"]')?.getAttribute("aria-label")).toContain("Hosted by the venue.");
  expect(container.querySelector('[role="img"]')).toBeNull();
});
