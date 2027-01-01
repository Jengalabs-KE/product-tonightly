/**
 * Answers on Tilly's card that come late, are lost, or meet a newer withdrawal: a yes counts only while nothing newer
 * says no, and no question goes without a word. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { C_AI } from "../../ask/aiConsent";
import { AskScreen } from "../../ask/AskScreen";
import { contextFor, GENERAL_PROMPTS, TillyHeaderButton } from "../../ask/anywhere";
import { OFFLINE_WAITS, useAiGate } from "../../ask/useAiGate";
import { PermissionsPage } from "../../settings/Privacy";
import { CHOICE_TIMEOUT_MS, choose, useLost } from "../data/choices";
import { b17Harness } from "./harness";
import { hookedUp } from "@/src/shell/__tests__/listening";

/** A page's focus effects, kept so a test can bring the page back into view. */
const focus = vi.hoisted(() => ({ pages: new Set<() => unknown>() }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router } = await import("@/src/shell/__tests__/setup");
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void | (() => void)) => React.useEffect(() => {
      focus.pages.add(fn);
      const off = fn();
      return () => {
        focus.pages.delete(fn);
        if (off) off();
      };
    }, [fn]),
    usePathname: () => "/",
    Redirect: () => null,
  };
});
/** The phone's connection; a page hears of a change at its next drawing. */
const net = vi.hoisted(() => ({ on: true }));
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: net.on, isInternetReachable: net.on }) }));
/** The questions that left the phone, by the words. */
const asked = vi.hoisted(() => ({ texts: [] as string[] }));
vi.mock("expo/fetch", () => ({
  fetch: async (url: string, init?: RequestInit) => {
    if (/\/ask$/.test(url)) asked.texts.push((JSON.parse(String(init?.body)) as { text: string }).text);
    return new Response("{}", { status: 404 });
  },
}));
vi.mock("../../ask/voice/recorder", () => ({
  useRecorder: () => ({ available: false, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const CONSENT = "POST /me/consents";
const READ = "GET /me/consents";
const press = (el: HTMLElement) => fireEvent.click(el);
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const back = async () => { await act(async () => { for (const p of [...focus.pages]) p(); }); await calm(); };
const record = (h: H, granted: boolean) => h.deps.api.call("recordConsent", { body: { type: C_AI.type, granted, wordingVersion: C_AI.version, surface: "ios.settings" } });
const card = () => screen.queryByText(C_AI.title);
const button = (which: "yes" | "no") => screen.getByTestId(`ask-${C_AI.type}-${which}`);
const ask = () => press(screen.getByText("send"));

/** A dead call is given up after a moment, not after the app's whole limit. */
const shortWait = () => {
  const real = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((f: () => void, ms?: number, ...a: unknown[]) => real(f, ms === CHOICE_TIMEOUT_MS ? 60 : ms, ...(a as []))) as typeof setTimeout);
};

/** A withdrawal as Settings sends it, held on its way until the test answers. */
function takeBack(h: H) {
  const send = h.hold(CONSENT);
  act(() => void choose({ about: "consent", field: C_AI.type, value: false, what: "Tilly", queue: C_AI.type, unsure: true, run: async () => (await record(h, false)).consent }));
  return send;
}

function Ask({ sent, dropped }: { sent: () => void; dropped?: () => void }) {
  const gate = useAiGate("ask");
  return <><button onClick={() => gate.run(sent, { onDrop: dropped })}>send</button>{gate.card}</>;
}

const Lines = () => <>{useLost().map((l) => <p key={l}>{l}</p>)}</>;

/** A Tilly page, open; `sent` counts the questions that went out. */
async function opened(o: { yes?: boolean } = {}) {
  const h = await b17Harness();
  if (o.yes) await record(h, true);
  const sent = vi.fn();
  const dropped = vi.fn();
  const page = render(h.wrap(<Ask sent={sent} dropped={dropped} />));
  await calm();
  return { h, sent, dropped, page };
}

/** The card is up and "Allow" was tapped: the server has the yes, its answer is still on the way. */
async function allowedLate() {
  const o = await opened();
  ask();
  await calm();
  const answer = o.h.api.hold(CONSENT);
  press(button("yes"));
  await calm();
  expect(o.h.api.consent(C_AI.type)).toBe(true);
  return { ...o, answer };
}

beforeEach(() => {
  asked.texts = [];
  net.on = true;
});
afterEach(() => {
  cleanup();
  focus.pages.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("an Allow that is answered after Tilly was turned off", () => {
  it("does not count when the withdrawal was saved", async () => {
    const { h, sent, answer } = await allowedLate();
    takeBack(h).answer();
    await calm();
    answer();
    await calm();
    expect(sent).not.toHaveBeenCalled();
    expect(card()).toBeTruthy();
    ask();
    await calm();
    expect(sent).not.toHaveBeenCalled();
  });

  it("does not count when the withdrawal was saved and its answer was lost", async () => {
    const { h, sent, answer } = await allowedLate();
    h.api.lose(CONSENT);
    takeBack(h).answer();
    await calm();
    answer();
    await calm();
    expect(sent).not.toHaveBeenCalled();
    expect(card()).toBeTruthy();
  });

  it("does not count while the withdrawal is on its way, and counts when that one is refused", async () => {
    const { h, sent, answer } = await allowedLate();
    const send = takeBack(h);
    answer();
    await calm();
    expect(sent).not.toHaveBeenCalled();
    expect(card()).toBeTruthy();
    send.refuse(400);
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  });

  it("on the real Ask and Permissions pages: no question goes out, and Permissions shows Tilly as off", async () => {
    const h = await b17Harness();
    render(h.wrap(<AskScreen />));
    await calm();
    press(screen.getByText("Comedy tomorrow"));
    await screen.findByText(C_AI.title);
    const answer = h.api.hold(CONSENT);
    press(button("yes"));
    await calm();
    render(h.wrap(<PermissionsPage />));
    press(await screen.findByTestId("perm-ai_assistant-off"));
    await screen.findByTestId("perm-ai_assistant-on");
    answer();
    await calm();
    expect(asked.texts).toEqual([]);
    // The card stands in for the examples while it asks: a new question is typed.
    fireEvent.change(screen.getByTestId("ask-input"), { target: { value: "Something outdoors this Saturday" } });
    press(screen.getByRole("button", { name: "Ask Tilly" }));
    await calm();
    expect(asked.texts).toEqual([]);
    expect(screen.getByTestId("perm-ai_assistant-on")).toBeTruthy();
    // Allowed again on the card: the question that waits goes out, once.
    press(button("yes"));
    await waitFor(() => expect(asked.texts).toEqual(["Something outdoors this Saturday"]));
  });
});

describe("a withdrawal that nobody confirmed", () => {
  it("never reached the server: the person is asked once, and not at the next question", async () => {
    const { h, sent } = await opened({ yes: true });
    takeBack(h).lose();
    await calm();
    ask();
    await calm();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
    press(button("yes"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    await back();
    ask();
    await calm();
    expect(sent).toHaveBeenCalledTimes(2);
    expect(card()).toBeNull();
  });

  it("is also asked about on a page opened later", async () => {
    const { h, page } = await opened({ yes: true });
    takeBack(h).lose();
    await calm();
    page.unmount();
    const sent = vi.fn();
    render(h.wrap(<Ask sent={sent} />));
    await calm();
    ask();
    await calm();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it("an Allow that the server got after the withdrawal does not count later either", async () => {
    const { h, sent } = await opened();
    ask();
    await calm();
    const allow = h.hold(CONSENT);
    press(button("yes"));
    takeBack(h).answer();
    await calm();
    allow.answer();
    await calm();
    expect(h.api.consent(C_AI.type)).toBe(true);
    await back();
    ask();
    await calm();
    expect(sent).not.toHaveBeenCalled();
    expect(card()).toBeTruthy();
  });

  it("turned on again in Permissions: nothing more is asked", async () => {
    const { h, sent } = await opened({ yes: true });
    h.api.lose(CONSENT);
    takeBack(h).answer();
    await calm();
    const settings = render(h.wrap(<PermissionsPage />));
    press(await screen.findByTestId("perm-ai_assistant-on"));
    press(await screen.findByTestId(`ask-${C_AI.type}-yes`));
    await waitFor(() => expect(h.api.consent(C_AI.type)).toBe(true));
    await calm();
    settings.unmount();
    await back();
    ask();
    await calm();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(card()).toBeNull();
  });

  it("refused by the server: the yes goes on counting, as before", async () => {
    const { h, sent } = await opened({ yes: true });
    takeBack(h).refuse(400);
    await calm();
    ask();
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

describe("a Not now on Tilly's card", () => {
  /** The server has a yes that the page could not read, so the card is up. */
  async function unread() {
    const o = await opened({ yes: true });
    const read = o.h.hold(READ);
    await act(async () => { for (const p of [...focus.pages]) p(); });
    read.lose();
    await calm();
    o.h.hold(READ).lose();
    ask();
    await calm();
    return o;
  }

  it("that was not saved holds when the page is opened again, and leaves a line", async () => {
    const { h, sent, dropped, page } = await unread();
    const send = h.hold(CONSENT);
    press(button("no"));
    // It counts at once, before the server has answered.
    expect(await screen.findByText(C_AI.ifNo)).toBeTruthy();
    expect(dropped).toHaveBeenCalledTimes(1);
    page.unmount();
    send.lose();
    await calm();
    render(h.wrap(<><Ask sent={sent} /><Lines /></>));
    await calm();
    expect(screen.getByText(/^We couldn't confirm that was saved: turning off Tilly, the AI helper\./)).toBeTruthy();
    ask();
    await calm();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it("that the server refused still holds on the open page", async () => {
    const { h, sent } = await unread();
    const send = h.hold(CONSENT);
    press(button("no"));
    await calm();
    send.refuse(400);
    await calm();
    ask();
    await calm();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });
});

describe("an Allow that gets no answer", () => {
  it("is given up after the limit: the card says so, and its buttons work again", async () => {
    const { h, sent } = await opened();
    ask();
    await calm();
    shortWait();
    h.hold(CONSENT);
    press(button("yes"));
    await calm(120);
    expect(screen.getByText(/^We couldn't /)).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
    press(button("yes"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  });

  it("and reaches the server after a withdrawal: it does not count at the next question", async () => {
    const { h, sent } = await opened();
    ask();
    await calm();
    shortWait();
    const allow = h.hold(CONSENT);
    press(button("yes"));
    await calm(120);
    takeBack(h).answer();
    await calm();
    allow.answer();
    await calm();
    expect(h.api.consent(C_AI.type)).toBe(true);
    await back();
    ask();
    await calm();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });
});

describe("the line about an Allow that was not saved", () => {
  it.each([
    ["the server refused it", (h: H) => h.hold(CONSENT).refuse(400, "Pick one."), "That wasn't saved. Pick one."],
    ["the server had an error", (h: H) => h.hold(CONSENT).refuse(500), "We couldn't confirm that was saved. That didn't work on our side. Try again in a moment."],
    ["only the answer was lost", (h: H) => h.api.lose(CONSENT), "We couldn't confirm that was saved. We can't reach Plansy right now. Check your connection and try again."],
  ])("is true when %s", async (_what, fail, line) => {
    const { h } = await opened();
    ask();
    await calm();
    fail(h);
    press(button("yes"));
    expect(await screen.findByText(line)).toBeTruthy();
  });

  it("goes when the page reads the yes and the question has gone out", async () => {
    const { h, sent } = await opened();
    ask();
    await calm();
    h.api.lose(CONSENT);
    press(button("yes"));
    await screen.findByText(/^We couldn't confirm/);
    await back();
    expect(sent).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/^We couldn't confirm/)).toBeNull();
  });
});

describe("somebody else signs in while an answer is on its way", () => {
  it("sees no line about it, and a card that takes their own answer", async () => {
    const { h, sent } = await opened();
    ask();
    await calm();
    const allow = h.hold(CONSENT);
    press(button("yes"));
    h.api.nextPerson();
    await act(async () => {
      await h.deps.session.startPhone(h.api.phone);
      await h.deps.session.verifyPhone(h.api.phone, "123456");
    });
    await calm();
    ask();
    await calm();
    expect(button("yes").getAttribute("aria-disabled")).not.toBe("true");
    expect(button("yes").hasAttribute("disabled")).toBe(false);
    allow.lose();
    await calm();
    expect(card()).toBeTruthy();
    expect(screen.queryByText(/^We couldn't confirm/)).toBeNull();
    expect(sent).not.toHaveBeenCalled();
  });
});

describe("a Tilly page without a connection", () => {
  it("says so in place of asking for a permission that is there, and sends the question once back online", async () => {
    const { h, sent, dropped, page } = await opened({ yes: true });
    net.on = false;
    const again = () => page.rerender(h.wrap(<Ask sent={sent} dropped={dropped} />));
    again();
    const read = h.hold(READ);
    await act(async () => { for (const p of [...focus.pages]) p(); });
    ask();
    read.lose();
    await calm();
    expect(screen.getByText(OFFLINE_WAITS)).toBeTruthy();
    expect(card()).toBeNull();
    expect(sent).not.toHaveBeenCalled();
    net.on = true;
    const online = h.hold(READ);
    await act(async () => again());
    expect(card()).toBeNull();
    online.answer();
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(OFFLINE_WAITS)).toBeNull();
    expect(dropped).not.toHaveBeenCalled();
  });
});

describe("a phone that says it has no internet while Plansy answers", () => {
  it("asks for the permission as usual, without the offline line", async () => {
    net.on = false;
    const { sent } = await opened();
    ask();
    await calm();
    expect(card()).toBeTruthy();
    expect(screen.queryByText(OFFLINE_WAITS)).toBeNull();
    press(button("yes"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  });
});

describe("a question that waits on the Tilly sheet", () => {
  it("goes back into the field when the connection goes just before the yes is read", async () => {
    const h = await b17Harness();
    await record(h, true);
    const sheet = () => h.wrap(<TillyHeaderButton context={contextFor("place", { name: "Lantern House", id: "a1111111-1111-4111-8111-111111111111" })} />);
    const page = render(sheet());
    const read = h.hold(READ);
    press(screen.getByRole("button", { name: "Ask Tilly" }));
    press(await screen.findByRole("button", { name: "What's on now near me" }));
    net.on = false;
    await act(async () => page.rerender(sheet()));
    read.answer();
    await calm();
    expect(asked.texts).toEqual([]);
    expect((screen.getByRole("textbox", { name: "Ask Tilly" }) as HTMLInputElement).value).toBe("What's on now near me");
  });
});

describe("two questions asked while the answer is read", () => {
  it("on the Ask page: the first goes out, and the second stays in the field", async () => {
    const h = await b17Harness();
    await record(h, true);
    render(h.wrap(<AskScreen />));
    await calm();
    const read = h.hold(READ);
    await act(async () => { for (const p of [...focus.pages]) p(); });
    press(screen.getByText("Comedy tomorrow"));
    press(screen.getByText("Something outdoors this Saturday"));
    const field = screen.getByTestId("ask-input") as HTMLInputElement;
    fireEvent.change(field, { target: { value: "Somewhere quiet" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(field.value).toBe("Somewhere quiet");
    read.answer();
    await waitFor(() => expect(asked.texts).toEqual(["Comedy tomorrow"]));
    // Now it is taken.
    await calm();
    await hookedUp();
    fireEvent.keyDown(field, { key: "Enter" });
    await waitFor(() => expect(asked.texts).toEqual(["Comedy tomorrow", "Somewhere quiet"]));
  });

  it("on the Tilly sheet: the first goes out", async () => {
    const h = await b17Harness();
    await record(h, true);
    render(h.wrap(<TillyHeaderButton context={contextFor("place", { name: "Lantern House", id: "a1111111-1111-4111-8111-111111111111" })} />));
    const read = h.hold(READ);
    press(screen.getByRole("button", { name: "Ask Tilly" }));
    const first = await screen.findByRole("button", { name: "What's on now near me" });
    const others = screen.getAllByRole("button").filter((b) => (GENERAL_PROMPTS as readonly string[]).includes(b.textContent ?? ""));
    press(first);
    for (const b of others) if (b !== first) press(b);
    read.answer();
    await waitFor(() => expect(asked.texts).toHaveLength(1));
    await calm();
    expect(others.length).toBeGreaterThan(1);
    expect(asked.texts).toHaveLength(1);
    expect(asked.texts[0]).toContain("What's on now near me");
  });
});

describe("a Tilly page closed while Allow is on its way", () => {
  it("sends nothing when the answer comes, and the yes is kept", async () => {
    const { h, sent, dropped, page, answer } = await allowedLate();
    page.unmount();
    answer();
    await calm();
    expect(sent).not.toHaveBeenCalled();
    expect(dropped).toHaveBeenCalledTimes(1);
    render(h.wrap(<Ask sent={sent} />));
    await calm();
    ask();
    expect(sent).toHaveBeenCalledTimes(1);
  });
});
