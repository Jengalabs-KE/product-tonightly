// Two faults of a sheet: its last button cut at the bottom edge, and the keyboard left up after it closed.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Keyboard } from "react-native";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Sheet as FitSheet, ThemeProvider as KitThemeProvider, Text as KitText } from "../src";
import { PhoneBottomProvider, Sheet, Text, ThemeProvider } from "../src/v2";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const fit = (open: boolean, onClose: () => void = () => undefined) => (
  <KitThemeProvider theme="light" fonts="system">
    <FitSheet open={open} title="Join" onClose={onClose}><KitText>Code</KitText><Button full>Join the plan</Button></FitSheet>
  </KitThemeProvider>
);
const tall = (open: boolean) => (
  <ThemeProvider theme="light"><Sheet open={open} title="Join" onClose={() => undefined}><Text>Code</Text></Sheet></ThemeProvider>
);
const KITS = [["as tall as its content", fit], ["the newer kit's", tall]] as const;

describe("the last button of the sheet as tall as its content is not on the edge that cuts", () => {
  it.each([0, 48])("phone buttons of %i", (inset) => {
    render(<PhoneBottomProvider value={inset}>{fit(true)}</PhoneBottomProvider>);
    const scroll = screen.getByTestId("sheet-scroll");
    const content = scroll.firstElementChild as HTMLElement;
    expect(content.contains(screen.getByText("Join the plan"))).toBe(true);
    expect(content.style.paddingBottom).toBe("8px");
    // Taken from the panel's own padding, so the sheet is no taller and the button no higher.
    expect((scroll.parentElement as HTMLElement).style.marginBottom).toBe("-8px");
  });
});

describe.each(KITS)("closing the sheet %s puts the keyboard away", (_name, sheet) => {
  it("when its screen closes it", () => {
    const dismiss = vi.spyOn(Keyboard, "dismiss");
    const view = render(sheet(true));
    expect(dismiss).not.toHaveBeenCalled();
    view.rerender(sheet(false));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("when its screen takes it away", () => {
    const dismiss = vi.spyOn(Keyboard, "dismiss");
    render(sheet(true)).unmount();
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});

it("a sheet that was never open leaves the keyboard alone", () => {
  const dismiss = vi.spyOn(Keyboard, "dismiss");
  render(fit(false)).unmount();
  expect(dismiss).not.toHaveBeenCalled();
});

it("the Close button puts the keyboard away", () => {
  const dismiss = vi.spyOn(Keyboard, "dismiss");
  const view = render(fit(true, () => view.rerender(fit(false))));
  fireEvent.click(screen.getAllByRole("button", { name: "Close" }).at(-1)!);
  expect(dismiss).toHaveBeenCalled();
});
