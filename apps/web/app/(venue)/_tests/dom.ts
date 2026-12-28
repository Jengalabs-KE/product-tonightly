// A small browser for the venue page's component tests. jsdom is already a dev dependency of the web
// kit, so it is loaded from there and apps/web needs no new package.
import { createRequire } from "node:module";
import { act, type ReactNode } from "react";

const need = createRequire(new URL("../../../../../packages/ui-web/package.json", import.meta.url));
const { JSDOM } = need("jsdom") as { JSDOM: new (html: string, opts: object) => { window: Window & typeof globalThis } };

const GLOBALS = ["window", "self", "document", "navigator", "localStorage", "sessionStorage", "HTMLElement", "HTMLInputElement", "Node", "Event", "KeyboardEvent", "StorageEvent"] as const;

/** A fresh document, then the tree mounted in it. */
export async function mount(node: ReactNode) {
  const { window } = new JSDOM("<!doctype html><div id=root></div>", { url: "http://venue.test/" });
  for (const k of GLOBALS) Object.defineProperty(globalThis, k, { value: k === "window" || k === "self" ? window : window[k], configurable: true, writable: true });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  return render(node);
}

/** Mounts in the current document: what a reload does (storage stays, React state does not). */
export async function render(node: ReactNode) {
  const { createRoot } = await import("react-dom/client");
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(node));
  return { el, unmount: async () => { await act(async () => root.unmount()); el.remove(); } };
}

/** Lets answers, imports and effects land. */
export const settle = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });

export async function until(ok: () => unknown, what = "the page") {
  for (let i = 0; i < 200; i++) {
    if (ok()) return;
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  }
  throw new Error(`Timed out waiting for ${what}: ${document.body.textContent?.slice(0, 400)}`);
}

export async function press(on: Element, key: string, held: KeyboardEventInit = {}) {
  const e = new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...held });
  await act(async () => { on.dispatchEvent(e); });
  return e;
}

export async function click(on: Element) {
  await act(async () => { (on as HTMLElement).click(); });
  await settle();
}

export async function type(on: Element, value: string) {
  const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { set.call(on, value); on.dispatchEvent(new window.Event("input", { bubbles: true })); });
}

export const button = (text: string) => {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`No button "${text}": ${document.body.textContent?.slice(0, 400)}`);
  return found;
};
