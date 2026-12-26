// With Android's keyboard up and large text, a short form's last button lay below the sheet's edge.
// jsdom has no layout: every box gets a made-up size, and the test says when it is measured again.
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { Keyboard, Platform, TextInput } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Sheet, ThemeProvider } from "../src";

let height = 800;
for (const side of ["offsetWidth", "offsetHeight"] as const) Object.defineProperty(HTMLElement.prototype, side, { configurable: true, get: () => height });
const watched = new Map<Element, () => void>();
window.ResizeObserver = class {
  constructor(private cb: ResizeObserverCallback) {}
  observe(target: Element) {
    const tell = () => this.cb([{ target } as ResizeObserverEntry], this as unknown as ResizeObserver);
    watched.set(target, tell);
    queueMicrotask(tell);
  }
  unobserve() {}
  disconnect() {}
};
const relayout = () => act(async () => { watched.forEach((f) => f()); await new Promise((r) => setTimeout(r, 30)); });

const was = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, "OS", { value: os, configurable: true, writable: true });
let heard: Record<string, ((e?: unknown) => void) | undefined>;
const scrolled = vi.fn();

beforeEach(() => {
  on("android");
  height = 800;
  heard = {};
  watched.clear();
  scrolled.mockClear();
  Object.assign(HTMLElement.prototype, { scroll: scrolled, scrollTo: scrolled });
  vi.spyOn(Keyboard, "addListener").mockImplementation(((name: string, f: (e?: unknown) => void) => {
    heard[name] = f;
    return { remove: () => { heard[name] = undefined; } };
  }) as unknown as typeof Keyboard.addListener);
});
afterEach(() => {
  cleanup();
  on(was);
  vi.restoreAllMocks();
});

async function open(endOnKeys?: boolean) {
  render(
    <ThemeProvider theme="light" fonts="system">
      <Sheet open title="Join" onClose={() => undefined} endOnKeys={endOnKeys}><Button full>Join the plan</Button></Sheet>
    </ThemeProvider>,
  );
  await relayout();
}
const keyboard = async () => {
  await act(async () => { heard.keyboardDidShow?.({ endCoordinates: { screenY: 500 } }); });
  height = 450;
  await relayout();
};

describe("the page behind a sheet, and the end of the sheet", () => {
  it("a field on the page gives up the focus as the sheet opens, and keeps what was typed", async () => {
    const at = (up: boolean) => (
      <ThemeProvider theme="light" fonts="system">
        <TextInput aria-label="Note" />
        <Sheet open={up} title="Join" onClose={() => undefined}><Button full>Join the plan</Button></Sheet>
      </ThemeProvider>
    );
    const { getByLabelText, rerender } = render(at(false));
    const field = getByLabelText("Note") as HTMLInputElement;
    act(() => field.focus());
    fireEvent.change(field, { target: { value: "Window table" } });
    expect(document.activeElement).toBe(field);
    rerender(at(true));
    await relayout();
    expect(document.activeElement).not.toBe(field);
    expect(field.value).toBe("Window table");
  });

  it("the keyboard is put away once as the sheet opens, and once as it closes", async () => {
    const dismiss = vi.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    const at = (up: boolean) => <ThemeProvider theme="light" fonts="system"><Sheet open={up} title="Join" onClose={() => undefined}><Button full>Join the plan</Button></Sheet></ThemeProvider>;
    const { rerender } = render(at(false));
    expect(dismiss).not.toHaveBeenCalled();
    rerender(at(true));
    expect(dismiss).toHaveBeenCalledTimes(1);
    await relayout();
    expect(dismiss).toHaveBeenCalledTimes(1);
    rerender(at(false));
    expect(dismiss).toHaveBeenCalledTimes(2);
  });

  it("in a browser the page's own field keeps it, as the browser gives it back", () => {
    on("web");
    const dismiss = vi.spyOn(Keyboard, "dismiss").mockImplementation(() => undefined);
    render(<ThemeProvider theme="light" fonts="system"><Sheet open title="Join" onClose={() => undefined}><Button full>Join the plan</Button></Sheet></ThemeProvider>);
    expect(dismiss).not.toHaveBeenCalled();
  });

  it("the part below the screen is placed from the panel's bottom, never by a share of its height", async () => {
    // A phone counts "100%" without the panel's padding: from the top it lay over the last 8 points of the button.
    const { getByTestId } = render(<ThemeProvider theme="light" fonts="system"><Sheet open title="Join" onClose={() => undefined}><Button full>Join the plan</Button></Sheet></ThemeProvider>);
    await relayout();
    const { top, bottom, height: tall } = getByTestId("sheet-below").style;
    expect([top, bottom, tall]).toEqual(["", "-400px", "400px"]);
  });
});

describe("a sheet that ends on its button", () => {
  it("scrolls to it when the keyboard comes up, and not before", async () => {
    await open(true);
    expect(scrolled).not.toHaveBeenCalled();
    await keyboard();
    expect(scrolled).toHaveBeenCalled();
  });

  it("any other sheet stays where it is", async () => {
    await open();
    await keyboard();
    expect(scrolled).not.toHaveBeenCalled();
  });
});
