/** A part that helps is held for a second only when it moved itself. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useHeld } from "../useHeld";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
type P = { at: number | null; what?: string; first?: number; was?: number | null };
const held = (initialProps: P) => renderHook(({ at, what, first, was }: P) => useHeld(at, what, { first, was }), { initialProps });

it("answers from the first drawing on, and the first time its place is known is no move", () => {
  const h = held({ at: null });
  expect(h.result.current).toBe(false);
  h.rerender({ at: 200 });
  expect(h.result.current).toBe(false);
  h.rerender({ at: 201 });
  expect(h.result.current).toBe(false);
});

it("moved: held in the same drawing, for a second, counted again when it moves again", () => {
  const h = held({ at: 200 });
  h.rerender({ at: 240 });
  expect(h.result.current).toBe(true);
  pass(900);
  h.rerender({ at: 260 });
  pass(900);
  expect(h.result.current).toBe(true);
  pass(100);
  expect(h.result.current).toBe(false);
});

it("something else in its place: held, wherever it stands", () => {
  const h = held({ at: 200, what: "a" });
  h.rerender({ at: 200, what: "b" });
  expect(h.result.current).toBe(true);
  pass(1000);
  expect(h.result.current).toBe(false);
});

it("after the waiting page: at once where it stood there, and a second later where it did not", () => {
  const same = held({ at: null, first: 600, was: 300 });
  expect(same.result.current).toBe(true);
  same.rerender({ at: 300, first: 600, was: 300 });
  expect(same.result.current).toBe(false);
  const moved = held({ at: null, first: 600, was: 300 });
  moved.rerender({ at: 330, first: 600, was: 300 });
  pass(700);
  expect(moved.result.current).toBe(true);
  pass(300);
  expect(moved.result.current).toBe(false);
});
