// @vitest-environment jsdom
// pxforget: when a sign-in ends in this browser, by any road, nothing of that person is left for the next one, and they
// are not still signed in on a plan link. The API is a stub; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getToken, _resetApiForTests } from "../../../app/(guest)/_lib/api";
import { readSession, saveSession, _resetStoreForTests } from "../../../app/(guest)/_lib/store";
import "../me/tillyAnswer"; // read ahead: a sign-out loads it when a no waits, and a busy computer takes longer than the test waits
import { SessionProvider, useSession } from "../session/SessionProvider";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ME = "u-made-up";
const OTHER = "u-someone-else";
/** Every key this app keeps in a browser, and whether it stays when a sign-in ends. A new key? Add it here. */
const KEYS: Record<string, "goes" | "stays" | "signed out"> = {
  "tn.savelink": "goes",
  "tn.session.v1": "goes",
  "tn.night.v1": "goes",
  "tn.night.travel.v1": "goes",
  "tn.home.strip": "goes",
  "tn.guest.joined.v1": "goes",
  "tn.guest.moon.v1": "goes",
  "tn.guest.app-prompt.v1": "goes",
  "tonightly.web.answers": "goes",
  "tonightly.terms.${userId}": "goes",
  "plansy.browser.plans": "goes",
  "tonightly.browser.saves": "goes",
  // A question to Tilly that waits, tied to its person: gone at a sign-out, kept when the sign-in ends by itself.
  "tonightly.ask.held": "signed out",
  "tonightly.ask.visitor": "goes",
  "plansy.browser.linkPlans": "goes",
  "plansy.explore.located": "goes",
  // The same account's: goes too, tested on its own below.
  "tn.guest.session.v1": "stays",
  "tn.guest.device.v1": "stays",
  // About the browser. A chosen sign-out also takes the first two.
  "tn.device.v1": "stays",
  "tn.had.v1": "stays",
  "tn.theme": "stays",
  "tn.low-data": "stays",
  "plansy.reloaded": "stays",
  // A no to Tilly that could not be saved: a code for the account that said it, so it still holds when they sign in again.
  // The code does not say who that is (ask-consent.test.tsx).
  "tn.tilly-off": "stays",
  // The same for a yes with no reply yet: a no that is said later must hold on when it lands.
  "tn.tilly-yes": "stays",
  // Which answer about Tilly was the last one saved from here.
  "tonightly.tilly-known": "goes",
  // Staging only: made-up demo people.
  "tn.viewas.v1": "stays",
  // The venue pages' own sign-in, with its own Sign out.
  "tn.venue.session.v1": "stays",
  "tn.venue.device.v1": "stays",
  "tn.venue.claim.v1.${userId}.${placeId}": "stays",
};

const session = (n: number, id = ME, ms = 900_000) => ({
  accessToken: `access-${n}`, refreshToken: `refresh-${n}`, sessionId: "s", isNewAccount: false,
  expiresAt: new Date(Date.now() + ms).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id, kind: "member", firstName: "Amani", deleteAt: null },
});
let calls: string[] = [];
let holdLink: Promise<void> | null = null;
let refuseMain = false;
let root: Root | null = null;
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); });

function Out() {
  const { signOut } = useSession();
  return <button onClick={() => void signOut()}>Out</button>;
}
async function mount() {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(<SessionProvider><Out /></SessionProvider>));
  await settle();
}
const signOut = async () => {
  await act(async () => document.querySelector("button")!.click());
  await settle();
};
/** The two roads: the person signs out, or the API refuses the sign-in. */
const roads: Array<[string, () => Promise<void>]> = [
  ["a sign-out", async () => {
    localStorage.setItem("tn.session.v1", JSON.stringify(session(1)));
    await mount();
    await signOut();
  }],
  ["the API's refusal", async () => {
    refuseMain = true;
    localStorage.setItem("tn.session.v1", JSON.stringify(session(1, ME, -1000)));
    await mount();
  }],
];

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // the stubs are smaller than the contract
  localStorage.clear();
  sessionStorage.clear();
  _resetStoreForTests();
  _resetApiForTests();
  calls = [];
  holdLink = null;
  refuseMain = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, "http://web.test").pathname;
    const body = init?.body ? (JSON.parse(String(init.body)) as { refreshToken?: string }) : {};
    const auth = (init?.headers as Record<string, string> | undefined)?.authorization ?? "";
    calls.push(`${path} ${body.refreshToken ?? auth}`.trim());
    const json = (status: number, b: unknown) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
    if (path === "/auth/refresh" && body.refreshToken === "refresh-1" && refuseMain) return json(401, { error: { code: "session_ended", message: "Signed out." } });
    if (path === "/auth/refresh" && body.refreshToken === "refresh-7") {
      if (holdLink) await holdLink;
      return json(200, session(8));
    }
    return json(200, { ok: true });
  }));
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("what a person leaves in the browser", () => {
  it("every key in the code is on the list", () => {
    const WEB = join(__dirname, "../../..");
    const found = new Set<string>();
    for (const dir of ["app", "src"]) {
      for (const f of readdirSync(join(WEB, dir), { recursive: true, encoding: "utf8" })) {
        if (!/\.tsx?$/.test(f) || /\.test\.|(^|[\\/])(_tests|_e2e|e2e|test|__tests__)[\\/]/.test(f)) continue;
        for (const m of readFileSync(join(WEB, dir, f), "utf8").matchAll(/(["'`])((?:tn|tonightly|plansy)\.[^"'`\s]+)\1/g)) found.add(m[2]!);
      }
    }
    expect([...found].sort()).toEqual(Object.keys(KEYS).sort());
  });

  it.each(roads)("%s takes all of it", async (_name, end) => {
    const real = (k: string) => k.replace("${userId}", ME).replace("${placeId}", "p1");
    for (const k of Object.keys(KEYS)) if (k !== "tn.session.v1" && k !== "tn.guest.session.v1") for (const s of [localStorage, sessionStorage]) s.setItem(real(k), "[]");
    localStorage.setItem("another-app", "x");
    await end();
    const left = new Set([...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    const goes = _name === "a sign-out" ? ["goes", "signed out"] : ["goes"];
    expect(Object.keys(KEYS).filter((k) => goes.includes(KEYS[k]!) && left.has(real(k)))).toEqual([]);
    expect(left.has("tonightly.ask.held")).toBe(_name !== "a sign-out");
    for (const k of ["tn.theme", "tn.low-data", "tn.tilly-off", "tn.tilly-yes", "tn.venue.device.v1", "another-app"]) expect(left).toContain(k);
  });
});

describe("a sign-in made on a plan link", () => {
  it.each(roads)("%s ends it too, here and at the API", async (_name, end) => {
    saveSession(session(7) as never);
    await end();
    expect(readSession()).toBeNull();
    expect(await getToken()).toBeNull(); // the plan link page no longer acts as them
    expect(Object.keys(localStorage).filter((k) => k.startsWith("tn.guest"))).toEqual([]);
    await vi.waitFor(() => expect(calls).toContain("/auth/sign-out Bearer access-8"));
  });

  it("someone else's stays theirs", async () => {
    saveSession(session(7, OTHER) as never);
    await roads[0]![1]();
    expect(readSession()?.userId).toBe(OTHER);
    expect(await getToken()).toBe("access-7");
    expect(calls).not.toContain("/auth/refresh refresh-7");
  });

  it.each(roads)("%s leaves what is noted about their terms to somebody else on a link, and takes everyone else's", async (_name, end) => {
    saveSession(session(7, OTHER) as never);
    for (const id of [ME, OTHER, "u-long-gone"]) localStorage.setItem(`tonightly.terms.${id}`, JSON.stringify({ note: "ask" }));
    await end();
    expect(Object.keys(localStorage).filter((k) => k.startsWith("tonightly.terms."))).toEqual([`tonightly.terms.${OTHER}`]);
  });

  it("a renewal on its way at the sign-out does not bring it back", async () => {
    let go!: () => void;
    holdLink = new Promise<void>((r) => (go = r));
    saveSession({ ...session(7), expiresAt: new Date(Date.now() + 1000).toISOString() } as never);
    const token = getToken();
    await roads[0]![1]();
    go();
    expect(await token).toBeNull();
    expect(readSession()).toBeNull();
    await vi.waitFor(() => expect(calls).toContain("/auth/sign-out Bearer access-8"));
  });
});
