// @vitest-environment jsdom
// After "Show more" the keyboard is on the first new card, also when the button has gone. Every place here is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShowMore } from "../components/ShowMore";

vi.mock("../lib/LinkWait", () => ({ LinkWait: () => null }));
let root: Root;
let box: HTMLElement;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => { await act(async () => root.unmount()); box.remove(); });

const draw = (n: number) => act(async () => root.render(
  <>
    <div className="c-places">{Array.from({ length: n }, (_, i) => <a key={i} className="tn-stretch" href={`#${i + 1}`}>Test Place {i + 1}</a>)}</div>
    <ShowMore href={n < 24 ? "#more" : null} shown={n} of="24+" />
  </>,
));

describe("Show more", () => {
  it("goes on to the first new card and says the count, on the last step too", async () => {
    await draw(12);
    const more = box.querySelector<HTMLElement>(".c-more-row a")!;
    more.addEventListener("click", (e) => e.preventDefault());
    more.focus();
    await act(async () => more.click());
    await draw(24);
    expect(box.querySelector(".c-more-row")).toBeNull();
    expect(document.activeElement?.textContent).toBe("Test Place 13");
    expect(box.querySelector('[role="status"]')!.textContent).toBe("24 of 24+ places shown");
  });

  it("leaves the keyboard alone when nobody pressed it", async () => {
    await draw(12);
    await draw(24);
    expect(document.activeElement).toBe(document.body);
  });
});
