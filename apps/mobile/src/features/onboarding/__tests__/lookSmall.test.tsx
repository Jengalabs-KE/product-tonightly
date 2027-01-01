// The first visit and sign-up after the designer's review: nothing moves as a page fills in, an error stands under its
// own field, and words never touch the edge of their card. Made-up data only.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { router } from "@/src/shell/__tests__/setup";
import { themeColors } from "@/src/ui";
import { NoAccountMe } from "../NoAccountMe";
import { FirstOpenScreen } from "../screens/FirstOpen";
import { NameScreen } from "../screens/Name";
import { WelcomeScreen } from "../screens/Welcome";
import { CodeCells } from "../v3";
import { togglePhoneSave } from "../phoneKept";
import { recordTerms } from "../terms";
import { harness } from "./harness";

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => false);
});
afterEach(cleanup);

/** The look a browser gives it, whatever the style is written as. */
const look = (el: Element) => getComputedStyle(el);

it("Welcome keeps the room of the line about this phone until it has read what is kept, and then says it once", async () => {
  const h = await harness({ signedIn: false });
  await togglePhoneSave(h.kv, { kind: "place", placeId: "cccccccc-0000-4000-8000-000000000001" } as never, "Made-up Garden");
  render(h.wrap(<WelcomeScreen />));
  const line = screen.getByTestId("kept-line");
  // Drawn with its height, unseen: a line that is not so for this phone is never read and then changed.
  expect(line.textContent).toBeTruthy();
  expect(look(line).opacity).toBe("0");
  await waitFor(() => expect(look(line).opacity).toBe("1"));
  expect(line.textContent).toBe("You have 1 save on this phone. It moves to your account.");
});

it.each(["light", "dark"] as const)("the first moment stands on the same dark panel as the top of Welcome, %s", async (theme) => {
  const h = await harness({ signedIn: false, theme });
  render(h.wrap(<FirstOpenScreen holdMs={60_000} />));
  const page = screen.getByTestId("first-open");
  const probe = document.createElement("i");
  probe.style.backgroundColor = themeColors.dark.bg;
  expect(look(page).backgroundColor).toBe(probe.style.backgroundColor);
  expect(screen.getByText("Everyone's in.")).toBeTruthy();
});

it("a name that is not saved: the error stands in the field's own part, once, and goes as you type", async () => {
  const h = await harness({ newAccount: true });
  await recordTerms(h.kv, (h.deps.session.getState() as { user: { id: string } }).user.id, { version: "made-up", acceptedAt: "2026-12-08T09:00:00.000Z" });
  render(h.wrap(<NameScreen />));
  const field = await screen.findByTestId("name-input");
  fireEvent.change(field, { target: { value: "Amani" } });
  // Agreed before, so the name is the only thing sent.
  await waitFor(() => expect(screen.getByTestId("next").getAttribute("aria-disabled")).not.toBe("true"));
  h.api.failNext(503, "unavailable", "Busy.");
  fireEvent.click(screen.getByTestId("next"));
  const error = await screen.findByText(/didn't work/);
  const label = screen.getByText("First name");
  // The label, the field and its error share one part; nothing else of the page is in it.
  expect(label.parentElement!.contains(field) && label.parentElement!.contains(error)).toBe(true);
  expect(screen.getAllByRole("alert").every((a) => label.parentElement!.contains(a))).toBe(true);
  fireEvent.change(field, { target: { value: "Aman" } });
  expect(screen.queryByText(/didn't work/)).toBeNull();
});

it("the six cells keep their size when one is next and when the code was wrong", async () => {
  const h = await harness({ signedIn: false });
  const widths = () => [0, 1, 2, 3, 4, 5].map((i) => look(screen.getByTestId(`code-cell-${i}`)).borderTopWidth);
  const { rerender } = render(h.wrap(<CodeCells value="12" onChange={() => undefined} />));
  const before = widths();
  expect(new Set(before).size).toBe(1);
  rerender(h.wrap(<CodeCells value="" error onChange={() => undefined} />));
  expect(widths()).toEqual(before);
});

it("Me without an account: the words of the first card stand 16 inside its edge", async () => {
  const h = await harness({ signedIn: false });
  render(h.wrap(<NoAccountMe />));
  const card = (await screen.findByText("On this phone only")).parentElement!;
  expect(look(card).paddingLeft).toBe("16px");
  expect(look(card).paddingTop).toBe("16px");
});
