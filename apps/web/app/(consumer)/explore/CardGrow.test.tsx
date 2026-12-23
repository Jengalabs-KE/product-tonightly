// @vitest-environment jsdom
// M6-11: only the tapped card shares a name with the page it opens. All names and ids are made up.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardGrow, GROW, markTapped } from "./CardGrow";

const reduce = vi.fn(() => false);
beforeEach(() => {
  reduce.mockReturnValue(false);
  window.matchMedia = ((q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" && reduce() })) as typeof window.matchMedia;
  document.body.innerHTML = `
    <article class="tn-card" id="one"><a class="tn-stretch" href="/places/p1/made-up-cafe">Made-up cafe</a><button type="button" id="save">Save</button></article>
    <article class="tn-card" id="two"><a class="tn-stretch" href="/events/e1/made-up-gig">Made-up gig</a></article>
    <a class="c-rowlink" id="row" href="/trending/p1">Row</a>
    <button type="button" class="ac" id="art">Art card</button>
    <article class="tn-card" id="list"><a href="/u1/places/p1/sources">Sources</a></article>
    <article class="tn-card" id="out"><a href="https://example.test/places/p1" target="_blank">Book</a></article>
    <a id="bare" href="/places/p2">A plain link</a>`;
  // jsdom cannot open pages: stop it trying, after the listener under test has run.
  document.body.addEventListener("click", (e) => e.preventDefault());
});
afterEach(() => document.removeEventListener("click", markTapped, true));

const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const nameOf = (s: string) => $(s).style.getPropertyValue("view-transition-name");
const named = () => [...document.querySelectorAll<HTMLElement>("*")].filter((el) => el.style.getPropertyValue("view-transition-name") === GROW).map((el) => el.id);
function tap(s: string, init: MouseEventInit = {}) {
  document.addEventListener("click", markTapped, true);
  $(s).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }));
}

describe("M6-11: the tapped card grows into its page", () => {
  it("names the tapped card and no other, and moves the name with the next tap", () => {
    tap("#one a");
    expect(named()).toEqual(["one"]);
    tap("#two a");
    expect(named()).toEqual(["two"]);
    tap("#row");
    expect(named()).toEqual(["row"]);
    tap("#art");
    expect(named()).toEqual(["art"]);
  });
  it("a page heading gives the name up to a card tapped on that page, so there is never two", () => {
    document.body.insertAdjacentHTML("afterbegin", '<h1 class="c-grow-to" id="head">Made-up page</h1>');
    tap("#two a");
    expect(nameOf("#head")).toBe("none");
    expect(named()).toEqual(["two"]);
    // A tap on something else gives the heading its name back from the style sheet.
    tap("#bare");
    expect(nameOf("#head")).toBe("");
  });
  it("leaves plain links, other sites, other pages, other buttons and new tabs alone", () => {
    for (const s of ["#bare", "#out a", "#list a", "#save"]) {
      tap(s);
      expect(named(), s).toEqual([]);
    }
    for (const key of ["metaKey", "ctrlKey", "shiftKey", "altKey"] as const) {
      tap("#one a", { [key]: true });
      expect(named(), key).toEqual([]);
    }
  });
  it("does nothing under Reduce Motion", () => {
    reduce.mockReturnValue(true);
    tap("#one a");
    expect(named()).toEqual([]);
  });
  it("listens once it is on the page, and draws nothing", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    await act(async () => root.render(<><CardGrow /><CardGrow /></>));
    expect(host.innerHTML).toBe("");
    $("#one a").dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    expect(named()).toEqual(["one"]);
    await act(async () => root.unmount());
  });
});
