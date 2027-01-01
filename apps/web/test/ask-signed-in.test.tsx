// @vitest-environment jsdom
// The web Ask is asked as the person who is signed in, so their own limit and their saved needs count.
// The page is mounted with the real session provider. The network is a fixture; all data is made up.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_URL } from "../src/consumer/lib/config";
import { GRILL, ROOFTOP, RUN_ID, answerOf, ndjson, streamLines } from "./ask-fixture";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => {
  const router = { push, replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(), usePathname: () => "/ask" };
});
vi.mock("@/src/consumer/components/PlaceActions", () => ({ SaveButton: () => null, ReportProblem: () => null }));

const { signInEnded } = await import("../src/consumer/session/ended");
const { SessionProvider, useSession } = await import("../src/consumer/session/SessionProvider");
const { default: AskPage } = await import("../app/(consumer)/ask/page");
const { forgetVisitorAnswer } = await import("../app/(consumer)/ask/AskAnswer");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "tn.session.v1";
const session = (over: Record<string, unknown> = {}) => ({
  accessToken: "made-up-access",
  refreshToken: "made-up-refresh",
  expiresAt: new Date(Date.now() + 900_000).toISOString(),
  sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id: "u-made-up", kind: "member", firstName: "Amani", deleteAt: null },
  ...over,
});
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const LIMIT = { runId: RUN_ID, kind: "rate_limited", message: "That's today's Asks used." };

let asks: { url: string; headers: Headers; body: Record<string, unknown> }[] = [];
let replyAsk: (h: Headers) => Response | Promise<Response>;
let replyRefresh: () => Response | Promise<Response>;
let root: Root | null = null;
let box: HTMLElement;

const OLD = () => new Date(Date.now() - 1000).toISOString();
const DOWN = () => json(503, { error: { code: "unavailable", message: "Try later." } });
const ENDED = () => json(401, { error: { code: "session_ended", message: "You were signed out." } });
/** What this browser keeps of a visitor's yes to Tilly, and what the API says of an account's. Asking is in ask-consent.test.tsx. */
const VISITOR_YES = () => localStorage.setItem("tonightly.ask.visitor", "yes:c-ai-1");
const ACCOUNT_YES = { consents: [{ type: "ai_assistant", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask", at: "2026-12-01T08:00:00Z" }] };
const press = async (label: string) => {
  await act(async () => [...box.querySelectorAll("button")].find((b) => b.textContent === label)!.click());
  await settle();
};
/** After a sign-in that ended nothing goes out by itself: the person chooses to ask as a visitor, and says yes as one. */
async function askAsVisitor() {
  const before = asks.length;
  await until(() => !!box.querySelector('[data-testid="ask-signed-out"]'));
  expect(asks).toHaveLength(before);
  await press("Ask without signing in");
  await until(() => asks.length > before || !!box.querySelector('[data-testid="ask-ai_assistant"]'));
  if (asks.length === before) await press("Allow and ask");
}
/** The sign-in ended with the question on the page: it waits for its person, unseen. The next one here opens the link anew. */
async function openedByTheNext(q = "grill tonight") {
  await until(() => !!box.querySelector('[data-testid="ask-for-its-person"]'));
  expect(box.innerHTML).not.toContain(q);
  await close();
  await open(q);
}
const sent = () => asks.map((a) => a.headers.get("authorization"));
const notice = () => box.querySelector('[data-testid="needs-not-used"]');
/** The answer is there, and it says plainly that the saved needs were not used, with a way to sign in. */
function expectAnswerWithoutNeeds() {
  expect(box.textContent).toContain("Test Grill");
  expect(notice()?.textContent).toContain("Your sign-in has ended. Your saved allergies and diet were not used here.");
  expect(notice()?.querySelector("button")?.textContent).toBe("Sign in again");
}
/** Another tab changed the stored sign-in. */
const otherTab = (s: unknown) => act(async () => {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
});
/** Some other page of the app, which hands back what its session provider gives. */
async function otherPage() {
  const seen = vi.fn<(c: ReturnType<typeof useSession>) => void>();
  const Grab = () => { seen(useSession()); return null; };
  root = createRoot(box);
  await act(async () => root!.render(<SessionProvider><Grab /></SessionProvider>));
  return () => seen.mock.lastCall![0];
}
const PERSON_B = () => session({ accessToken: "made-up-b", refreshToken: "made-up-b-refresh", user: { ...session().user, id: "u-made-up-b", firstName: "Baraka" } });
/** A reply the test lets go when it wants. */
function held() {
  let go!: (r: Response) => void;
  const wait = new Promise<Response>((r) => { go = r; });
  return { wait, go };
}

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
/** Until the page is so, however long it takes on a busy computer. */
async function until(is: () => boolean) {
  const end = performance.now() + 4_000;
  while (!is()) {
    if (performance.now() > end) throw new Error(`Still not so: ${is}\n${box.textContent}`);
    await settle();
  }
}
async function open(q = "grill tonight") {
  const page = await AskPage({ searchParams: Promise.resolve({ q }) });
  root = createRoot(box);
  await act(async () => root!.render(<SessionProvider>{page}</SessionProvider>));
  await settle();
}
async function close() {
  if (root) await act(async () => root!.unmount());
  root = null;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  VISITOR_YES();
  forgetVisitorAnswer();
  push.mockClear();
  asks = [];
  replyAsk = () => ndjson(streamLines(answerOf([GRILL])));
  replyRefresh = () => json(401, { error: { code: "session_ended", message: "Sign in again." } });
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname;
    if (path === "/ask") {
      asks.push({ url, headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return replyAsk(asks.at(-1)!.headers);
    }
    if (path === "/me/consents") return json(200, ACCOUNT_YES);
    return path === "/auth/refresh" ? replyRefresh() : json(404, { error: { code: "not_found", message: "No." } });
  }));
  box = document.createElement("div");
  document.body.append(box);
});
afterEach(async () => {
  await close();
  box.remove();
  vi.unstubAllGlobals();
});

describe("signed in", () => {
  beforeEach(() => localStorage.setItem(KEY, JSON.stringify(session())));

  it("sends the sign-in and the device number, once, and shows the answer", async () => {
    await open();
    await until(() => asks.length > 0); // the first call loads the client
    await settle();
    expect(asks).toHaveLength(1);
    expect(asks[0]!.url).toBe(`${API_URL}/ask`);
    expect(asks[0]!.headers.get("authorization")).toBe("Bearer made-up-access");
    expect(asks[0]!.headers.get("x-device-id")).toMatch(/^web-/);
    expect(asks[0]!.body).toMatchObject({ text: "grill tonight", mode: "text", channel: "web" });
    expect(box.textContent).toContain("Test Grill");
  });

  it("offers no sign-in or new account at the limit", async () => {
    replyAsk = () => ndjson(streamLines(LIMIT));
    await open();
    expect(box.querySelector('[data-testid="tilly-limit"]')).not.toBeNull();
    // U64: Plus is not on sale, so it is not offered.
    expect(box.querySelector('[data-testid="limit-get-plus"]')).toBeNull();
    expect(box.innerHTML).not.toContain("/sign-in");
    expect(box.textContent).not.toMatch(/sign in|create a free account/i);
  });

  it("offers a signed-in web guest neither a sign-in nor Plus, which is for members", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ user: { ...session().user, kind: "guest" } })));
    replyAsk = () => ndjson(streamLines(LIMIT));
    await open();
    expect(box.querySelector('[data-testid="tilly-limit"]')).not.toBeNull();
    expect(box.querySelector('[data-testid="limit-get-plus"]')).toBeNull();
    expect(box.innerHTML).not.toContain("/sign-in");
  });

  it("asks again when the page is opened again, so a changed need is used", async () => {
    await open();
    await close();
    await open();
    expect(asks).toHaveLength(2);
  });

  it("says a saved food need left nothing, with a way to change it, and nothing about trying fewer words", async () => {
    const message = "I used your saved food need: Halal. Nothing on our list for food in Westlands is confirmed for it. Try another area or day, or change your saved food need.";
    const nothing = { runId: RUN_ID, kind: "no_results", message, closest: [], notes: [], followUps: [] } as const;
    replyAsk = () => ndjson(streamLines({ ...nothing, savedNeeds: ["Halal"] }));
    await open("dinner in Westlands");
    expect(box.textContent).toContain(message);
    expect(box.querySelector('[data-testid="change-food-needs"]')?.getAttribute("href")).toBe("/me/privacy#consents");
    expect(box.textContent).not.toContain("Nothing matches all of that");
    await close();
    replyAsk = () => ndjson(streamLines(nothing));
    await open("dinner in Westlands");
    expect(box.querySelector('[data-testid="change-food-needs"]')).toBeNull();
    // Tilly's own words say what to do. They are said once, and nothing stands in for them.
    expect(box.textContent!.split(message)).toHaveLength(2);
    expect(box.textContent).not.toContain("Nothing matches all of that");
  });

  const chips = () => [...box.querySelectorAll<HTMLAnchorElement>('[aria-label="Questions to try"] a')].map((a) => a.getAttribute("href"));

  it("a question back: says that more is needed, and one of her words asks again with it, never in the address", async () => {
    replyAsk = () => ndjson(streamLines({ runId: RUN_ID, kind: "clarify", question: "What are you in the mood for?", buttons: ["Food", "Live music"] }));
    await open("somewhere");
    expect(box.textContent).toContain("I need a bit more to go on. What are you in the mood for?");
    expect(chips()).toEqual([]);
    push.mockClear();
    await press("Live music");
    const to = push.mock.lastCall![0] as string;
    expect(to).toMatch(/^\/ask\?h=\w+$/);
    expect(JSON.parse(sessionStorage.getItem("tonightly.ask.held")!).find((q: { id: string }) => to.endsWith(q.id))).toMatchObject({ text: "somewhere, Live music", owner: "u-made-up" });
  });

  it("no answer came: Try again asks once more, and the answer takes its place", async () => {
    let n = 0;
    replyAsk = () => (n++ ? ndjson(streamLines(answerOf([GRILL]))) : new Response("nope", { status: 500 }));
    await open();
    expect(box.textContent).toContain("Tilly can't answer right now. Try again in a moment.");
    expect(asks).toHaveLength(1);
    await press("Try again");
    await until(() => box.textContent!.includes("Test Grill"));
    expect(asks).toHaveLength(2);
    expect(box.textContent).not.toContain("can't answer right now");
  });

  it.each([429, 403])("%i: no Try again, for it will not help", async (status) => {
    replyAsk = () => json(status, {});
    await open();
    expect([...box.querySelectorAll("button")].map((b) => b.textContent)).not.toContain("Try again");
  });

  it("nothing to choose from: four questions to try, with no words in an address", async () => {
    for (const answer of [
      { runId: RUN_ID, kind: "no_results", message: "I found nothing for that. Try another area or day.", closest: [], notes: [], followUps: [] },
      { runId: RUN_ID, kind: "off_topic", message: "I help with going out." },
    ]) {
      replyAsk = () => ndjson(streamLines(answer));
      await open("made-up question");
      expect(box.textContent).toContain(answer.message);
      expect(chips()).toEqual([0, 1, 2, 3].map((i) => `/ask?eg=${i}`));
      await close();
    }
  });

  it("puts what is in another area under a heading that says so", async () => {
    const lines = streamLines(answerOf([ROOFTOP, GRILL])).map((l) => l.replace('"summary":["Rooftop","Tonight"]', '"summary":["Rooftop","Near Westlands"]'));
    replyAsk = () => ndjson(lines);
    await open("rooftop near westlands");
    const further = box.querySelector('[aria-labelledby="further-h"]')!;
    expect(further.querySelector("h2")!.textContent).toBe("A little further away");
    expect([...further.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["Test Grill"]);
    expect(box.querySelector('[aria-labelledby="pick-h"]')!.textContent).toContain("Test Rooftop");
    expect(box.querySelector('[aria-labelledby="more-h"]')).toBeNull();
    // One filled button in the answer: the first choice's.
    expect([...box.querySelectorAll("article a.tn-btn, article button.tn-btn")].filter((b) => !/tn-btn-(secondary|ghost)/.test(b.className)).map((b) => b.textContent)).toEqual(["Plan this"]);
  });

  it("shows the places to check for a food need under their own heading, never as the closest we have", async () => {
    const message = "No place on our list for food in Westlands is confirmed halal yet. Places to check with them first: Made Up Kitchen (Westlands).";
    const place = { refId: "pl_made_up", kind: "place", title: "Made Up Kitchen", area: "Westlands", why: "Westlands", trust: "found", sources: [{ url: "https://example.com/a", label: "Venue page", seenAt: "2026-12-01T08:00:00Z" }], cautions: ["Halal not confirmed. Ask them first."], actions: [] };
    replyAsk = () => ndjson(streamLines({ runId: RUN_ID, kind: "no_results", message, closest: [], toCheck: [place], notes: [], followUps: [] }));
    await open("halal dinner in Westlands");
    expect(box.textContent).toContain("Places to check");
    expect(box.textContent).toContain("Halal not confirmed. Ask them first.");
    expect(box.textContent).not.toContain("Closest we have");
    expect(box.textContent).not.toContain("Nothing matches all of that");
  });

  it("renews an old sign-in first, then asks once with the new one", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ expiresAt: new Date(Date.now() - 1000).toISOString() })));
    replyRefresh = () => json(200, session({ accessToken: "made-up-new", refreshToken: "made-up-new-refresh" }));
    await open();
    // The call is loaded on first use, which takes no fixed number of steps: wait for the Ask and its answer.
    await vi.waitFor(async () => {
      await settle();
      expect(box.textContent).toContain("Test Grill");
    }, { timeout: 4000 });
    expect(sent()).toEqual(["Bearer made-up-new"]);
  });
});

describe("a visitor", () => {
  it("sends the device number and no sign-in", async () => {
    await open();
    expect(asks).toHaveLength(1);
    expect(asks[0]!.headers.get("authorization")).toBeNull();
    expect(asks[0]!.headers.get("x-device-id")).toBe(localStorage.getItem("tn.device.v1"));
    expect(box.textContent).toContain("Test Grill");
  });

  it("is offered an account at the limit", async () => {
    replyAsk = () => ndjson(streamLines(LIMIT));
    await open();
    expect(box.querySelector('[data-testid="limit-sign-in"]')).not.toBeNull();
  });

  it("forgets the kept answer once this browser's sign-in is signed out", async () => {
    await open();
    await close();
    localStorage.removeItem("tn.device.v1"); // what a chosen sign-out does
    await open();
    expect(asks).toHaveLength(2);
  });

  it("keeps the answer when they come back to the page, but not once they sign in", async () => {
    await open();
    await close();
    await open();
    expect(asks).toHaveLength(1);
    expect(box.textContent).toContain("Test Grill");
    await close();
    localStorage.setItem(KEY, JSON.stringify(session()));
    await open();
    expect(asks).toHaveLength(2);
    expect(asks[1]!.headers.get("authorization")).toBe("Bearer made-up-access");
  });
});

describe("a sign-in that has ended", () => {
  // The API takes no sign-in any more, but answers a visitor.
  const visitorsOnly = (h: Headers) => (h.get("authorization") ? ENDED() : ndjson(streamLines(answerOf([GRILL]))));
  /** Sign-in opens by itself then (SignInOver.tsx), so nothing more is asked; then they come back without signing in. */
  async function backWithoutSigningIn(sentSoFar: (string | null)[]) {
    expect(sent()).toEqual(sentSoFar);
    expect(box.textContent).not.toContain("Test Grill");
    await close();
    await open();
    await askAsVisitor();
    expect(sent()).toEqual([...sentSoFar, null]);
  }

  it("ended on the server: back without signing in, answers as for a visitor and says saved needs were not used, after a reload too", async () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    replyAsk = visitorsOnly;
    await open();
    await backWithoutSigningIn(["Bearer made-up-access"]);
    expect(asks[1]!.headers.get("x-device-id")).toMatch(/^web-/);
    expectAnswerWithoutNeeds();
    await close();
    await open();
    expectAnswerWithoutNeeds();
    await close();
    await open("something else");
    expectAnswerWithoutNeeds();
  });

  it("could not be renewed: the same", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ expiresAt: OLD() })));
    await open();
    await backWithoutSigningIn([]);
    expectAnswerWithoutNeeds();
  });

  it("was past its own end before the page opened: the same", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ sessionEndsAt: OLD() })));
    await open();
    await askAsVisitor();
    expect(sent()).toEqual([null]);
    expectAnswerWithoutNeeds();
  });

  it("renewed but still refused: the same, and no Plus or new account at the visitor limit", async () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    replyRefresh = () => json(200, session({ accessToken: "made-up-new", refreshToken: "made-up-new-refresh" }));
    replyAsk = (h) => (h.get("authorization") ? ENDED() : ndjson(streamLines(LIMIT)));
    await open();
    await until(() => !!box.querySelector('[data-testid="ask-for-its-person"]'));
    await press("Sign in to see it"); // and back without it
    await close();
    await open();
    await askAsVisitor();
    await until(() => !!box.querySelector('[data-testid="tilly-limit"]'));
    expect(sent()).toEqual(["Bearer made-up-access", "Bearer made-up-new", null]);
    expect(notice()).not.toBeNull();
    expect(box.querySelector('[data-testid="tilly-limit"]')).not.toBeNull();
    expect(box.querySelector('[data-testid="limit-get-plus"]')).toBeNull();
    expect(box.querySelector('[data-testid="limit-sign-in"]')).toBeNull();
    // Sign in again drops the dead session first, or the sign-in page would send them straight back here.
    await act(async () => notice()!.querySelector("button")!.click());
    await settle();
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/sign-in\?next=%2Fask%3Fh%3D[a-z0-9]+$/)); // no question in it
    expect(asks).toHaveLength(3);
    // Back without signing in: still said.
    expect(signInEnded()).toBe(true);
  });

  it("is still said when the visitor's answer fails", async () => {
    localStorage.setItem(KEY, JSON.stringify(session({ expiresAt: OLD() })));
    replyAsk = DOWN;
    await open();
    await backWithoutSigningIn([]);
    expect(notice()).not.toBeNull();
    expect(box.textContent).toContain("Tilly can't answer right now");
  });

  it("is said no more once they signed in again and chose to sign out", async () => {
    const ctx = await otherPage();
    localStorage.setItem("tn.had.v1", "1"); // an earlier one ended by itself
    expect(signInEnded()).toBe(true);
    await act(async () => ctx().signedIn(session() as never));
    await act(async () => ctx().signOut());
    expect(signInEnded()).toBe(false);
    await close();
    VISITOR_YES();
    await open();
    expect(box.textContent).toContain("Test Grill");
    expect(notice()).toBeNull();
  });
});

describe("a passing fault is not an ended sign-in", () => {
  it.each([["looked fresh", {}], ["was old", { expiresAt: OLD() }]])("the token %s and the renewal fails: try again, sign-in kept", async (_n, over) => {
    localStorage.setItem(KEY, JSON.stringify(session(over)));
    replyAsk = ENDED;
    replyRefresh = DOWN;
    await open();
    expect(sent()).toEqual(["Bearer made-up-access"]);
    expect(box.textContent).toContain("Tilly can't answer right now. Try again in a moment.");
    expect(notice()).toBeNull();
    expect(localStorage.getItem(KEY)).not.toBeNull();
  });

  it("a refused token is renewed once, and the answer is the person's own", async () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    replyRefresh = () => json(200, session({ accessToken: "made-up-new", refreshToken: "made-up-new-refresh" }));
    replyAsk = (h) => (h.get("authorization") === "Bearer made-up-new" ? ndjson(streamLines(answerOf([GRILL]))) : ENDED());
    await open();
    await until(() => box.textContent!.includes("Test Grill"));
    expect(sent()).toEqual(["Bearer made-up-access", "Bearer made-up-new"]);
    expect(box.textContent).toContain("Test Grill");
    expect(notice()).toBeNull();
  });

  it("a suspended account sees the API's own words", async () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    replyAsk = () => json(403, { error: { code: "forbidden", message: "This account is paused. Write to us." } });
    await open();
    expect(asks).toHaveLength(1);
    expect(box.textContent).toContain("This account is paused. Write to us.");
    expect(box.textContent).not.toContain("Try again in a moment");
  });
});

describe("no one is treated as another person", () => {
  it("someone else signs in while an Ask is on its way: they get neither the question nor its answer", async () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    const a = held();
    replyAsk = (h) => (h.get("authorization") === "Bearer made-up-b" ? ndjson(streamLines(answerOf([GRILL], { intro: "For B." }))) : a.wait);
    await open();
    await otherTab(PERSON_B());
    a.go(ndjson(streamLines(answerOf([GRILL], { intro: "For A." }))));
    await settle();
    expect(sent()).toEqual(["Bearer made-up-access"]);
    expect(box.innerHTML).not.toContain("grill tonight");
    expect(sessionStorage.getItem("tonightly.ask.held")).not.toContain("grill");
    expect(box.textContent).not.toContain("For A.");
    // Their own question is asked for them.
    await close();
    await open("brunch");
    await until(() => box.textContent!.includes("For B."));
    expect(sent()).toEqual(["Bearer made-up-access", "Bearer made-up-b"]);
  });

  it.each([["an old token", { expiresAt: OLD() }], ["a refused token", {}]])("someone else signs in while %s is renewed: the question does not go out as theirs", async (_n, over) => {
    localStorage.setItem(KEY, JSON.stringify(session(over)));
    const r = held();
    replyRefresh = () => r.wait;
    replyAsk = (h) => (h.get("authorization") === "Bearer made-up-b" ? ndjson(streamLines(answerOf([GRILL], { intro: "For B." }))) : ENDED());
    await open();
    await otherTab(PERSON_B());
    r.go(ENDED());
    await settle();
    expect(sent().filter((t) => t !== "Bearer made-up-access")).toEqual([]);
    expect(box.innerHTML).not.toContain("grill tonight");
    expect(notice()).toBeNull();
    await close();
    await open("brunch");
    await until(() => box.textContent!.includes("For B."));
    expect(sent().filter((t) => t !== "Bearer made-up-access")).toEqual(["Bearer made-up-b"]);
  });

  it("signed out in another tab while an Ask is on its way: the late answer is not shown", async () => {
    localStorage.setItem(KEY, JSON.stringify(session()));
    const a = held();
    replyAsk = (h) => (h.get("authorization") ? a.wait : ndjson(streamLines(answerOf([GRILL], { intro: "For a visitor." }))));
    await open();
    await otherTab(null);
    a.go(ndjson(streamLines(answerOf([GRILL], { intro: "For A." }))));
    await settle();
    expect(box.textContent).not.toContain("For A.");
    await openedByTheNext();
    await until(() => box.textContent!.includes("For a visitor.")); // a visitor said yes here
    expect(sent()).toEqual(["Bearer made-up-access", null]);
    expect(box.textContent).not.toContain("For A.");
    expectAnswerWithoutNeeds();
  });
});

describe("a browser that blocks storage", () => {
  beforeEach(() => {
    const blocked = () => { throw new DOMException("blocked", "SecurityError"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked, clear: blocked, key: blocked, length: 0 });
  });

  it("sends no device number, so the API counts the address and not one number for everyone", async () => {
    await open();
    await press("Allow and ask");
    expect(asks).toHaveLength(1);
    expect(asks[0]!.headers.has("x-device-id")).toBe(false);
    expect(box.textContent).toContain("Test Grill");
    expect(notice()).toBeNull();
  });

  it("says so when a sign-in made here ran out, but not after a chosen sign-out", async () => {
    const ctx = await otherPage();
    await act(async () => ctx().signedIn(session({ expiresAt: OLD() }) as never));
    await act(async () => { await ctx().getToken(); });
    expect(ctx().state.status).toBe("signed-out");
    await close();
    await open();
    await askAsVisitor();
    expectAnswerWithoutNeeds();
    await close();
    const again = await otherPage();
    await act(async () => again().signedIn(session() as never));
    await act(async () => again().signOut());
    await close();
    await open("something else");
    expect(box.textContent).toContain("Test Grill");
    expect(notice()).toBeNull();
  });
});
