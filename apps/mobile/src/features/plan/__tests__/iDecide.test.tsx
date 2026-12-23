/** "I decide" on the phone (plan/25): ask, answer, take, "It's on", typed words, and a link opened in the app. */
import type { GuestIDecide, IDecideView, IDecideWords } from "@tonightly/contracts";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Share } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { router, searchParams } from "@/src/shell/__tests__/setup";
import { heldPlace, keepPlace } from "../data/guestLink";
import { addDays, dayOf, isoAt } from "../logic/time";
import { AskGroupScreen } from "../screens/AskGroup";
import { LinkPlanScreen } from "../screens/LinkPlan";
import { PlanScreen } from "../screens/PlanHome";
import { PlanVoteScreen } from "../screens/Vote";
import { ME, OTIENO, PLACES } from "./fakePlanApi";
import { planHarness, type Answers } from "./harness";

vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.setConfig({ testTimeout: 20_000 });

const id = (t: string) => screen.getByTestId(t);
const find = (t: string) => screen.findByTestId(t);
const SUGGESTION = "5a5a5a5a-1111-4222-8333-444444444444";
const WORDS = "6b6b6b6b-1111-4222-8333-444444444444";
const CODE = "Abc12345xy";
const DAY = addDays(dayOf(new Date()), 7);
const facts = { phase: "asking" as const, rev: 4, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" as const }, start: new Date(isoAt(DAY, 19 * 60)).toISOString(), end: new Date(isoAt(DAY, 22 * 60)).toISOString(), timeZone: "Africa/Nairobi", timeFixed: false, wallpaper: "dusk-rooftop" as const, inCount: 2, inBeforeChange: 0, changed: null };
const share = vi.spyOn(Share, "share");
const shared = () => share.mock.calls.map((c) => (c[0] as { message: string }).message);

beforeEach(() => {
  vi.clearAllMocks();
  share.mockResolvedValue({ action: "sharedAction", activityType: undefined });
  for (const k of Object.keys(searchParams)) delete searchParams[k];
});
afterEach(() => cleanup());

// The organiser ----------------------------------------------------------------------------------

/** A plan of the fake with the "I decide" block on it, and the routes that change it. */
async function organiser(o: { view?: Partial<IDecideView>; words?: IDecideWords[]; refuse?: string; as?: "member" } = {}) {
  let view: IDecideView = {
    ...facts, showName: false,
    people: [{ name: "Amani", state: "in", you: true, beforeChange: false }, { name: "Baraka", state: "in", you: false, beforeChange: false }, { name: "Neema", state: "invited", you: false, beforeChange: false }],
    suggestions: [{ id: SUGGESTION, by: "Baraka", start: new Date(isoAt(DAY, 20 * 60)).toISOString(), placeName: null }], ...o.view,
  };
  let words = o.words ?? [];
  let status: string | null = null;
  const sent: Array<{ path: string; method: string; body: unknown }> = [];
  let plan: Record<string, unknown> | null = null;
  const out = () => ({ ...plan!, ...(status ? { status } : {}), ...(o.as ? { myRole: "member" } : {}), loop: { ...(plan!.loop as object), iDecide: view } });
  const also: Answers = (method, path, body) => {
    const planId = plan?.id as string | undefined;
    if (!planId || !path.startsWith(`/plans/${planId}`)) return null;
    const sub = path.slice(`/plans/${planId}`.length);
    if (method !== "GET") sent.push({ path: sub, method, body });
    if (method === "GET" && sub === "") return [200, { plan: out() }];
    if (sub === "/i-decide/words") return [200, { words }];
    if (sub.startsWith("/i-decide/words/")) {
      if (method === "PUT") words = words.map((w) => ({ ...w, hidden: (body as { hidden: boolean }).hidden }));
      else words = [];
      return [200, { words }];
    }
    if (o.refuse && method === "POST") return [409, { error: { code: "conflict", message: o.refuse } }];
    if (sub === "/i-decide/on") { view = { ...view, phase: "on", rev: 5 }; status = "locked"; return [200, { plan: out() }]; }
    if (sub.endsWith("/take")) { view = { ...view, start: view.suggestions![0]!.start!, changed: "time", rev: 5, inCount: 1, inBeforeChange: 1, suggestions: [] }; return [200, { plan: out() }]; }
    if (sub === "/i-decide/time") { view = { ...view, start: new Date(isoAt(DAY, 21 * 60)).toISOString(), changed: "time", rev: 5 }; return [200, { plan: out() }]; }
    if (sub === "/cancel") { view = { ...view, phase: "off", rev: 6 }; status = "cancelled"; return [200, { plan: out(), toSend: [] }]; }
    return null;
  };
  const h = await planHarness({ also });
  const r = await h.client.call("createPlan", { body: { occasion: "dinner", mode: "simple", planDate: DAY, proposedWindow: { start: isoAt(DAY, 19 * 60), end: isoAt(DAY, 22 * 60) }, memberIds: [] } });
  if (o.as) h.api.as(OTIENO).join(r.plan.id);
  plan = (await h.client.call("getPlan", { params: { planId: r.plan.id } })).plan as unknown as Record<string, unknown>;
  searchParams.planId = r.plan.id;
  return { h, sent, planId: r.plan.id };
}

describe("ask the group", () => {
  it("asks about one place at a day and a time, then opens the plan with the message to send", async () => {
    let body: unknown;
    let id0 = "";
    const h = await planHarness({ also: (m, p, b) => {
      if (m !== "POST" || p !== "/plans/i-decide") return null;
      body = b;
      return [201, { plan: made }];
    } });
    const made = (await h.client.call("createPlan", { body: { occasion: "dinner", mode: "simple", planDate: DAY, proposedWindow: { start: isoAt(DAY, 19 * 60), end: isoAt(DAY, 22 * 60) }, memberIds: [] } })).plan;
    id0 = made.id;
    searchParams.placeId = PLACES[0]!.id;
    render(h.wrap(<AskGroupScreen now={new Date("2027-02-05T06:00:00Z")} />));
    await screen.findByText(PLACES[0]!.name);
    expect(id("when-picked").textContent).toMatch(/7pm$/);
    fireEvent.click(screen.getByRole("button", { name: "Another day" }));
    fireEvent.click(id("day-2027-02-12"));
    fireEvent.click(screen.getByRole("button", { name: "8:30pm" }));
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(id("make-link"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/plan/${id0}?send=ask`));
    expect(body).toEqual({ placeId: PLACES[0]!.id, when: { day: "2027-02-12", time: "20:30" }, showName: true });
  });

  it("does not ask for a time that has passed", async () => {
    const h = await planHarness();
    searchParams.placeId = PLACES[0]!.id;
    render(h.wrap(<AskGroupScreen now={new Date("2027-02-05T12:00:00Z")} />)); // 3pm in Nairobi
    await screen.findByText(PLACES[0]!.name);
    fireEvent.click(screen.getByRole("tab", { name: "Morning" }));
    fireEvent.click(screen.getByRole("button", { name: "9am" }));
    expect(screen.getByText("That time has passed. Pick a later one.")).toBeTruthy();
    expect(id("make-link").getAttribute("aria-disabled")).toBe("true");
  });

  it("asks someone signed out to sign in, and stays shut when the switch is off", async () => {
    const h = await planHarness({ signedOut: true });
    render(h.wrap(<AskGroupScreen />));
    expect(screen.getByText("Sign in to ask your group")).toBeTruthy();
    cleanup();
    vi.stubEnv("NODE_ENV", "production");
    render((await planHarness()).wrap(<AskGroupScreen />));
    expect(screen.getByText("Not open yet")).toBeTruthy();
    vi.unstubAllEnvs();
  });
});

describe("the organiser's page", () => {
  it("opens the share sheet once with the ask when the plan was just made", async () => {
    const { h } = await organiser();
    searchParams.send = "ask";
    render(h.wrap(<PlanScreen />));
    await find("send-card");
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(shared()[0]).toMatch(/^Who wants to go to Mlima Rooftop, .* at 7pm\? Say yes, no, or suggest something: \S+\/p\/\S+$/);
    expect(id("send-text").textContent).toBe(shared()[0]);
  });

  it("takes a suggestion with one tap, then says it's on; the share sheet opens by itself each time", async () => {
    const { h, sent } = await organiser();
    render(h.wrap(<PlanScreen />));
    await find("i-decide-home");
    expect(id("in-count").textContent).toBe("2 are in");
    expect(id("answers").textContent).toContain("NeemaNo answer yet");
    expect(share).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Use this: .*8pm$/ }));
    await waitFor(() => expect(shared()).toHaveLength(1));
    expect(sent.at(-1)).toMatchObject({ path: `/i-decide/suggestions/${SUGGESTION}/take`, body: { rev: 4 } });
    expect(shared()[0]).toMatch(/^New time: Mlima Rooftop, .*, 8pm\. .*\/u\/5$/);
    await screen.findByText(/1 person said yes before the time changed, and hasn't answered since/);
    await waitFor(() => expect(id("its-on").getAttribute("aria-disabled")).not.toBe("true"));
    fireEvent.click(id("its-on"));
    await waitFor(() => expect(shared()).toHaveLength(2));
    expect(sent.at(-1)).toMatchObject({ path: "/i-decide/on", body: { rev: 5 } });
    expect(shared()[1]).toMatch(/^It's on: Mlima Rooftop/);
  });

  it("says so when the phone could not open the sheet, and not when the person closed it", async () => {
    const { h } = await organiser();
    render(h.wrap(<PlanScreen />));
    await find("i-decide-home");
    share.mockRejectedValueOnce(Object.assign(new Error("closed"), { name: "AbortError" }));
    fireEvent.click(id("send-again"));
    await find("send-card");
    await act(async () => undefined);
    expect(screen.queryByText(/didn't open its share sheet/)).toBeNull();
    share.mockRejectedValueOnce(new Error("no share here"));
    fireEvent.click(id("send-share"));
    await screen.findByText(/didn't open its share sheet/);
  });

  it("sends nothing when the change was refused, and says why", async () => {
    const { h } = await organiser({ refuse: "The plan changed. Have a look first." });
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("its-on"));
    await screen.findByText("The plan changed. Have a look first.");
    expect(share).not.toHaveBeenCalled();
  });

  it("asks before calling it off, then writes the news", async () => {
    const { h } = await organiser();
    render(h.wrap(<PlanScreen />));
    fireEvent.click(await find("call-off"));
    fireEvent.click(await find("confirm-yes"));
    await waitFor(() => expect(shared()).toHaveLength(1));
    expect(shared()[0]).toMatch(/^It's off: Mlima Rooftop/);
    expect(screen.queryByTestId("its-on")).toBeNull();
  });

  it("shows a member no names, no suggestions, no typed words and no way to decide", async () => {
    const { h } = await organiser({ as: "member", view: { people: null, suggestions: null }, words: [{ id: WORDS, by: "Baraka", text: "Somewhere quiet", hidden: false }] });
    render(h.wrap(<PlanScreen />));
    await find("i-decide-home");
    for (const t of ["its-on", "suggestions", "own-words", "call-off", "send-again"]) expect(screen.queryByTestId(t), t).toBeNull();
    expect(id("answers").textContent).not.toContain("Baraka");
    expect(id("leave")).toBeTruthy();
  });

  it("sends the plan's other screens back to its one page", async () => {
    const { h, planId } = await organiser();
    const { container } = render(h.wrap(<PlanVoteScreen />));
    await waitFor(() => expect(container.textContent).toContain(`redirect:/plan/${planId}`));
  });
});

describe("in their own words, for the organiser", () => {
  const words = [{ id: WORDS, by: "Baraka", text: "Try <b>quiet</b> https://elsewhere.example at 6:15", hidden: false }];
  it("draws plain text, and only opens the ordinary change with nothing filled in", async () => {
    const { h, sent } = await organiser({ words });
    const { container } = render(h.wrap(<PlanScreen />));
    const card = await find("own-words");
    expect(card.textContent).toContain(words[0]!.text);
    expect(container.querySelector("a[href*=elsewhere], b")).toBeNull();
    fireEvent.click([...card.querySelectorAll("button, [role=button]")].find((b) => b.textContent === "Change the time")!);
    await find("save-time");
    expect(screen.getAllByTestId("when-picked").at(-1)!.textContent).toMatch(/7pm$/);
    expect(sent).toEqual([]);
    expect(share).not.toHaveBeenCalled();
  });
  it("hides, reports with a reason, and removes after asking", async () => {
    const { h, sent } = await organiser({ words });
    render(h.wrap(<PlanScreen />));
    await find("own-words");
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    await screen.findByText("You hid a suggestion from Baraka.");
    expect(id("own-words").textContent).not.toContain("elsewhere");
    await waitFor(() => expect(screen.getByRole("button", { name: "Report" }).getAttribute("aria-disabled")).not.toBe("true"));
    fireEvent.click(screen.getByRole("button", { name: "Report" }));
    expect((await find("words-yes")).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Spam" }));
    fireEvent.click(id("words-yes"));
    await screen.findByText("Reported. It is off this plan, and our safety desk has a copy.");
    expect(sent.at(-1)).toMatchObject({ path: `/i-decide/words/${WORDS}/report`, body: { reason: "spam" } });
  });
});

// The link ---------------------------------------------------------------------------------------

const ask: GuestIDecide = { ...facts, askAgain: false, full: false, mySuggestion: null, words: { open: true, left: 5, mine: null } };
const cardOf = (d: Partial<GuestIDecide> | null, o: Record<string, unknown> = {}) => ({
  planId: "7c7c7c7c-1111-4222-8333-444444444444", status: "voting", mode: "simple", shape: "pick_place", title: null, area: null, date: DAY, window: null, cutoff: null, organiser: "Amani",
  inCount: 2, options: [], winner: null, you: null, names: null, plusGuests: 0, ...(d ? { iDecide: { ...ask, ...d } } : {}), ...o,
});
type Card = ReturnType<typeof cardOf>;

async function link(o: { card?: Card; read?: [number, unknown]; signedOut?: boolean; held?: { by: "me" | "out" } } = {}) {
  searchParams.code = CODE;
  let card = o.card ?? cardOf({});
  const sent: Array<{ method: string; path: string; body: unknown; token?: string; auth?: string }> = [];
  const mine = (state: string) => { card = { ...card, you: { firstName: card.you ? (card.you as { firstName: string }).firstName : "Guest", state } as never }; };
  const also: Answers = (method, path, body, headers) => {
    if (path === `/plans/${card.planId}`) return [404, { error: { code: "not_found", message: "No such plan." } }];
    if (path === "/plans/join" || path.endsWith("/me/state") || path.startsWith("/guest/")) {
      if (method !== "GET") sent.push({ method, path: path.replace(`/guest/plans/${CODE}`, ""), body, token: headers["x-guest-token"], auth: headers.authorization });
    }
    if (path === "/plans/join") return [200, { planId: card.planId, joinApproved: true, state: "in" }];
    if (!path.startsWith(`/guest/plans/${CODE}`)) return null;
    const sub = path.slice(`/guest/plans/${CODE}`.length);
    if (sub === "") return o.read ?? [200, card];
    if (sub === "/join") { card = { ...card, you: { firstName: (body!.firstName as string) ?? "Guest", state: body!.state } as never }; return [200, { token: "t".repeat(43), card }]; }
    if (sub === "/answer") { mine(body!.state as string); return [200, card]; }
    if (sub === "/words" && method === "DELETE") { card = { ...card, iDecide: { ...card.iDecide!, words: { open: true, left: 4, mine: null } } }; return [200, card]; }
    if (sub === "/words") { card = { ...card, iDecide: { ...card.iDecide!, words: { open: true, left: 4, mine: body!.text as string } } }; return [200, card]; }
    return null;
  };
  const h = await planHarness({ also, signedOut: o.signedOut });
  if (o.held) await keepPlace(h.kv, o.held.by === "me" ? ME : null, CODE, "h".repeat(43));
  render(h.wrap(<LinkPlanScreen />));
  return { h, sent };
}

describe("a plan's link in the app", () => {
  it("takes a Yes with no account, and this phone remembers whose it is", async () => {
    const { h, sent } = await link({ signedOut: true });
    fireEvent.change(await find("guest-name"), { target: { value: "Zawadi" } });
    fireEvent.click(id("say-yes"));
    await screen.findByText("You said yes");
    expect(sent).toEqual([{ method: "POST", path: "/join", body: { state: "in", rev: 4, firstName: "Zawadi" }, token: undefined, auth: undefined }]);
    expect(await heldPlace(h.kv, null, CODE)).toMatchObject({ mine: true });
    fireEvent.click(id("say-no"));
    await screen.findByText("You said no");
    expect(sent[1]).toMatchObject({ path: "/answer", body: { state: "out", rev: 4 }, token: "t".repeat(43) });
  });

  it("types a suggestion with the privacy line, changes it and deletes it", async () => {
    const { sent } = await link({ signedOut: true });
    fireEvent.click(await find("suggest-open"));
    fireEvent.click(screen.getByRole("button", { name: "In your own words" }));
    expect(id("words-note").textContent).toMatch(/Amani sees this.*Other people on the plan don't.*30 days.*3 years.*do not add phone numbers/);
    fireEvent.change(id("words-input"), { target: { value: "x".repeat(141) } });
    expect(id("words-send").getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(id("words-input"), { target: { value: "Somewhere  quiet" } });
    fireEvent.click(id("words-send"));
    await waitFor(() => expect(id("my-words").textContent).toBe("Somewhere quiet"));
    expect(sent.map((s) => [s.path, s.body])).toEqual([["/join", { state: "invited", rev: 4 }], ["/words", { text: "Somewhere quiet" }]]);
    expect(screen.getByText("Are you in?")).toBeTruthy();
    fireEvent.click(id("words-edit"));
    expect((id("words-input") as HTMLInputElement).value).toBe("Somewhere quiet");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    fireEvent.click(id("words-delete"));
    await screen.findByText("Your suggestion is deleted.");
    expect(screen.queryByTestId("my-words")).toBeNull();
  });

  it("joins as yourself when signed in, and opens the plan", async () => {
    const { sent } = await link();
    fireEvent.click(await find("say-yes"));
    await waitFor(() => expect(sent[0]).toMatchObject({ path: "/plans/join", body: { linkCode: CODE } }));
    expect(sent.some((s) => s.path === "/join")).toBe(false);
  });

  it("asks whose place it is when it was made on this phone signed out", async () => {
    const { h } = await link({ held: { by: "out" }, card: cardOf({}, { you: { firstName: "Zawadi", state: "in" } }) });
    await find("whose-place");
    expect(screen.queryByTestId("say-yes")).toBeNull();
    fireEvent.click(id("not-me"));
    await find("say-yes");
    expect(await heldPlace(h.kv, ME, CODE)).toBeNull();
  });

  it("asks again after a change, and never shows the old yes as an answer to it", async () => {
    await link({ signedOut: true, held: { by: "out" }, card: cardOf({ askAgain: true, changed: "time", inBeforeChange: 1 }, { you: { firstName: "Zawadi", state: "in" } }) });
    await screen.findByText("The time changed after you answered. Can you make it?");
    expect(screen.queryByText("You said yes")).toBeNull();
  });

  it("shows a cancelled, a finished, a full and an old link as plain pages", async () => {
    await link({ signedOut: true, card: cardOf({ phase: "off" }, { status: "cancelled" }) });
    expect((await find("is-off")).textContent).toBe("Amani called it off. There's nothing left to answer.");
    expect(screen.queryByTestId("say-yes")).toBeNull();
    cleanup();
    await link({ signedOut: true, card: cardOf({ phase: "over" }) });
    expect((await find("is-over")).textContent).toContain("This one is over");
    cleanup();
    await link({ signedOut: true, card: cardOf({ full: true }) });
    expect((await find("is-full")).textContent).toContain("This plan is full");
    expect(id("say-yes").getAttribute("aria-disabled")).toBe("true");
    expect(id("say-no").getAttribute("aria-disabled")).not.toBe("true");
    cleanup();
    await link({ signedOut: true, read: [404, { error: { code: "link_gone", message: "This link is not working any more." } }] });
    expect((await find("link-gone")).textContent).toContain("This link has expired");
  });

  it("starts again as a new guest when the place has ended", async () => {
    const { h } = await link({ signedOut: true, held: { by: "out" }, read: [401, { error: { code: "guest_token_invalid", message: "No." } }] });
    fireEvent.click(await screen.findByText("Start again as a new guest"));
    await waitFor(async () => expect(await heldPlace(h.kv, null, CODE)).toBeNull());
  });

  it("asks to join an ordinary plan, and never shows it as an ask", async () => {
    const { sent } = await link({ card: cardOf(null, { title: "Friday dinner" }) });
    fireEvent.click(await find("link-join"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/plan/7c7c7c7c-1111-4222-8333-444444444444"));
    expect(sent[0]!.body).toEqual({ linkCode: CODE });
  });
});
