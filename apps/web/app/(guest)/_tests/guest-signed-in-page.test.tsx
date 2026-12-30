// @vitest-environment jsdom
// The guest page, the "I decide" page and "Got a code?" with someone signed in: whose the taps are, and who is
// asked before a guest place becomes an account's. The replies are stand-ins; all data is made up.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GuestIDecide } from "@tonightly/contracts";

vi.mock("next/navigation", () => {
  const router = { push: vi.fn(), replace: vi.fn() };
  return { useRouter: () => router, useSearchParams: () => new URLSearchParams(""), usePathname: () => "/plans" };
});
// Loaded with the tap; read once here so a test does not wait for the file.
await import("../_components/guest/AsSelf");
const { GuestApp } = await import("../_components/guest/GuestApp");
const { IDecideGuest } = await import("../_components/guest/IDecideGuest");
const { SessionProvider } = await import("../../../src/consumer/session/SessionProvider");
const { noteFor } = await import("../../../src/consumer/me/tillyAnswer");
const { PlansList } = await import("../../../src/consumer/plan/PlansList");
type Card = Parameters<typeof GuestApp>[0]["initial"];
type AskCard = Parameters<typeof IDecideGuest>[0]["initial"];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const CODE = "FRIDINNER";
const PLAN = "11111111-1111-4111-8111-111111111111";
const option = (pitchId: string, name: string, mine: "in" | null = null) => ({ pitchId, name, meta: null, photoUrl: null, counts: null, mine, picked: mine === "in" });
const card = (over: Partial<Card> = {}): Card => ({
  planId: PLAN, status: "voting", mode: "simple", shape: "pick_place", title: "Dinner", area: "Westlands", date: "2030-12-25", window: null, cutoff: null, organiser: "Nia", inCount: 2,
  options: [option("p1", "Mlima Rooftop"), option("p2", "Pepper Court")], winner: null, you: null, names: null, plusGuests: 0, ...over,
});
const facts = (over: Partial<GuestIDecide> = {}): GuestIDecide => ({
  phase: "asking", rev: 1, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2030-12-25T16:00:00Z", end: "2030-12-25T19:00:00Z", timeZone: "Africa/Nairobi",
  timeFixed: false, wallpaper: "night-dinner", inCount: 3, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null, ...over,
});
const ask = (over: Partial<Card> = {}, f: Partial<GuestIDecide> = {}): AskCard => ({ ...card({ options: [], ...over }), iDecide: facts(f) }) as AskCard;
const asAmani = { you: { firstName: "Amani", state: "in" as const }, names: ["Amani", "Nia"] };

let calls: { key: string; body: unknown }[];
let joins: object[];
let page: Card;
const joinBodies = () => calls.filter((c) => c.key === "POST /guest-api/join").map((c) => c.body);
/** Changes sent as this browser's guest. */
const guestCalls = () => calls.filter((c) => c.key.includes(`/guest-api/${CODE}`) && !c.key.startsWith("GET")).map((c) => c.key);

const signIn = (firstName = "Zuri") => localStorage.setItem("tn.session.v1", JSON.stringify({
  accessToken: "made-up", refreshToken: "made-up-refresh", expiresAt: new Date(Date.now() + 900_000).toISOString(), sessionEndsAt: new Date(Date.now() + 86_400_000).toISOString(),
  user: { id: "u-made-up", kind: "member", firstName, deleteAt: null },
}));

let root: Root;
let box: HTMLElement;
const waitFor = (f: () => void) => act(() => vi.waitFor(f));
const mount = async (node: ReactElement) => { await act(async () => root.render(node)); };
const byText = (t: string) => [...box.querySelectorAll("button")].find((b) => b.textContent?.trim() === t);
const click = async (t: string) => {
  const b = byText(t);
  expect(b, `the button "${t}"`).toBeTruthy();
  await act(async () => b!.click());
};
const see = (t: string) => waitFor(() => expect(box.textContent).toContain(t));

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production"); // the client checks whole answers otherwise; these stand-ins are small
  localStorage.clear();
  calls = [];
  joins = [];
  page = card();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${new URL(url, "http://web.test").pathname}`;
    calls.push({ key, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (key === "POST /guest-api/join") return Response.json(joins.shift() ?? { planId: PLAN, joinApproved: true, state: "in" });
    if (key === `GET /guest-api/${CODE}`) return Response.json({ card: page });
    if (key === "GET /plans") return Response.json({ plans: [] });
    if (key.includes("/guest-api/")) return Response.json({ card: page });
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

const QUESTION = { planId: PLAN, joinApproved: false, state: "invited", guestPlaceQuestion: { firstName: "Amani" } };

describe("the guest page, signed in, with no guest here", () => {
  it("says the answer counts as them, and a tap joins them, not a guest", async () => {
    signIn();
    await mount(<GuestApp code={CODE} initial={card()} />);
    expect(box.textContent).toContain("You're signed in as Zuri, so your answer counts as you.");
    await click("I can't make it");
    await waitFor(() => expect(joinBodies()).toEqual([{ linkCode: CODE, answer: "out" }]));
    expect(guestCalls()).toEqual([]);
  });
});

describe("the guest page, signed in, on a browser that holds a guest's place", () => {
  beforeEach(() => signIn());
  const amani = () => card({ ...asAmani, options: [option("p1", "Mlima Rooftop", "in"), option("p2", "Pepper Court")] });

  // The two privacy notices say so (/privacy and /privacy/app): this page has no card, and it asks as the guest.
  it("a question to Tilly goes out as this browser's guest, with no card first, whatever the person said about Tilly", async () => {
    localStorage.setItem("tn.tilly-off", noteFor("u-made-up"));
    await mount(<GuestApp code={CODE} initial={card({ ...asAmani, suggest: "open" })} />);
    const field = box.querySelector<HTMLInputElement>('[aria-label="Your question for Tilly"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "a rooftop");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => field.form!.requestSubmit());
    await waitFor(() => expect(guestCalls()).toEqual([`POST /guest-api/${CODE}/ask`]));
    expect(calls.map((c) => c.key).filter((k) => k.endsWith("/ask"))).toHaveLength(1);
    expect(box.querySelector('[data-testid="ask-ai_assistant"]')).toBeNull();
  });

  it("does not claim the answer is theirs; it says whose place it is and offers to move it", async () => {
    await mount(<GuestApp code={CODE} initial={amani()} />);
    expect(box.textContent).not.toContain("counts as you");
    expect(box.textContent).toContain("This browser is already on the plan as Amani.");
    await click("That's me, move it to my account");
    await waitFor(() => expect(joinBodies()).toEqual([{ linkCode: CODE, guestPlace: "mine", answer: "keep" }]));
  });

  it("not them: Amani's answers are put away, and a tap on the same place is theirs alone", async () => {
    await mount(<GuestApp code={CODE} initial={amani()} />);
    await click("That's not me");
    expect(box.textContent).toContain("so your answer counts as you");
    expect(box.textContent).not.toContain("Picked");
    expect(box.textContent).not.toContain("Amani");
    await act(async () => box.querySelector<HTMLButtonElement>("[aria-label=\"I'm in, Mlima Rooftop\"]")!.click());
    await waitFor(() => expect(joinBodies()).toEqual([{ linkCode: CODE, guestPlace: "not_mine" }]));
    expect(guestCalls()).toEqual([]);
  });

  it("a tap with nothing said yet asks first; only the yes is sent as a yes", async () => {
    joins = [QUESTION];
    await mount(<GuestApp code={CODE} initial={amani()} />);
    await act(async () => box.querySelector<HTMLButtonElement>("[aria-label=\"I'm in, Pepper Court\"]")!.click());
    await see("Is that you?");
    expect(joinBodies()).toEqual([{ linkCode: CODE }]);
    expect(calls.filter((c) => c.key.startsWith("PUT") || c.key.includes("votes"))).toEqual([]);
    await click("No, I'm someone else");
    await waitFor(() => expect(joinBodies()[1]).toEqual({ linkCode: CODE, guestPlace: "not_mine" }));
  });

  it("a name the organiser added: the question says it stays, and does not promise a move", async () => {
    joins = [{ ...QUESTION, guestPlaceQuestion: { firstName: "Baraka", addedByOrganiser: true } }, { planId: PLAN, joinApproved: false, state: "out", notOnPlan: "no_guest_place", addedName: { firstName: "Baraka" } }];
    await mount(<GuestApp code={CODE} initial={amani()} />);
    await click("I can't make it");
    await see("it stays on the plan either way");
    expect(box.textContent).not.toContain("move to your account");
    await click("Yes, that's me");
    await see("Only they can take it off the plan.");
  });

  it("Maybe, and the added name is theirs: they join as themself and the vote is saved", async () => {
    joins = [{ ...QUESTION, guestPlaceQuestion: { firstName: "Baraka", addedByOrganiser: true } }, { planId: PLAN, joinApproved: true, state: "in", addedName: { firstName: "Baraka" } }];
    await mount(<GuestApp code={CODE} initial={{ ...amani(), mode: "open" }} />);
    await act(async () => box.querySelector<HTMLButtonElement>('[aria-label="Maybe on Pepper Court"]')!.click());
    await see("it stays on the plan either way");
    await click("Yes, that's me");
    await waitFor(() => expect(joinBodies()[1]).toEqual({ linkCode: CODE, guestPlace: "mine" }));
    await waitFor(() => expect(calls.find((c) => c.key.includes(`/plans/${PLAN}/`))?.body).toEqual({ value: "maybe", via: "list" }));
    expect(guestCalls()).toEqual([]);
  });

  it("no answer: going back sends nothing more", async () => {
    joins = [QUESTION];
    page = amani();
    await mount(<GuestApp code={CODE} initial={amani()} />);
    await click("I can't make it");
    await see("Is that you?");
    await click("Back to the plan");
    expect(joinBodies()).toHaveLength(1);
    expect(guestCalls()).toEqual([]);
  });
});

describe("the \"I decide\" page, signed in", () => {
  it("never adds a nameless guest for a suggestion, and says what they can do", async () => {
    signIn();
    await mount(<IDecideGuest code={CODE} initial={ask()} />);
    expect(byText("Suggest something else")).toBeUndefined();
    expect(box.textContent).toContain("You can't suggest from an account yet. Say yes or no, and tell Nia your idea.");
  });

  it("signed in from another tab with the form open: the suggestion adds nobody", async () => {
    await mount(<IDecideGuest code={CODE} initial={ask()} />);
    await click("Suggest something else");
    signIn();
    await click("Suggest this time");
    expect(guestCalls()).toEqual([]);
    await see("You can't suggest from an account yet.");
  });

  it("someone with no account still suggests", async () => {
    page = ask({ you: { firstName: "Guest", state: "invited" } });
    await mount(<IDecideGuest code={CODE} initial={ask()} />);
    await click("Suggest something else");
    await click("Suggest this time");
    await waitFor(() => expect(guestCalls()).toEqual([`POST /guest-api/${CODE}/join`, `POST /guest-api/${CODE}/suggest`]));
  });

  it("with a guest's yes here: pressing the same yes is not the only way; the place can be moved, or left alone", async () => {
    signIn();
    page = ask(asAmani);
    await mount(<IDecideGuest code={CODE} initial={ask(asAmani)} />);
    expect(box.textContent).not.toContain("counts as you");
    await click("That's not me");
    expect(box.textContent).toContain("so your answer counts as you");
    await click("Yes");
    await waitFor(() => expect(joinBodies()).toEqual([{ linkCode: CODE, guestPlace: "not_mine" }]));
  });
});

describe("where the organiser lets people in", () => {
  it("a No from someone not on the plan says there is nothing to cancel", async () => {
    signIn();
    joins = [{ planId: PLAN, joinApproved: false, state: "out", notOnPlan: "nothing_to_cancel" }];
    await mount(<GuestApp code={CODE} initial={card()} />);
    await click("I can't make it");
    await see("You're not on this plan yet, so there is nothing to cancel.");
    expect(box.textContent).not.toContain("Asked to join");
  });
  it("a vote says that it was not saved", async () => {
    signIn();
    joins = [{ planId: PLAN, joinApproved: false, state: "in" }];
    await mount(<GuestApp code={CODE} initial={card()} />);
    await act(async () => box.querySelector<HTMLButtonElement>("[aria-label=\"I'm in, Pepper Court\"]")!.click());
    await see("Your vote wasn't saved");
  });
});

describe("joining by code on Plans", () => {
  it("a name the organiser added: says that it stays", async () => {
    signIn();
    joins = [{ ...QUESTION, guestPlaceQuestion: { firstName: "Baraka", addedByOrganiser: true } }];
    await mount(<SessionProvider><PlansList initial={{ plans: [] }} /></SessionProvider>);
    await type("abcdef");
    await click("Join");
    await see("it stays on the plan either way");
    expect(box.textContent).not.toContain("move to your account");
  });
  const type = async (value: string) => act(async () => {
    const i = box.querySelector<HTMLInputElement>("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, value);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
  for (const [button, said] of [["Yes, that's me", "mine"], ["No, I'm someone else", "not_mine"]] as const)
    it(`asks whose the place is before anything moves: ${said}`, async () => {
      signIn();
      joins = [QUESTION];
      await mount(<SessionProvider><PlansList initial={{ plans: [] }} /></SessionProvider>);
      await type("abcdef");
      await click("Join");
      await see("This browser is already on the plan as Amani. Is that you?");
      expect(box.textContent).not.toContain("Asked to join");
      expect(joinBodies()).toEqual([{ keycode: "ABCDEF" }]);
      await click(button);
      await waitFor(() => expect(joinBodies()[1]).toEqual({ keycode: "ABCDEF", guestPlace: said }));
    });

  const words = (mine: string | null) => ({ words: { open: true, left: 4, mine } });
  const typeWords = (text: string) => act(async () => {
    const el = box.querySelector("textarea, input#pg-words") as HTMLTextAreaElement;
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });

  it("signed in from another tab with typed words open: nothing is sent and nobody is added", async () => {
    await mount(<IDecideGuest code={CODE} initial={ask({}, words(null))} />);
    await click("Suggest something else");
    await click("In your own words");
    signIn();
    await typeWords("Made-up words");
    await click("Send my suggestion");
    expect(guestCalls()).toEqual([]);
    await see("You can't suggest from an account yet.");
  });

  it("not them: the other person's typed words are put away with their answers", async () => {
    signIn();
    page = ask(asAmani, words("Made-up words"));
    await mount(<IDecideGuest code={CODE} initial={ask(asAmani, words("Made-up words"))} />);
    expect(box.textContent).toContain("Made-up words");
    await click("That's not me");
    expect(box.textContent).not.toContain("Made-up words");
    expect(byText("Delete")).toBeUndefined();
  });

  it("a sign-in noticed with a form open keeps Delete within reach", async () => {
    page = ask({ you: { firstName: "Guest", state: "invited" } }, words("Made-up words"));
    await mount(<IDecideGuest code={CODE} initial={ask({ you: { firstName: "Guest", state: "invited" } }, words("Made-up words"))} />);
    await click("Edit");
    await typeWords("Other made-up words");
    signIn();
    await click("Save the change");
    await see("You can't suggest from an account yet.");
    expect(byText("Delete")).toBeTruthy();
  });
});
