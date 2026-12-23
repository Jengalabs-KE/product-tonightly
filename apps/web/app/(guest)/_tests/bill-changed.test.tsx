// @vitest-environment jsdom
// pwfix M1: the bill changes between "I've paid" and "Yes, I've sent it". Nothing is saved, the page says so, and the
// next answer is for the bill on the page. Made-up names and numbers only.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { billChangedWords } from "@tonightly/contracts";
import { GuestSquareUpSection } from "../_components/guest/SquareUp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Bill = { id: string; due: number; paidIn: string | null } | null;
let bill: Bill;
let posts: Array<{ paidIn: string; seen?: { squareUpId: string; due: number } }>;
const OLD = "88888888-0000-4000-8000-000000000001";
const NEW = "88888888-0000-4000-8000-000000000002";

/** Answers like the API: without `seen` it saves for whatever bill is open. */
const server = async (_url: string, init: RequestInit) => {
  if (init.method === "POST") {
    const body = JSON.parse(String(init.body)) as (typeof posts)[number];
    posts.push(body);
    if (body.seen && (body.seen.squareUpId !== bill?.id || body.seen.due !== bill.due))
      return Response.json({ error: { code: "conflict", message: billChangedWords(body.seen, bill?.due ?? null) } }, { status: 409 });
    if (bill) bill = { ...bill, paidIn: body.paidIn };
  }
  return Response.json({ squareUp: bill && {
    id: bill.id, status: "open", currency: "KES", payTo: { kind: "mpesa", number: "+254700000001" }, venueName: null, tipShillings: 0, totalShillings: bill.due * 2,
    lines: [{ you: true, guest: true, name: "Zuri", due: bill.due, state: bill.paidIn ? "marked_paid" : "owed", paidIn: bill.paidIn }],
  } });
};

let root: Root;
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
const text = () => document.body.textContent ?? "";
const tap = async (label: string) => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent === label);
  expect(b, label).toBeTruthy();
  await act(async () => b!.click());
  await settle();
};
const poll = async () => { await act(async () => { document.dispatchEvent(new Event("visibilitychange")); }); await settle(); };

beforeEach(async () => {
  posts = [];
  bill = { id: OLD, due: 2751, paidIn: null };
  vi.stubGlobal("fetch", vi.fn(server));
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<GuestSquareUpSection code="FRIDINNER" />));
  await settle();
});
afterEach(async () => { await act(async () => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const SAYS = "The bill changed. Your part is now KSh 5,000. Have a look, then answer.";

describe("a guest's \"I've paid\" when the bill changed", () => {
  it("saves nothing, says so and asks again for the new amount", async () => {
    await tap("I've paid KSh 2,751");
    bill = { id: NEW, due: 5000, paidIn: null };
    await tap("Yes, I've sent it");
    expect(bill!.paidIn).toBeNull();
    expect(posts).toEqual([{ paidIn: "mpesa", seen: { squareUpId: OLD, due: 2751 } }]);
    expect(text()).toContain(SAYS);
    expect(text()).not.toContain("You said you paid");
    expect(text()).not.toContain("Yes, I've sent it");
    await tap("I've paid KSh 5,000");
    expect(text()).not.toContain("The bill changed");
    await tap("Yes, I've sent it");
    expect(posts[1]!.seen).toEqual({ squareUpId: NEW, due: 5000 });
    expect(text()).toContain("You said you paid KSh 5,000.");
  });

  it("the page's own check for changes closes the question, so a tap can't land on the new amount", async () => {
    await tap("I paid in cash");
    bill = { id: NEW, due: 5000, paidIn: null };
    await poll();
    expect(text()).toContain(SAYS);
    expect(text()).not.toContain("Yes, I paid in cash");
    expect(posts).toEqual([]);
  });

  it("a bill taken back says so instead of just going away", async () => {
    await tap("I've paid KSh 2,751");
    bill = null;
    await tap("Yes, I've sent it");
    expect(text()).toContain("That bill was taken back, so nothing is saved.");
    bill = { id: NEW, due: 5000, paidIn: null };
    await poll();
    expect(text()).toContain(SAYS);
  });
});
