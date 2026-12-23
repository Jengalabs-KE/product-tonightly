// pui03 round 1, #4: a warning value this build has no words for. Fixtures are made up.
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { ExploreCard, ThemeProvider, cardTag, type ExploreCardWarning } from "../src/v2";

const BUZZ = { pill: "Selling fast", spoken: "Selling fast." };

it("#4 an unknown warning still draws a warning tag, never buzz, Unconfirmed or New", () => {
  for (const odd of ["closed-down", "constructor", "toString"]) {
    const warning = odd as ExploreCardWarning;
    expect(cardTag({ warning, buzz: BUZZ, unconfirmed: true, isNew: true })).toEqual({ kind: "warning", text: "Check before you go", spoken: "Check before you go" });
  }
  const { container } = render(<ThemeProvider theme="light"><ExploreCard kind="place" title="Lantern House" meta="Westlands" photo={null} isNew warning={"flooded" as ExploreCardWarning} /></ThemeProvider>);
  expect(container.querySelector('[data-testid="xc-tag"]')?.textContent).toBe("Check before you go");
  expect(container.querySelector('[role="group"]')?.getAttribute("aria-label")).toContain("Check before you go.");
});
