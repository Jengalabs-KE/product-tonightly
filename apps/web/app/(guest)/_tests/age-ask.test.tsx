// @vitest-environment jsdom
// Someone who joined a plan from its link has never said an age: their plan page does not ask, and works as usual.
// The API is a stub; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ME, PLAN, makePitches, makePlan, makeTotals } from "@/src/consumer/plan/_tests/world";
import { PlanHome } from "../_components/plan/PlanHome";
import { clearSession, saveSession } from "../_lib/store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let box: HTMLElement;
let me: Record<string, unknown>;
let sent: unknown[];
const waitFor = (f: () => void) => act(() => vi.waitFor(f));

beforeEach(async () => {
  // The client checks every answer against the whole contract outside production; these stubs are small.
  vi.stubEnv("NODE_ENV", "production");
  me = { id: ME, kind: "guest", firstName: "Amani", declared18Plus: false };
  sent = [];
  const replies: Record<string, () => unknown> = {
    [`GET /plans/${PLAN}`]: () => ({ plan: makePlan() }),
    [`GET /plans/${PLAN}/pitches`]: () => ({ pitches: makePitches() }),
    [`GET /plans/${PLAN}/votes/me`]: () => ({ votes: [] }),
    [`GET /plans/${PLAN}/votes`]: () => ({ votes: [], totals: makeTotals() }),
    [`GET /plans/${PLAN}/totals`]: () => ({ totals: makeTotals() }),
    "GET /me": () => me,
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${new URL(url).pathname}`;
    if (key === "PATCH /me") {
      const b = JSON.parse(String(init!.body)) as object;
      sent.push(b);
      me = { ...me, ...b };
      return new Response(JSON.stringify(me));
    }
    const r = replies[key];
    return new Response(JSON.stringify(r ? r() : { error: { code: "unavailable", message: "No." } }), { status: r ? 200 : 503 });
  }));
  saveSession({ accessToken: "made-up", refreshToken: "made-up-refresh", expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), user: me } as never);
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  clearSession();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("asks someone who joined from the link nothing about their age, and saves nothing for them", async () => {
  await act(async () => root.render(<PlanHome planId={PLAN} onSignedOut={() => undefined} />));
  await waitFor(() => expect(box.textContent).toContain(makePlan().title));
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  expect(box.textContent).not.toMatch(/18 or older|how old|your age/i);
  expect([...box.querySelectorAll("button")].map((b) => b.textContent)).not.toContain("I'm 18 or older");
  expect(sent).toEqual([]);
});
