// M3-06: the app's shared press and the parts on it. Each answers a touch, plays the right haptic once, and under
// Reduce Motion keeps the dim and drops the scale (design/MOTION.md).
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HapticsProvider, MOTION, Pressable as KitPressable, ReduceMotionProvider, ThemeProvider } from "@tonightly/ui-native/v2";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Chip, IconButton, Pressable, SearchField, SectionHeader, Segmented, SourceLine, Switch, Text } from "@/src/ui";

const played = vi.fn();
beforeEach(() => played.mockClear());
afterEach(() => cleanup());

function show(ui: ReactNode, reduced = false) {
  return render(<ThemeProvider theme="light"><HapticsProvider engine={played}><ReduceMotionProvider on={reduced}>{ui}</ReduceMotionProvider></HapticsProvider></ThemeProvider>);
}
const opacity = (el: HTMLElement) => Number(el.style.opacity || "1");
const scale = (el: HTMLElement) => Number(/scale\(([\d.]+)\)/.exec(el.style.transform)?.[1] ?? "1");
const press = (el: HTMLElement) => fireEvent.mouseDown(el, { button: 0 });
const release = (el: HTMLElement) => fireEvent.mouseUp(el, { button: 0 });
const noop = () => undefined;

it("the app's Pressable is the kit's: there is one", () => expect(Pressable).toBe(KitPressable));

describe("every part answers a touch", () => {
  const PARTS: Array<[string, ReactNode, boolean]> = [
    ["Button", <Button key="b" onPress={noop}>Go</Button>, true],
    ["IconButton", <IconButton key="i" icon="plus" label="Go" onPress={noop} />, true],
    ["Chip", <Chip key="c" onPress={noop}>Go</Chip>, true],
    ["Segmented", <Segmented key="s" label="Pick" value="a" onChange={noop} options={[{ value: "a", label: "A" }]} />, false],
    ["Switch", <Switch key="w" label="Go" checked={false} />, false],
    ["SearchField", <SearchField key="f" onPress={noop} />, false],
    ["See all", <SectionHeader key="h" title="Bars" onSeeAll={noop} />, false],
    ["Open source", <SourceLine key="l" source="a page" href="https://example.org" />, false],
  ];
  it.each(PARTS)("%s", async (_name, ui, scales) => {
    const { container } = show(ui);
    const el = container.querySelector<HTMLElement>('[role="button"],[role="tab"],[role="switch"],[role="link"],button,a')!;
    press(el);
    await waitFor(() => expect(opacity(el)).toBeCloseTo(MOTION.pressOpacity, 2));
    expect(scale(el)).toBeCloseTo(scales ? MOTION.pressScale : 1, 2);
    release(el);
    await waitFor(() => expect(opacity(el)).toBeCloseTo(1, 2));
  });

  it("Reduce Motion: the dim stays, the scale goes", async () => {
    show(<Button onPress={noop}>Go</Button>, true);
    const el = screen.getByRole("button");
    press(el);
    await waitFor(() => expect(opacity(el)).toBeCloseTo(MOTION.pressOpacity, 2));
    expect(scale(el)).toBe(1);
    release(el);
  });

  it("a disabled or busy button does not answer", async () => {
    const onPress = vi.fn();
    show(<Button disabled onPress={onPress}>Go</Button>);
    const el = screen.getByRole("button");
    press(el);
    await act(() => new Promise((r) => setTimeout(r, 120)));
    expect(opacity(el)).toBeCloseTo(0.4, 2);
    release(el);
    fireEvent.click(el);
    expect(onPress).not.toHaveBeenCalled();
    expect(played).not.toHaveBeenCalled();
  });
});

describe("haptics follow the table in design/MOTION.md", () => {
  it.each([
    ["filled button", <Button key="1" onPress={noop}>Go</Button>, ["light"]],
    ["tinted button", <Button key="2" kind="tinted" onPress={noop}>Go</Button>, []],
    ["chip", <Chip key="3" onPress={noop}>Go</Chip>, ["selection"]],
    ["icon button", <IconButton key="4" icon="plus" label="Go" onPress={noop} />, []],
    ["switch", <Switch key="5" label="Go" checked={false} onChange={noop} />, ["selection"]],
    ["See all", <SectionHeader key="6" title="Go" onSeeAll={noop} />, []],
    ["plain Pressable", <Pressable key="7" role="button" onPress={noop}><Text>Go</Text></Pressable>, []],
  ] as Array<[string, ReactNode, string[]]>)("%s", (_name, ui, kinds) => {
    const { container } = show(ui);
    fireEvent.click(container.querySelector('[role="button"],[role="switch"],[role="link"],button,a')!);
    expect(played.mock.calls.map((c) => c[0])).toEqual(kinds);
  });

  it("a segment: selection when the choice changes, nothing on the one already chosen", () => {
    const onChange = vi.fn();
    show(<Segmented label="Pick" value="a" onChange={onChange} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />);
    fireEvent.click(screen.getByRole("tab", { name: "A" }));
    expect(played).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "B" }));
    expect(played.mock.calls).toEqual([["selection"]]);
    expect(onChange).toHaveBeenLastCalledWith("b");
  });
});

describe("thumbs", () => {
  function Seg() {
    const [v, setV] = useState("a");
    return <Segmented label="Pick" value={v} onChange={setV} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }]} />;
  }
  const thumbOf = () => screen.getByRole("tablist").querySelector<HTMLElement>("[aria-hidden]")!;
  const x = (el: HTMLElement) => parseFloat(/translateX\(([-\d.]+)/.exec(el.style.transform)?.[1] ?? "0");

  it("the segment thumb slides: it passes through the middle and lands on the choice", async () => {
    show(<Seg />);
    const seen: number[] = [];
    fireEvent.click(screen.getByRole("tab", { name: "B" }));
    await waitFor(() => { seen.push(x(thumbOf())); expect(x(thumbOf())).toBeCloseTo(100, 0); }, { interval: 8 });
    expect(seen.some((v) => v > 1 && v < 99)).toBe(true);
    expect(screen.getByRole("tab", { name: "B" }).getAttribute("aria-selected")).toBe("true");
  });

  it("Reduce Motion: the thumb is there at once and fades in", async () => {
    show(<Seg />, true);
    fireEvent.click(screen.getByRole("tab", { name: "B" }));
    const seen: number[] = [];
    await waitFor(() => { seen.push(x(thumbOf())); expect(x(thumbOf())).toBe(100); expect(opacity(thumbOf())).toBeCloseTo(1, 2); }, { interval: 8 });
    expect(seen.every((v) => v === 0 || v === 100)).toBe(true);
  });

  it("the switch thumb slides 20 points", async () => {
    function Sw() {
      const [on, setOn] = useState(false);
      return <Switch label="Low data" checked={on} onChange={setOn} />;
    }
    show(<Sw />);
    const el = screen.getByRole("switch");
    fireEvent.click(el);
    const thumb = el.querySelector<HTMLElement>("[aria-hidden] > *")!;
    await waitFor(() => expect(x(thumb)).toBeCloseTo(20, 0));
    expect(el.getAttribute("aria-checked")).toBe("true");
  });
});
