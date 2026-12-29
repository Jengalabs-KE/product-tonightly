/**
 * A Tilly page that stays open while Tilly is turned off and on elsewhere: it reads the answer again whatever became of
 * the withdrawal, a question waits for that answer, and none goes out on an old yes. Made-up people only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { C_AI } from "../../ask/aiConsent";
import { useAiGate, WAITING } from "../../ask/useAiGate";
import { PermissionsPage } from "../../settings/Privacy";
import { CHOICE_TIMEOUT_MS, choose } from "../data/choices";
import { b17Harness } from "./harness";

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

vi.setConfig({ testTimeout: 20_000 });
type H = Awaited<ReturnType<typeof b17Harness>>;
const CONSENT = "POST /me/consents";
const READ = "GET /me/consents";
const press = (el: HTMLElement) => fireEvent.click(el);
const calm = (ms = 40) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const back = () => act(async () => { for (const p of [...focus.pages]) p(); });
const record = (h: H, granted: boolean) => h.deps.api.call("recordConsent", { body: { type: C_AI.type, granted, wordingVersion: C_AI.version, surface: "ios.settings" } });
const card = () => screen.queryByText(C_AI.title);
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

function Ask({ sent }: { sent: () => void }) {
  const gate = useAiGate("ask");
  return <><button onClick={() => gate.run(sent)}>send</button>{gate.card}</>;
}

/** A Tilly page with a yes, open; `sent` counts the questions that went out. */
async function opened(o: { yes?: boolean } = {}) {
  const h = await b17Harness();
  if (o.yes !== false) await record(h, true);
  const sent = vi.fn();
  render(h.wrap(<Ask sent={sent} />));
  await calm();
  return { h, sent };
}

afterEach(() => {
  cleanup();
  focus.pages.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("a Tilly page that stays open while Tilly is turned off", () => {
  it("on the real Permissions page, and the answer is lost: the next question is asked about, not sent", async () => {
    const h = await b17Harness();
    await record(h, true);
    const sent = vi.fn();
    render(h.wrap(<><Ask sent={sent} /><PermissionsPage /></>));
    h.api.lose("POST /me/consents");
    press(await screen.findByTestId("perm-ai_assistant-off"));
    await screen.findByTestId("perm-ai_assistant-on");
    ask();
    expect(await screen.findByText(C_AI.title)).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it("saved: it reads again, and the next question is asked about", async () => {
    const { h, sent } = await opened();
    h.api.calls.length = 0;
    takeBack(h).answer();
    await calm();
    expect(h.api.calls.filter((c) => c.method === "GET" && c.path === "/me/consents")).toHaveLength(1);
    ask();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it("refused: a question asked meanwhile waits, then goes once", async () => {
    const { h, sent } = await opened();
    const send = takeBack(h);
    ask();
    expect(card()).toBeTruthy();
    const read = h.hold(READ);
    send.refuse(400);
    await calm();
    expect(sent).not.toHaveBeenCalled();
    read.answer();
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(card()).toBeNull();
    ask();
    expect(sent).toHaveBeenCalledTimes(2);
  });

  it("answered late: a question waits for each read, and is asked about once the server has the no", async () => {
    const { h, sent } = await opened();
    shortWait();
    const send = takeBack(h);
    const read = h.hold(READ);
    await calm(100);
    // Given up: what the server has is being read, and the old yes does not count meanwhile.
    ask();
    await calm();
    expect(sent).not.toHaveBeenCalled();
    send.answer();
    await waitFor(() => expect(card()).toBeTruthy());
    // The read that set out before brings the old yes: it is dropped.
    read.answer({ consents: [{ type: C_AI.type, granted: true, wordingVersion: C_AI.version, surface: "ios.ask", at: new Date().toISOString() }] });
    await calm();
    expect(sent).not.toHaveBeenCalled();
    expect(card()).toBeTruthy();
  });

  it("no answer, and the read after it fails too: the person is asked", async () => {
    const { h, sent } = await opened();
    const send = takeBack(h);
    ask();
    const read = h.hold(READ);
    send.lose();
    read.lose();
    await calm();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });

  it("a page opened while the withdrawal is on its way, which is then refused, does not stay off", async () => {
    const h = await b17Harness();
    await record(h, true);
    const send = takeBack(h);
    const sent = vi.fn();
    render(h.wrap(<Ask sent={sent} />));
    await calm();
    send.refuse(400);
    await calm();
    ask();
    expect(sent).toHaveBeenCalledTimes(1);
  });
});

describe("Tilly's card", () => {
  const button = (which: "yes" | "no") => screen.getByTestId(`ask-${C_AI.type}-${which}`);
  const isBusy = (which: "yes" | "no") => button(which).getAttribute("aria-disabled") === "true" || button(which).hasAttribute("disabled");

  it("takes no answer while a withdrawal is on its way, so a yes cannot overtake it", async () => {
    const { h, sent } = await opened();
    const send = takeBack(h);
    ask();
    expect([isBusy("yes"), isBusy("no")]).toEqual([true, true]);
    h.api.calls.length = 0;
    press(button("yes"));
    await calm();
    expect(h.api.callsTo("/me/consents").filter((c) => c.method === "POST")).toHaveLength(0);
    await act(async () => send.answer());
    await waitFor(() => expect(isBusy("yes")).toBe(false));
    press(button("yes"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(h.api.consent(C_AI.type)).toBe(true);
  });

  it("says when the answer could not be saved, and the question still waits", async () => {
    const { h, sent } = await opened({ yes: false });
    ask();
    await calm();
    const send = h.hold(CONSENT);
    press(button("yes"));
    // The lost answer comes in inside act, so the button that is drawn as free again also takes the next tap.
    await act(async () => send.lose());
    expect(await screen.findByText("We couldn't confirm that was saved. We can't reach Plansy right now. Check your connection and try again.")).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
    press(button("yes"));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/^We couldn't confirm/)).toBeNull();
  });
});

describe("a Tilly page that comes back into view", () => {
  it("sends without asking when Tilly was turned on again in Settings", async () => {
    const { h, sent } = await opened();
    takeBack(h).answer();
    await calm();
    await record(h, true);
    await back();
    await calm();
    ask();
    expect(card()).toBeNull();
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("does not use its old yes when Tilly was turned off elsewhere, also while that is being read", async () => {
    const { h, sent } = await opened();
    await record(h, false);
    const read = h.hold(READ);
    await back();
    ask();
    expect(sent).not.toHaveBeenCalled();
    read.answer();
    await waitFor(() => expect(card()).toBeTruthy());
    expect(sent).not.toHaveBeenCalled();
  });

  it("says that a question waits when the answer is slow, and asks when it never comes", async () => {
    const { h, sent } = await opened();
    h.hold(READ);
    await back();
    ask();
    expect(await screen.findByText(WAITING)).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
    cleanup();

    const next = await opened();
    shortWait();
    next.h.hold(READ);
    await back();
    ask();
    await calm(100);
    expect(card()).toBeTruthy();
    expect(next.sent).not.toHaveBeenCalled();
  });

  it("a Not now that the server never got is not undone by the yes it still has", async () => {
    const { h, sent } = await opened();
    // The answer could not be read, so the page asks; the person says no, and that is not saved.
    const read = h.hold(READ);
    await back();
    read.lose();
    await calm();
    h.hold(READ).lose();
    ask();
    await calm();
    h.hold(CONSENT).lose();
    press(screen.getByTestId(`ask-${C_AI.type}-no`));
    await screen.findByText(C_AI.ifNo);
    await back();
    await calm();
    ask();
    expect(card()).toBeTruthy();
    expect(sent).not.toHaveBeenCalled();
  });
});
