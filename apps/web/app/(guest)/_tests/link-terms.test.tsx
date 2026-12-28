// @vitest-environment jsdom
// Signing in on a plan or party link: a full account that the API has no answer to the terms from is asked there, once,
// with the words and the call of the main sign-in. A guest is never asked. The API is a stub; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "../../../src/consumer/session/onboarding";
import { _resetApiForTests } from "../_lib/api";
import { _resetStoreForTests, readSession } from "../_lib/store";
import { SignIn } from "../_components/SignIn";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "u-made-up";
const KEY = `tonightly.terms.${ID}`;
const TERMS = { document: "terms_of_use", version: TERMS_VERSION };
let root: Root;
let box: HTMLElement;
let sent: { body: unknown; auth: string | null }[];
let calls: string[];
let down: boolean;
let over: Record<string, unknown>;
const onSignedIn = vi.fn();

/** Each look follows an act of its own, so what the answer changed is on the page. */
const until = (check: () => void) => vi.waitFor(async () => {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  check();
}, 5000);
const button = (name: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
const tick = () => box.querySelector('[data-step="terms"] input') as HTMLInputElement;
const kept = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as { sent?: boolean } | null;
async function type(selector: string, value: string) {
  const el = box.querySelector(selector) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // the client checks whole answers otherwise; these stand-ins are small
  localStorage.clear();
  _resetApiForTests();
  _resetStoreForTests();
  onSignedIn.mockClear();
  sent = [];
  calls = [];
  down = false;
  over = {};
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    calls.push(path);
    if (path === "/auth/otp/start") return Response.json({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 });
    if (path === "/auth/otp/verify")
      return Response.json({
        accessToken: "made-up-access", refreshToken: "made-up-refresh", expiresAt: new Date(Date.now() + 900_000).toISOString(),
        sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), isNewAccount: false, user: { id: ID, kind: "member", firstName: "Amani" }, ...over,
      });
    if (path === "/me/terms") {
      if (down) return Response.json({ error: { code: "unavailable", message: "Try again." } }, { status: 503 });
      sent.push({ body: JSON.parse(String(init?.body)), auth: new Headers(init?.headers).get("authorization") });
      return Response.json({ record: { ...TERMS, at: "2026-12-24T09:00:00.000Z" } }, { status: 201 });
    }
    return Response.json({});
  }));
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Name, number and code, up to the answer of the code. */
async function signIn() {
  await act(async () => root.render(<SignIn title="First, who are you?" intro="One code." submitLabel="Send code" onSignedIn={onSignedIn} />));
  await type('input[name="given-name"]', "Amani");
  await type('input[name="tel"]', "0700000000");
  await act(async () => box.querySelector("form")!.requestSubmit());
  await until(() => expect(box.querySelector("#g-code-input")).toBeTruthy());
  await type("#g-code-input", "123456");
  await until(() => expect(!!tick() || onSignedIn.mock.calls.length > 0).toBe(true));
}

it("a full account with no record is asked, and goes on to the plan once it has ticked", async () => {
  over = { askTerms: true };
  await signIn();
  expect(box.textContent).toContain("Welcome back, Amani.One thing before you go on.");
  expect(box.textContent).toContain("I agree to the terms of use.");
  expect(button("Next").disabled).toBe(true);
  expect(onSignedIn).not.toHaveBeenCalled();
  expect(sent).toEqual([]);
  await act(async () => tick().click());
  await act(async () => button("Next").click());
  await until(() => expect(sent).toEqual([{ body: TERMS, auth: "Bearer made-up-access" }]));
  expect(onSignedIn).toHaveBeenCalledTimes(1);
  await until(() => expect(kept()?.sent).toBe(true));
});

it.each([["a guest", { user: { id: ID, kind: "guest", firstName: "Amani" } }], ["a full account with a record", {}], ["an account waiting to be deleted", { askTerms: true, user: { id: ID, kind: "member", firstName: "Amani", deleteAt: "2030-01-05T09:00:00.000Z" } }]])(
  "%s is not asked", async (_who, answer) => {
    over = answer;
    await signIn();
    expect(tick()).toBeNull();
    expect(onSignedIn).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });

it("a write that fails holds nobody up; the next sign-in on a link sends it, and does not ask again", async () => {
  over = { askTerms: true };
  down = true;
  await signIn();
  await act(async () => tick().click());
  await act(async () => button("Next").click());
  await until(() => expect(calls).toContain("/me/terms"));
  expect(onSignedIn).toHaveBeenCalledTimes(1);
  expect(kept()?.sent).toBe(false);
  await act(async () => root.unmount());
  root = createRoot(box);
  down = false;
  onSignedIn.mockClear();
  await signIn();
  expect(tick()).toBeNull();
  expect(onSignedIn).toHaveBeenCalledTimes(1);
  await until(() => expect(sent).toHaveLength(1));
});

it("someone who does not agree can use another number: signed out, and nothing recorded or kept", async () => {
  over = { askTerms: true };
  await signIn();
  await act(async () => button("Use another number").click());
  await until(() => expect(box.querySelector('input[name="tel"]')).toBeTruthy());
  expect(calls).toContain("/auth/sign-out");
  expect(readSession()).toBeNull();
  expect(onSignedIn).not.toHaveBeenCalled();
  expect(sent).toEqual([]);
  expect(kept()).toBeNull();
});
