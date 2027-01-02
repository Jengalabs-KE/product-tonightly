// @vitest-environment jsdom
// A part that comes between the drawing of the page and its effects is drawn too, not only at the next look.
import { act, useLayoutEffect, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { later } from "./later";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => document.body.replaceChildren());

describe("a part that loads after the page", () => {
  it("is drawn when it comes in the gap before the page's effects run", () => {
    // Answers at once, so that the moment is exact.
    const now = (c: ComponentType<object>) => ({ then: (ok: (c: ComponentType<object>) => void) => { ok(c); return Promise.resolve(); } }) as unknown as Promise<ComponentType<object>>;
    const Part = later(() => now(() => <a href="/night">Open the night</a>), <p>Waiting</p>);
    // Another place on the page asks for the same part.
    const Other = () => { useLayoutEffect(() => { void Part.preload(); }, []); return null; };
    const box = document.body.appendChild(document.createElement("div"));
    const root = createRoot(box);
    act(() => root.render(<><Part /><Other /></>));
    expect(box.textContent).toBe("Open the night");
    act(() => root.unmount());
  });
});
