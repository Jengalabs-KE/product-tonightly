// jsdom cannot make text larger, so this reads the field's own style: it has a least height and no fixed one.
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { SearchField, ThemeProvider } from "../src/v2";

it("the search field grows with its text at large text sizes", () => {
  render(<ThemeProvider theme="light"><SearchField /></ThemeProvider>);
  const field = screen.getByRole("button", { name: "Ask Plansy" }).parentElement as HTMLElement;
  expect([field.style.height, field.style.minHeight]).toEqual(["", "44px"]);
});
