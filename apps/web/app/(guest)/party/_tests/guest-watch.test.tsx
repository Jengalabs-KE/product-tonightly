// @vitest-environment jsdom
/**
 * The open page of a guest: it reads again while it is open and seen, and the address of a private home
 * goes with the answer that no longer gives it. The API is a stub; all people and addresses are made up.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiCallError } from "@tonightly/contracts";
import { _resetApiForTests } from "../../_lib/api";
import { _resetStoreForTests, clearSession, readSession, saveSession } from "../../_lib/store";
import { GuestParty } from "../_components/GuestParty";
import { PartyGone } from "../_components/PartyGone";
import { WrongPartyError, type PartyView } from "../_lib/guest";
import { ANSWER_MS, meaningOf, POLL_MS, REST_MS, restOf, TRUSTED_MS, withoutAddress } from "../_lib/party-watch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PLAN = "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d";
const CODE = "PARTY7AB";
const HOME = "12 Fixture Court";
const NEW_HOME = "40 Sample Close";
const FOOD = "Any food we should know about?";
type Party = PartyView["party"];
type Rsvp = NonNullable<PartyView["rsvp"]>;

const party = (over: Partial<Party> = {}): Party => ({
  planId: PLAN, title: "Garden party", type: "birthday", hostFirstName: "Amani", planDate: "2030-01-05",
  window: { start: "2030-01-05T19:00:00+03:00", end: "2030-01-05T23:00:00+03:00" }, areaName: "Kilimani", cover: null, adultsOnly: false,
  plusOnesAllowed: 1, rsvpDeadline: null, questions: [FOOD], approvalNeeded: true, joinable: true, rsvpOpen: true, goingCount: 3, status: "open", ...over,
});
const rsvp = (over: Partial<Rsvp> = {}): Rsvp => ({ answer: "going", accepted: true, declined: false, answers: {}, plusOnes: 0, updatedAt: "2029-12-02T09:00:00Z", ...over });
const view = (over: Partial<PartyView> = {}, p: Partial<Party> = {}): PartyView =>
  ({ party: party(p), role: "guest", rsvp: null, address: null, venue: null, whoIsGoing: null, host: null, ...over });
const isIn = (address: string | null = HOME, p: Partial<Party> = {}) => view({ rsvp: rsvp(), address }, p);
const waiting = (p: Partial<Party> = {}) => view({ rsvp: rsvp({ accepted: false }) }, p);
const asHost = (p: Partial<Party> = {}) => view({ role: "host", address: HOME, host: { linkCode: CODE, linkOn: true, maxGuests: null, showGuestList: false, counts: { going: 2, maybe: 0, cant: 0, waiting: 1, plusOnes: 1 } } }, p);

const ok = (v: PartyView) => () => Response.json(v);
const no = (status: number, code: string, message = "No.") => () => Response.json({ error: { code, message } }, { status });
const GONE = no(404, "not_found", "This link has expired.");
const offline = () => { throw new TypeError("offline"); };

let root: Root;
let box: HTMLElement;
let answer: () => Response | Promise<Response>;
let onRsvp: () => Response | Promise<Response>;
let reads: { auth: string | null; query: string; cache?: RequestCache }[];
let onSignOut: () => Response | Promise<Response>;
let sentRsvps: unknown[];
let visible: boolean;

const text = () => box.textContent ?? "";
const button = (name: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
/** Files the page loads later arrive in real time, which the made-up clock does not move. */
const settle = () => act(async () => { for (let i = 0; i < 12; i++) { await vi.advanceTimersByTimeAsync(0); await new Promise((r) => setImmediate(r)); } });
const pass = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); await settle(); };
const click = async (name: string) => { await act(async () => button(name).click()); await settle(); };
const fire = async (on: EventTarget, e: Event) => { await act(async () => void on.dispatchEvent(e)); await settle(); };
const page = (type: "pageshow" | "pagehide", persisted = true) => Object.assign(new Event(type), { persisted });
const look = async (v: boolean) => { visible = v; await fire(document, new Event("visibilitychange")); };
/** Until the page is so: for what waits on a file. In real time, because a busy computer takes longer for one. */
async function until(is: () => boolean) {
  const end = performance.now() + 15_000;
  while (!is()) {
    if (performance.now() > end) throw new Error(`Still not so: ${is}`);
    await settle();
  }
}
vi.setConfig({ testTimeout: 20_000 });
/** An answer that comes when the test says so. */
function later() {
  let give!: (r: () => Response) => void;
  const wait = new Promise<Response>((res) => { give = (r) => res(r()); });
  return { wait: () => wait, give: async (r: () => Response) => { await act(async () => give(r)); await settle(); } };
}
async function type(label: string, value: string) {
  const el = [...box.querySelectorAll("label")].find((l) => l.textContent?.includes(label))!;
  const input = (el.querySelector("input") ?? document.getElementById(el.htmlFor)) as HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return input;
}
const session = (id = "u-guest", over: object = {}) => ({
  accessToken: `access-${id}`, refreshToken: `refresh-${id}`, expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  sessionEndsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), user: { id, kind: "guest", firstName: id === "u-two" ? "Zawadi" : "Imani" }, ...over,
}) as never;
/** Somebody else signs in on a link in another tab. */
const otherTab = () => localStorage.setItem("tn.guest.session.v1", JSON.stringify({ refreshToken: "refresh-u-two", sessionEndsAt: "2030-02-01T00:00:00Z", userId: "u-two", firstName: "Zawadi", kind: "guest" }));
async function open(first: () => Response | Promise<Response>, code = CODE, preview = party()) {
  answer = first;
  await act(async () => root.render(<GuestParty code={code} preview={preview} />));
  await settle();
}

// The code the page loads later is loaded before, so that no test waits for a file.
await Promise.all([import("../_components/HostLook"), import("@tonightly/contracts"), import("../../_lib/api")]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(new Date("2029-12-30T09:00:00Z"));
  vi.stubEnv("NODE_ENV", "production"); // stand-ins need not be whole answers
  localStorage.clear();
  _resetApiForTests();
  _resetStoreForTests();
  visible = true;
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (visible ? "visible" : "hidden") });
  reads = [];
  sentRsvps = [];
  onRsvp = no(503, "unavailable");
  onSignOut = () => Response.json({});
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://web.test");
    if (u.pathname === `/parties/${PLAN}`) {
      reads.push({ auth: new Headers(init?.headers).get("authorization"), query: u.search, ...(init?.cache ? { cache: init.cache } : {}) });
      return answer();
    }
    if (u.pathname === `/parties/${PLAN}/rsvp`) {
      sentRsvps.push(JSON.parse(String(init?.body)));
      return onRsvp();
    }
    if (u.pathname === "/auth/refresh") {
      const { refreshToken } = JSON.parse(String(init?.body)) as { refreshToken: string };
      return Response.json(session(refreshToken.replace("refresh-", "")));
    }
    if (u.pathname === "/auth/otp/start") return Response.json({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 });
    if (u.pathname === "/auth/otp/verify") return Response.json({ ...(session() as object), isNewAccount: false });
    if (u.pathname === "/auth/sign-out") return onSignOut();
    if (u.pathname === "/parties") return Response.json({ parties: [] });
    return no(503, "unavailable")();
  }));
  saveSession(session());
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  delete (document as { visibilityState?: unknown }).visibilityState;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("the address goes as soon as the server no longer gives it", () => {
  const WAYS: [string, () => Response, string][] = [
    ["the party is called off", ok(view({ rsvp: rsvp() }, { status: "cancelled", joinable: false, rsvpOpen: false })), "Amani called this party off"],
    ["the guest is taken off the list", ok(view({ rsvp: rsvp({ accepted: false, declined: true }) })), "Not this time"],
    ["one of the two blocks the other", GONE, "This link has expired."],
    ["the guest said elsewhere that they can't come", ok(view({ rsvp: rsvp({ answer: "cant" }) })), "You can't make it"],
    ["the host takes the address away", ok(isIn(null)), "Amani hasn't added the address yet."],
    ["the server refuses this person", no(403, "forbidden", "Not for you."), "We couldn't open the invite"],
    ["the sign-in is ended", no(401, "session_ended"), "RSVP with your number"],
  ];
  it.each(WAYS)("%s: with the next reading, and no reload", async (_way, then, says) => {
    await open(ok(isIn()));
    expect(text()).toContain(HOME);
    answer = then;
    await pass(POLL_MS);
    expect(text()).not.toContain(HOME);
    expect(text()).toContain(says);
  });

  it.each(WAYS)("%s: at once when the person comes back to the page", async (_way, then, says) => {
    await open(ok(isIn()));
    await look(false);
    answer = then;
    await look(true);
    expect(text()).not.toContain(HOME);
    expect(text()).toContain(says);
  });

  it("a listed place and the names of who is going go with it", async () => {
    await open(ok(view({ rsvp: rsvp(), venue: { placeId: PLAN, name: "Sample Rooms", areaName: "Karen" }, whoIsGoing: ["Zawadi"] })));
    expect(text()).toContain("Sample Rooms");
    expect(text()).toContain("Zawadi");
    answer = offline;
    await pass(TRUSTED_MS + POLL_MS);
    expect(text()).not.toMatch(/Sample Rooms|Zawadi/);
  });

  it("a page that was let go is read again, and opens again when the server gives it again", async () => {
    await open(ok(isIn()));
    answer = GONE;
    await pass(POLL_MS);
    expect(text()).not.toContain("Garden party");
    answer = ok(isIn());
    await pass(POLL_MS);
    expect(text()).toContain(HOME);
  });
});

it("a new address, day and time stand without a reload", async () => {
  await open(ok(isIn()));
  expect(text()).toContain("Sat 5 Jan · 7 – 11pm");
  answer = ok(isIn(NEW_HOME, { planDate: "2030-01-06", window: { start: "2030-01-06T20:00:00+03:00", end: "2030-01-06T22:00:00+03:00" } }));
  await pass(POLL_MS);
  expect(text()).toContain(NEW_HOME);
  expect(text()).not.toContain(HOME);
  expect(text()).toContain("Sun 6 Jan · 8 – 10pm");
});

it("a waiting guest who is let in sees the address; an unseen page asks nothing", async () => {
  await open(ok(waiting()));
  expect(text()).toContain("Amani hasn't let you in yet.");
  await look(false);
  const before = reads.length;
  await pass(3 * POLL_MS);
  expect(reads).toHaveLength(before);
  answer = ok(isIn());
  await look(true);
  expect(text()).toContain(HOME);
});

describe("no answer", () => {
  it("the address stands for a minute, then goes; Try again brings it back", async () => {
    await open(ok(isIn()));
    answer = offline;
    await pass(TRUSTED_MS - 1000);
    expect(text()).toContain(HOME);
    await pass(1000);
    expect(text()).not.toContain(HOME);
    expect(text()).not.toContain("has you on the list");
    expect(text()).toContain("We can't check this right now");
    await click("Try again");
    expect(text()).toContain("We can't check this right now");
    answer = ok(isIn());
    await click("Try again");
    expect(text()).toContain(HOME);
  });

  it("back in reach: read at once, with no tap", async () => {
    await open(ok(isIn()));
    answer = offline;
    await pass(TRUSTED_MS);
    answer = ok(isIn(NEW_HOME));
    await fire(window, new Event("online"));
    expect(text()).toContain(NEW_HOME);
  });

  it.each([["our side is down", no(503, "unavailable")], ["too many readings", no(429, "rate_limited")]])("%s counts as no answer, not as a no", async (_what, r) => {
    await open(ok(isIn()));
    answer = r;
    await pass(POLL_MS);
    expect(text()).toContain(HOME);
    await pass(TRUSTED_MS);
    expect(text()).toContain("We can't check this right now");
  });

  it("a reading that hangs holds up nothing: the address goes, and the next reading is made", async () => {
    await open(ok(isIn()));
    answer = () => new Promise<Response>(() => {});
    await pass(TRUSTED_MS);
    expect(text()).not.toContain(HOME);
    answer = ok(isIn());
    await pass(ANSWER_MS + POLL_MS);
    expect(text()).toContain(HOME);
  });

  it("back after longer than a minute: the old address is not shown while the server is asked", async () => {
    await open(ok(isIn()));
    visible = false;
    // The phone slept: the clock moved on, and no timer ran.
    vi.setSystemTime(Date.now() + 3_600_000);
    const slow = later();
    answer = slow.wait;
    await look(true);
    expect(text()).not.toContain(HOME);
    await slow.give(ok(isIn(NEW_HOME)));
    expect(text()).toContain(NEW_HOME);
  });
});

describe("the browser's back view", () => {
  it("holds no address, and shows one only after a new answer", async () => {
    await open(ok(isIn()));
    act(() => void window.dispatchEvent(page("pagehide")));
    expect(text()).not.toContain(HOME); // in the page as the browser keeps it
    const slow = later();
    answer = slow.wait;
    await fire(window, page("pageshow"));
    expect(text()).not.toContain(HOME);
    await slow.give(ok(isIn(NEW_HOME)));
    expect(text()).toContain(NEW_HOME);
  });

  it("signed out meanwhile: the sign-in, and no address", async () => {
    await open(ok(isIn()));
    await fire(window, page("pagehide"));
    clearSession();
    await fire(window, page("pageshow"));
    expect(text()).toContain("RSVP with your number");
    expect(text()).not.toContain(HOME);
  });
});

describe("a late answer never puts an old address back", () => {
  it("a reading from before the person went away, answered after the new one", async () => {
    await open(ok(isIn()));
    const old = later();
    answer = old.wait;
    await pass(POLL_MS);
    await look(false);
    answer = ok(view({ rsvp: rsvp({ accepted: false, declined: true }) }));
    await look(true);
    expect(text()).toContain("Not this time");
    await old.give(ok(isIn()));
    expect(text()).not.toContain(HOME);
    expect(text()).toContain("Not this time");
  });

  it("a reading answered after the person signed out", async () => {
    await open(ok(isIn()));
    const old = later();
    answer = old.wait;
    await pass(POLL_MS);
    await click("Sign out");
    expect(readSession()).toBeNull();
    await old.give(ok(isIn()));
    expect(text()).not.toContain(HOME);
    expect(text()).toContain("RSVP with your number");
  });

  it("a reading asked for more than a minute ago", async () => {
    await open(ok(waiting()));
    const old = later();
    answer = old.wait;
    await pass(POLL_MS);
    vi.setSystemTime(Date.now() + TRUSTED_MS);
    let shown = false;
    const watch = new MutationObserver(() => { shown ||= text().includes(HOME); });
    watch.observe(box, { childList: true, subtree: true, characterData: true });
    await old.give(ok(isIn()));
    watch.disconnect();
    expect(shown).toBe(false); // not for a moment either
  });

  it("an RSVP answered after the person went away and came back", async () => {
    await open(ok(isIn()));
    await click("Change my answer");
    await click("Maybe");
    const old = later();
    onRsvp = old.wait;
    await click("Send RSVP");
    await fire(window, page("pagehide"));
    await fire(window, page("pageshow"));
    const slow = later();
    answer = slow.wait;
    await old.give(ok(isIn()));
    expect(text()).not.toContain(HOME);
    await slow.give(GONE);
    expect(text()).toContain("This link has expired.");
  });
});

describe("signed out, or somebody else signed in, in another tab", () => {
  it("signed out: the address goes at once", async () => {
    await open(ok(isIn()));
    localStorage.clear();
    await fire(window, new Event("storage"));
    expect(text()).not.toContain(HOME);
    expect(text()).toContain("RSVP with your number");
  });

  it("somebody else: they see what is theirs, asked for as them", async () => {
    await open(ok(isIn()));
    otherTab();
    answer = ok(waiting());
    await fire(window, new Event("storage"));
    expect(reads.at(-1)!.auth).toBe("Bearer access-u-two");
    expect(text()).not.toContain(HOME);
    expect(text()).toContain("Signed in as Zawadi");
  });
});

describe("only what is asked for the person who is here counts", () => {
  it("somebody else signs in, on a slow line: the address of the first goes at once, before the new answer", async () => {
    await open(ok(isIn()));
    otherTab();
    const slow = later();
    answer = slow.wait;
    await fire(window, new Event("storage"));
    expect(text()).not.toContain(HOME);
    expect(text()).not.toContain("has you on the list");
    await slow.give(ok(waiting()));
    expect(text()).toContain("Signed in as Zawadi");
  });

  it("a reading answered while a slow sign-out is on its way", async () => {
    await open(ok(isIn()));
    const old = later();
    answer = old.wait;
    await pass(POLL_MS);
    const out = later();
    onSignOut = out.wait;
    await click("Sign out");
    expect(readSession()).not.toBeNull(); // still on its way
    await old.give(ok(isIn()));
    expect(text()).not.toContain(HOME);
    await out.give(() => Response.json({}));
    expect(text()).not.toContain(HOME);
    expect(text()).toContain("RSVP with your number");
  });

  it("somebody else is signed in by the time the answer comes, and no tab said so", async () => {
    await open(ok(waiting()));
    const old = later();
    answer = old.wait;
    await pass(POLL_MS);
    otherTab();
    answer = ok(waiting());
    let shown = false;
    const watch = new MutationObserver(() => { shown ||= text().includes(HOME); });
    watch.observe(box, { childList: true, subtree: true, characterData: true });
    await old.give(ok(isIn()));
    watch.disconnect();
    expect(shown).toBe(false);
    expect(reads.at(-1)!.auth).toBe("Bearer access-u-two");
    expect(text()).toContain("Signed in as Zawadi");
  });

  it("a late failure takes nothing away from a newer answer", async () => {
    await open(ok(isIn()));
    const old = later();
    answer = old.wait;
    await pass(POLL_MS);
    await look(false);
    answer = ok(isIn(NEW_HOME));
    await look(true);
    await old.give(GONE);
    expect(text()).toContain(NEW_HOME);
    expect(text()).not.toContain("expired");
  });
});

describe("a slow or cut line", () => {
  it("a reading does not wait in the browser for the one before it", async () => {
    await open(ok(isIn()));
    await pass(POLL_MS);
    expect(reads).toHaveLength(2);
    expect(reads.map((r) => r.cache)).toEqual(["no-store", "no-store"]);
  });

  it("refused, then Try again with no line: it says at once that it failed, and shows no address", async () => {
    await open(ok(isIn()));
    answer = no(403, "forbidden", "Not for you.");
    await pass(POLL_MS);
    answer = offline;
    await click("Try again");
    expect(text()).toContain("We can't reach the internet.");
    expect(text()).not.toContain("Opening the invite");
    expect(text()).not.toContain(HOME);
  });

  it("somebody else signs in with no line: it says at once that it failed, and shows no address", async () => {
    await open(ok(isIn()));
    otherTab();
    answer = offline;
    await fire(window, new Event("storage"));
    expect(text()).toContain("We couldn't open the invite");
    expect(text()).not.toContain(HOME);
  });
});

describe("a party that does not come back is read less often", () => {
  const over = { status: "over", joinable: false, rsvpOpen: false } as const;
  const inAnHour = async () => { reads.length = 0; for (let i = 0; i < 60; i++) await pass(60_000); return reads.length; };

  it("called off: about once a minute", async () => {
    await open(ok(view({ rsvp: rsvp() }, { ...over, status: "cancelled" })));
    expect(await inAnHour()).toBeLessThanOrEqual(60);
    expect(reads.length).toBeGreaterThan(45);
  });

  it("over, with no address on the page: seldom, and always in time to be trusted", async () => {
    await open(ok(waiting(over)));
    let unsure = false;
    const watch = new MutationObserver(() => { unsure ||= text().includes("We can't check this"); });
    watch.observe(box, { childList: true, subtree: true, characterData: true });
    expect(await inAnHour()).toBeLessThanOrEqual(90);
    watch.disconnect();
    expect(unsure).toBe(false);
  });

  it("over, and one reading fails: there is time for another before the page says that it cannot check", async () => {
    await open(ok(waiting(over)));
    answer = offline;
    await pass(45_000);
    expect(reads.length).toBeGreaterThan(1);
    answer = ok(waiting(over));
    let unsure = false;
    const watch = new MutationObserver(() => { unsure ||= text().includes("We can't check this"); });
    watch.observe(box, { childList: true, subtree: true, characterData: true });
    await pass(40_000);
    watch.disconnect();
    expect(unsure).toBe(false);
    expect(text()).toContain("nothing more to do");
  });

  it("over, with the address on the page: as often as before, so it goes as soon as before", async () => {
    await open(ok(isIn(HOME, over)));
    expect(await inAnHour()).toBe(360);
    answer = ok(view({ rsvp: rsvp({ accepted: false, declined: true }) }, over));
    await pass(POLL_MS);
    expect(text()).not.toContain(HOME);
  });

  it("read at once all the same when the person comes back", async () => {
    await open(ok(view({ rsvp: rsvp() }, { ...over, status: "cancelled" })));
    await look(false);
    await look(true);
    expect(reads).toHaveLength(2);
  });

  it("only then: a listed place and the names count as the address does", () => {
    expect(restOf(isIn())).toBe(0);
    expect(restOf(view({ venue: { placeId: PLAN, name: "Sample Rooms", areaName: null } }, over))).toBe(0);
    expect(restOf(view({ whoIsGoing: ["Zawadi"] }, over))).toBe(0);
    expect(restOf(asHost(over))).toBe(REST_MS.over); // the host's page shows no address
    expect(Math.max(...Object.values(REST_MS))).toBeLessThan(TRUSTED_MS);
  });
});

it("a number with no party: one sentence that is true for every reason", async () => {
  await act(async () => root.render(<PartyGone />));
  await until(() => text().includes("Your parties"));
  expect(text()).toContain("We have no party to show for this number. Ask the host.");
});

describe("signed out with the link off", () => {
  const off = ok(isIn(HOME, { joinable: false }));
  const ways: [string, () => Promise<void>][] = [
    ["here", () => click("Sign out")],
    ["in another tab", async () => { localStorage.clear(); await fire(window, new Event("storage")); }],
  ];
  it.each(ways)("%s: the party is not called full, and nobody is asked to RSVP", async (_where, signOut) => {
    await open(ok(isIn()));
    answer = off;
    await pass(POLL_MS);
    await signOut();
    expect(text()).toContain("Already answered?");
    expect(text()).not.toMatch(/full|still room|RSVP by|Plus-one/);
    expect(text()).not.toContain(HOME);
    await click("I already RSVP'd");
    expect(text()).toContain("Sign in with the number you RSVP'd with to see your RSVP.");
    expect(text()).not.toMatch(/RSVP with your number|who's coming/);
  });
});

it("opened without a link, then signed out: nobody is asked to RSVP", async () => {
  await open(ok(isIn()), "");
  await click("Sign out");
  expect(text()).toContain("Already answered?");
  expect(text()).not.toMatch(/RSVP with your number|who's coming|RSVP by|Plus-one/);
  expect(text()).not.toContain(HOME);
});

describe("a host with no name", () => {
  const nameless = { hostFirstName: null };
  const CASES: [string, PartyView, string[]][] = [
    ["a guest who waits", waiting(nameless), ["The host invited you to", "The address is only for guests the host lets in."]],
    ["a guest who can't come", view({ rsvp: rsvp({ answer: "cant" }) }, nameless), ["Thanks for letting the host know."]],
    ["called off", view({ rsvp: rsvp() }, { ...nameless, status: "cancelled", joinable: false, rsvpOpen: false }), ["The host called this party off", "Ask the host."]],
  ];
  it.each(CASES)("%s: a small \"the\" inside a sentence", async (_who, v, says) => {
    await open(ok(v), CODE, v.party);
    for (const s of says) expect(text()).toContain(s);
  });
  it("somebody who can still answer", async () => {
    clearSession();
    await open(GONE, CODE, party(nameless));
    expect(text()).toContain("So the host knows who's coming. The address is only for guests the host lets in.");
  });
  it.each<[string, Partial<Party>]>([["no room", {}], ["closed", { rsvpOpen: false }]])("signed out, %s: the same when asking about room", async (_why, over) => {
    clearSession();
    await open(GONE, CODE, party({ ...nameless, joinable: false, ...over }));
    expect(text()).toContain(over.rsvpOpen === false ? "RSVPs are closed" : "Ask the host if there's still room.");
    expect(text()).not.toMatch(/(Ask|So|guests|letting) The host/);
  });
  it("signed in with no answer, and no room", async () => {
    await open(ok(view({}, { ...nameless, joinable: false })), CODE, party({ ...nameless, joinable: false }));
    expect(text()).toContain("Ask the host if there's still room.");
  });
});

describe("what the guest is typing", () => {
  it("stays through readings, with the same field in use, and is sent", async () => {
    await open(ok(view()));
    await click("Going");
    await click("Me + 1");
    const field = await type(FOOD, "No nuts");
    field.focus();
    answer = ok(view({}, { goingCount: 9 }));
    await pass(3 * POLL_MS);
    expect(text()).toContain("9 people going");
    expect(field.isConnected).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("No nuts");
    answer = offline;
    await pass(2 * TRUSTED_MS);
    expect(field.isConnected && field.value).toBe("No nuts");
    onRsvp = ok(waiting());
    await click("Send RSVP");
    expect(sentRsvps).toEqual([{ linkCode: CODE, answer: "going", answers: { [FOOD]: "No nuts" }, plusOnes: 1 }]);
    expect(text()).toContain("Amani hasn't let you in yet.");
  });

  it("is there again after the invite was closed for a while", async () => {
    await open(ok(view()));
    await click("Going");
    await type(FOOD, "No nuts");
    answer = ok(view({}, { joinable: false }));
    await pass(POLL_MS);
    expect(text()).toContain("This party is full");
    answer = ok(view());
    await pass(POLL_MS);
    expect((box.querySelector("input") as HTMLInputElement).value).toBe("No nuts");
  });

  it("fewer people allowed meanwhile: the answer can still be sent", async () => {
    await open(ok(view()));
    await click("Going");
    await click("Me + 1");
    answer = ok(view({}, { plusOnesAllowed: 0 }));
    await pass(POLL_MS);
    onRsvp = ok(waiting());
    await click("Send RSVP");
    expect(sentRsvps).toMatchObject([{ plusOnes: 0 }]);
  });

  it("does not wait for the next person on a shared phone", async () => {
    await open(ok(view()));
    await click("Going");
    await type(FOOD, "No nuts");
    await click("Sign out");
    expect(box.innerHTML).not.toContain("No nuts");
    // The same number again: the form is empty.
    await type("First name", "Imani");
    await type("Phone", "0700000000");
    await act(async () => box.querySelector("form")!.requestSubmit());
    await until(() => text().includes("Enter your code"));
    await type("6-digit code", "123456");
    await until(() => text().includes("Are you coming?"));
    await click("Going");
    expect(box.querySelector("input")!.value).toBe("");
  });

  it("is not shown to somebody else who signs in in another tab", async () => {
    await open(ok(view()));
    await click("Going");
    await type(FOOD, "No nuts");
    otherTab();
    await fire(window, new Event("storage"));
    expect(text()).toContain("Signed in as Zawadi");
    await click("Going");
    expect(box.querySelector("input")!.value).toBe("");
  });

  it("a refused RSVP is followed by what is true now", async () => {
    await open(ok(isIn()));
    await click("Change my answer");
    onRsvp = no(403, "forbidden", "The host couldn't fit you in this time.");
    answer = ok(view({ rsvp: rsvp({ accepted: false, declined: true }) }));
    await click("Send RSVP");
    expect(text()).toContain("Not this time");
  });
});

describe("the host", () => {
  const mainSignIn = () => {
    clearSession();
    localStorage.setItem("tn.session.v1", JSON.stringify(session("u-host", { user: { id: "u-host", kind: "member", firstName: "Amani" } })));
  };

  it("signed in to Plansy, not on the link: known, and never asked to RSVP", async () => {
    mainSignIn();
    await open(ok(asHost()));
    await until(() => text().includes("the host"));
    expect(reads[0]).toEqual({ auth: "Bearer access-u-host", query: "" });
    expect(text()).toContain("You're the host");
    expect(text()).toContain("3 going, 1 waiting for you");
    expect(text()).not.toMatch(/RSVP with your number|Are you coming/);
    expect(button("Sign out")).toBeUndefined();
    answer = ok(asHost({ status: "cancelled" }));
    await pass(POLL_MS);
    expect(text()).toContain("This party is called off");
  });

  const hostOf = (linkOn: boolean, p: Partial<Party> = {}) => { const v = asHost(p); return { ...v, host: { ...v.host!, linkOn } }; };
  const SHARE = "from the link you share";
  it.each([
    ["the link works", hostOf(true), ["Guests answer on this page, from the link you share."], ["Your link is off", "RSVPs are closed"]],
    ["the link is off", hostOf(false, { joinable: false }), ["Your link is off. New guests can't open it."], [SHARE, "full", "closed"]],
    ["RSVPs are closed", hostOf(true, { joinable: false, rsvpOpen: false }), ["RSVPs are closed."], [SHARE, "Your link is off", "full"]],
    ["both", hostOf(false, { joinable: false, rsvpOpen: false }), ["Your link is off. New guests can't open it. RSVPs are closed."], [SHARE, "full"]],
    ["the party is full", hostOf(true, { joinable: false }), ["This party is full. New guests can't answer on this page."], [SHARE, "Your link is off", "closed"]],
  ] as [string, PartyView, string[], string[]][])("reads what their link does: %s", async (_what, v, says, never) => {
    await open(ok(v));
    for (const s of says) expect(text()).toContain(s);
    for (const s of never) expect(text()).not.toContain(s);
  });

  it("no answer for a minute: no words that are for a guest", async () => {
    await open(ok(asHost()));
    answer = offline;
    await pass(TRUSTED_MS);
    expect(text()).toContain("This page fills in again as soon as we can. The day and time above may have changed too.");
    expect(text()).not.toContain("on the list");
  });

  it("a guest with the main sign-in keeps the form, and what is typed in it, while the server is asked", async () => {
    mainSignIn();
    const slow = later();
    await open(slow.wait);
    await until(() => reads.length > 0);
    const field = await type("First name", "Imani");
    expect(text()).toContain("RSVP with your number");
    await slow.give(GONE);
    expect(field.isConnected && field.value).toBe("Imani");
  });

  it("a late answer about the host changes nothing for a guest who has signed in on the link meanwhile", async () => {
    mainSignIn();
    const slow = later();
    await open(slow.wait);
    await until(() => reads.length > 0);
    answer = ok(waiting());
    await type("First name", "Imani");
    await type("Phone", "0700000000");
    await act(async () => box.querySelector("form")!.requestSubmit());
    await until(() => text().includes("Enter your code"));
    await type("6-digit code", "123456");
    await until(() => text().includes("Amani hasn't let you in yet."));
    await slow.give(ok(asHost()));
    expect(text()).toContain("Amani hasn't let you in yet.");
    expect(text()).not.toContain("You're the host");
    await pass(POLL_MS);
    expect(reads.at(-1)!.auth).toBe("Bearer access-u-guest");
  });

  it.each([["somebody else", ok(isIn())], ["somebody who has not answered", GONE], ["no connection", offline]])("%s with the main sign-in: the sign-in of the link, and no address", async (_who, r) => {
    mainSignIn();
    await open(r);
    await until(() => reads.length > 0);
    await settle();
    expect(reads).toHaveLength(1);
    expect(text()).toContain("RSVP with your number");
    expect(text()).not.toContain(HOME);
  });
});

it.each([[0, null], [1, "Plus-one welcome"], [2, "Bring up to 2"], [5, "Bring up to 5"]])("%i plus-ones allowed: %s", async (n, says) => {
  await open(ok(view({}, { plusOnesAllowed: n })));
  if (says) expect(text()).toContain(says);
  for (const other of ["Plus-one welcome", "Bring up to"]) if (!says?.startsWith(other)) expect(text()).not.toContain(other);
});

describe("every state says only what is true", () => {
  const over = { status: "over", joinable: false, rsvpOpen: false } as const;
  const ONLY = "The address is only for guests Amani lets in.";
  const STATES: [string, () => Response, string[], string[]][] = [
    ["waiting", ok(waiting()), ["Going", "Amani hasn't let you in yet.", ONLY], ["on the list"]],
    ["let in", ok(isIn()), ["Amani has you on the list.", HOME, "Only for guests on the list."], [ONLY, "hasn't"]],
    ["let in, no address yet", ok(isIn(null)), ["Amani has you on the list.", "Amani hasn't added the address yet."], [ONLY]],
    ["told no", ok(view({ rsvp: rsvp({ accepted: false, declined: true }) })), ["Not this time", "Amani couldn't fit you in"], ["address", "Change my answer"]],
    ["can't come", ok(view({ rsvp: rsvp({ answer: "cant" }) })), ["You can't make it", "Thanks for letting Amani know."], ["address", "on the list"]],
    ["called off", ok(view({ rsvp: rsvp() }, { ...over, status: "cancelled" })), ["Amani called this party off", "please don't travel"], ["on the list", "address", "Change my answer"]],
    ["over, was let in", ok(isIn(HOME, over)), ["This party is over", "Amani had you on the list."], ["has you", "Change my answer", "Add to calendar"]],
    ["over, was waiting", ok(waiting(over)), ["This party is over", "nothing more to do"], ["hasn't let you in", "Change my answer"]],
    ["blocked", GONE, ["This link has expired."], ["Garden party", "Amani", "address"]],
    ["link off, had answered", ok(isIn(HOME, { joinable: false })), ["Amani has you on the list.", HOME], ["full", "expired"]],
    ["link off, had not answered", GONE, ["This link has expired."], ["Are you coming?", "full"]],
    ["RSVPs closed, had not answered", ok(view({}, { joinable: false, rsvpOpen: false, rsvpDeadline: "2029-12-29T09:00:00Z" })), ["RSVPs are closed"], ["RSVP by", "full"]],
    ["no approval asked, not answered", ok(view({}, { approvalNeeded: false })), ["The address is only for guests who answer Going or Maybe."], ["lets in"]],
    ["no approval asked any more, but still waiting for room", ok(waiting({ approvalNeeded: false, joinable: false })), ["Amani hasn't let you in yet.", "The address is only for guests on the list."], ["who answer", ONLY]],
    ["over, was let in, no address", ok(isIn(null, over)), ["This party is over", "Amani had you on the list."], ["hasn't added", "It shows here", "people going"]],
    ["called off: nobody is counted as going", ok(view({ rsvp: rsvp() }, { ...over, status: "cancelled" })), ["Amani called this party off"], ["people going", "Plus-one"]],
    ["told no: nothing asks for an answer", ok(view({ rsvp: rsvp({ accepted: false, declined: true }) }, { rsvpDeadline: "2030-01-04T09:00:00Z" })), ["Not this time"], ["RSVP by", "Plus-one"]],
  ];
  it.each(STATES)("%s", async (_state, r, says, never) => {
    await open(r);
    for (const s of says) expect(text()).toContain(s);
    for (const s of never) expect(text()).not.toContain(s);
  });

  it("signed out: with room, full, closed, over, and opened from their own list", async () => {
    clearSession();
    const at = async (p: Partial<Party>, code = CODE) => { await act(async () => root.render(<GuestParty key={JSON.stringify(p) + code} code={code} preview={party(p)} />)); await settle(); return text(); };
    expect(await at({})).toContain(`So Amani knows who's coming. ${ONLY}`);
    expect(await at({ joinable: false })).toContain("This party is full");
    expect(await at({ joinable: false, rsvpOpen: false })).toContain("RSVPs are closed");
    const ended = await at(over);
    expect(ended).toContain("This party is over");
    expect(ended).not.toContain("still room");
    // The link is switched off: the page cannot know that the party is full.
    expect(await at({ joinable: false }, "")).not.toContain("full");
    expect(reads).toEqual([]);
  });
});

it("a view that cannot be trusted holds nothing that only a guest on the list may know", () => {
  const v = withoutAddress(view({ rsvp: rsvp(), address: HOME, venue: { placeId: PLAN, name: "Sample Rooms", areaName: null }, whoIsGoing: ["Zawadi"] }));
  expect(v).toEqual(view({ rsvp: rsvp() }));
});

it("what a failed reading means", () => {
  const e = (status: number, code = "x") => new ApiCallError(status, code as never, "");
  expect([e(401), e(400, "session_ended")].map(meaningOf)).toEqual(["signed-out", "signed-out"]);
  expect([e(404), e(410)].map(meaningOf)).toEqual(["gone", "gone"]);
  expect([e(403), e(400), new WrongPartyError()].map(meaningOf)).toEqual(["refused", "refused", "refused"]);
  expect([e(0), e(408), e(409), e(429), e(500), e(503), new TypeError("x"), new Error("x")].map(meaningOf)).toEqual(Array(8).fill("no-answer"));
});

describe("too few places left", () => {
  it.each([
    ["by the link", view(), "Only 2 places are left."],
    ["on a second answer", isIn(), "Only 1 more place is left."],
  ] as const)("%s: the page says what the server says, and the form stays", async (_, first, words) => {
    saveSession(session());
    await open(ok(first));
    if (first.rsvp) await click("Change my answer");
    else await click("Going");
    await click("Me + 1");
    onRsvp = no(409, "plan_full", words);
    await click("Send RSVP");
    await until(() => box.querySelector('[role="alert"]') !== null);
    expect(sentRsvps).toHaveLength(1);
    expect(box.querySelector('[role="alert"]')!.textContent).toBe(words);
    expect(text()).not.toContain("is full");
    expect(button("Send RSVP")).toBeTruthy();
  });
});
