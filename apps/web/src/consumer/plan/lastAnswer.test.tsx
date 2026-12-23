// @vitest-environment jsdom
// The last answers kept for going back (M6-12) are gone when a sign-in ends, by either road.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getToken, _resetApiForTests } from "../../../app/(guest)/_lib/api";
import { _resetStoreForTests } from "../../../app/(guest)/_lib/store";
import { SessionProvider, useSession } from "../session/SessionProvider";
import { recall, remember } from "./lastAnswer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ME = "u-made-up";
const session = (ms: number) => ({
  accessToken: "access-1", refreshToken: "refresh-1", sessionId: "s", expiresAt: new Date(Date.now() + ms).toISOString(),
  sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(), user: { id: ME, kind: "member", firstName: "Amani", deleteAt: null },
});
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });
let refuse = false;

function Out() {
  const { signOut } = useSession();
  return <button onClick={() => void signOut()}>Out</button>;
}
async function mount() {
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root.render(<SessionProvider><Out /></SessionProvider>));
  await settle();
  return root;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // the stubs are smaller than the contract
  localStorage.clear();
  _resetStoreForTests();
  _resetApiForTests();
  refuse = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const no = refuse && new URL(url, "http://web.test").pathname === "/auth/refresh";
    return new Response(JSON.stringify(no ? { error: { code: "session_ended", message: "Signed out." } } : { ok: true }), { status: no ? 401 : 200, headers: { "content-type": "application/json" } });
  }));
});
afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the last answers", () => {
  it("are kept while signed in and gone at a sign-out", async () => {
    localStorage.setItem("tn.session.v1", JSON.stringify(session(900_000)));
    const root = await mount();
    remember(ME, "plans", ["a made-up plan"]);
    expect(recall(ME, "plans")).toEqual(["a made-up plan"]);
    expect(recall("u-someone-else", "plans")).toBeNull();
    await act(async () => document.querySelector("button")!.click());
    await settle();
    expect(recall(ME, "plans")).toBeNull();
    // An answer that was still on its way is not kept either.
    remember(ME, "plans", ["late"]);
    expect(recall(ME, "plans")).toBeNull();
    await act(async () => root.unmount());
  });

  it("are gone when the API refuses the sign-in", async () => {
    localStorage.setItem("tn.session.v1", JSON.stringify(session(900_000)));
    const root = await mount();
    remember(ME, "plans", ["a made-up plan"]);
    refuse = true;
    localStorage.setItem("tn.session.v1", JSON.stringify(session(-1000)));
    await act(async () => { await getToken().catch(() => null); });
    await act(async () => root.unmount());
    const again = await mount();
    expect(localStorage.getItem("tn.session.v1")).toBeNull();
    expect(recall(ME, "plans")).toBeNull();
    await act(async () => again.unmount());
  });
});
