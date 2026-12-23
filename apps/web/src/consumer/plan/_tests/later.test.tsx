// @vitest-environment jsdom
// The parts of a plan page that load after the first screen: what shows while they are on the way,
// and that a failed fetch is tried again.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { later } from "../later";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe("a part that loads later", () => {
  it("shows the waiting words, then the part, after a failed fetch and a redraw", async () => {
    let tries = 0;
    const Part = ({ word }: { word: string }) => <b>{word}</b>;
    const Later = later<{ word: string }>(() => (++tries === 1 ? Promise.reject(new Error("made-up failure")) : Promise.resolve(Part)), "Loading");
    const box = document.createElement("div");
    const root = createRoot(box);
    await act(async () => root.render(<Later word="one" />));
    await settle();
    expect(box.textContent).toBe("Loading");
    await act(async () => root.render(<Later word="two" />));
    await settle();
    expect(box.textContent).toBe("two");
    await act(async () => root.unmount());
  });
});
