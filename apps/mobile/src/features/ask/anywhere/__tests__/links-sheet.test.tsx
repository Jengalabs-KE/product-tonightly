import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import type { ReactNode } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { router } from "@/src/shell/__tests__/setup";
import type { AskRequest } from "../../model/contract";
import type { TillyPort } from "../../model/port";
import type { PickResult } from "../../poster/pick.types";
import { contextFor } from "../context";

// The same fixtures the rest of the sheet's tests run on: the fixture Tilly, the fixture poster port, the fixture link reader.
process.env.EXPO_PUBLIC_TILLY_FAST = "1";
process.env.EXPO_PUBLIC_TILLY = "fixture";

const hold = vi.hoisted(() => ({ port: null as null | TillyPort, ask: null as null | ReturnType<typeof vi.fn>, pick: null as null | ((...args: unknown[]) => Promise<unknown>) }));

vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r,
    useRouter: () => r,
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]),
    usePathname: () => "/",
    Redirect: () => null,
    Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.mock("../../voice/recorder", () => ({
  useRecorder: () => ({ available: true, requestPermission: async () => false, start: async () => undefined, stop: async () => null, cancel: async () => undefined, discard: () => undefined }),
}));
vi.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: true, isInternetReachable: true }) }));
vi.mock("expo-crypto", () => ({ randomUUID: () => "11111111-2222-4333-8444-555555555555", CryptoDigestAlgorithm: { SHA256: "SHA-256" }, digestStringAsync: async (_a: string, t: string) => `sha(${t})` }));
vi.mock("../../model/useTilly", async (orig) => ({ ...(await orig<typeof import("../../model/useTilly")>()), useTilly: () => hold.port! }));
vi.mock("../../poster/pick", () => ({ canPick: true, pickPoster: (...a: unknown[]) => hold.pick!(...a) }));

const { TillyHeaderButton } = await import("../TillyAnywhere");

const RUN = "9d4e79da-7d92-406c-b496-ccbc7378f099";
const QUOTA = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
const PHONE = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

async function setup(o: { signedIn: boolean }) {
  const api = fakeApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  if (o.signedIn) {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
  }
  const analytics = createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true });
  const deps: ShellDeps = { api: sessionClient(session, cd), session, analytics, prefs: makePrefs(kv), kv, deviceId: cd.deviceId };
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={PHONE}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  return { api, wrap };
}

/** A fake Tilly that answers every Ask with one clarifying question. */
function answerWithQuestion() {
  const ask = vi.fn<TillyPort["ask"]>(async (_req, onEvent) => {
    onEvent({ type: "run", runId: RUN, quota: QUOTA });
    onEvent({ type: "answer", quota: QUOTA, answer: { kind: "clarify", runId: RUN, levelReached: 0, cached: false, question: "What are you in the mood for?", buttons: ["Dinner", "Drinks"] } });
  });
  hold.port = { mode: "fixture", ask, feedback: async () => undefined, quota: async () => ({ asksLeft: 20, asksPerDay: 20, liveLeft: 5, livePerDay: 5 }) };
  hold.ask = ask;
  return ask;
}

const sentTexts = () => (hold.ask!.mock.calls as unknown as Array<[AskRequest]>).map((c) => c[0].text);
const field = () => screen.getByRole("textbox", { name: "Ask Tilly" });
const paste = (value: string) => fireEvent.change(field(), { target: { value } });
const open = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Ask Tilly" }));
  await screen.findByRole("textbox", { name: "Ask Tilly" });
};
const answers = () => screen.findByTestId("tilly-answers");
const tick = () => new Promise((r) => setTimeout(r, 30));
const camera = () => screen.getByRole("button", { name: "Send a photo or screenshot" });
const picked = (name: string): PickResult => ({ kind: "picked", image: { uri: "blob:poster", mimeType: "image/png", bytes: 900, name } });

let net: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.clearAllMocks();
  answerWithQuestion();
  hold.pick = vi.fn(async () => ({ kind: "cancelled" }) as PickResult);
  net = vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("a pasted link in the sheet", () => {
  it("a web link gets its card inside the sheet, read with its source; nothing is asked and nothing is fetched", async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    const before = s.api.calls.length;
    paste("https://www.lantern-house.example/menu");
    const answer = await screen.findByTestId("link-answer");
    expect((await answers()).contains(answer)).toBe(true);
    expect(answer.textContent).toContain("Lantern House, Westlands");
    expect(answer.textContent).toContain("Source: lantern-house.example");
    expect(answer.textContent).toMatch(/Checked (today at \d\d:\d\d|\d+ \w+ at \d\d:\d\d)/);
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    expect(s.api.calls).toHaveLength(before);
  });

  it("a page the fixture reader does not know, and a private address, both get the one plain line", async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    paste("https://members.example/login");
    expect((await screen.findByTestId("link-refused")).textContent).toBe("I can't open that page.");
    paste("http://192.168.1.4/admin");
    await waitFor(() => expect(screen.getAllByTestId("link-refused")).toHaveLength(2));
    for (const card of screen.getAllByTestId("link-refused")) expect(card.textContent).toBe("I can't open that page.");
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
  });

  it("a social link is shown, not fetched, and 'Send a screenshot' opens the picker inside the sheet", async () => {
    const s = await setup({ signedIn: true });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    paste("https://www.instagram.com/lantern.house/");
    const says = await screen.findByTestId("link-social-says");
    expect(says.textContent).toContain("I can't open Instagram links. Send a screenshot instead.");
    expect(screen.getByTestId("link-card").textContent).toBe("@lantern.house");
    fireEvent.click(within(says).getByRole("button", { name: "Send a screenshot" }));
    await waitFor(() => expect(hold.pick).toHaveBeenCalledTimes(1));
    expect(router.push).not.toHaveBeenCalled();
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
  });

  it("Send with only the link asks nothing; with words around it, only the words are asked", async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    paste("https://www.lantern-house.example/menu");
    await screen.findByTestId("link-answer");
    // The link was all that was typed: it moved into its card, and there is nothing left to send.
    expect(field()).toHaveProperty("value", "");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    await tick();
    expect(hold.ask).not.toHaveBeenCalled();

    paste("is it open on Friday? https://www.instagram.com/lantern.house/");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect(sentTexts()).toEqual(["is it open on Friday?"]);
    expect(JSON.stringify((hold.ask!.mock.calls as unknown[][])[0])).not.toMatch(/instagram/i);
  });

  it("a card sits where it was made: a link before an Ask is above its answer, a link after it is below", async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    paste("https://www.lantern-house.example/menu");
    await screen.findByTestId("link-answer");
    paste("Rooftops in Westlands");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByTestId("turn-done");
    paste("https://www.instagram.com/lantern.house/");
    await screen.findByTestId("link-social");
    const order = [...(await answers()).querySelectorAll("[data-testid='link-web'], [data-testid='turn-done'], [data-testid='link-social']")].map((el) => el.getAttribute("data-testid"));
    expect(order).toEqual(["link-web", "turn-done", "link-social"]);
  });
});

describe("the box, seen from the app (open rows pui05)", () => {
  const linkCards = () => screen.queryAllByTestId("link-answer");
  const start = async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    return s;
  };

  it("two addresses in one paste get a card each; only the words and the second web address are asked, as before", async () => {
    await start();
    paste("Which is better, https://www.lantern-house.example/menu or https://tickets.example/jazz?");
    await waitFor(() => expect(linkCards()).toHaveLength(2));
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect(sentTexts()).toEqual(["Which is better, or https://tickets.example/jazz?"]);
    expect(linkCards()).toHaveLength(2);
  });

  it("an address in square brackets moves into its card with its brackets, and nothing is left to send", async () => {
    await start();
    paste("[https://www.lantern-house.example/menu]");
    await screen.findByTestId("link-answer");
    expect(screen.getByTestId("link-answer").textContent).toContain("Source: lantern-house.example");
    expect(field()).toHaveProperty("value", "");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("the same address pasted again, after the app emptied the field, leaves the field again and keeps one card", async () => {
    await start();
    paste("https://www.lantern-house.example/menu");
    await waitFor(() => expect(linkCards()).toHaveLength(1));
    expect(field()).toHaveProperty("value", "");
    paste("https://www.lantern-house.example/menu");
    await tick();
    expect(field()).toHaveProperty("value", "");
    expect(linkCards()).toHaveLength(1);
    expect(hold.ask).not.toHaveBeenCalled();
  });
});

describe("a link that comes again, many links, links and no words", () => {
  const cards = () => screen.queryAllByTestId(/^link-(web|refused)$/);
  const A = "https://www.lantern-house.example/menu";
  const start = async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    return s;
  };

  it("its card moves to the end, the same card, and it is spoken", async () => {
    await start();
    paste(A);
    const answer = await screen.findByTestId("link-answer");
    paste("Rooftops in Westlands");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByTestId("turn-done");
    expect(screen.getByTestId("link-again").textContent).toBe("");
    paste(A);
    await waitFor(() => expect(screen.getByTestId("link-again").textContent).toBe("The card for lantern-house.example moved to the end."));
    expect(screen.getByTestId("link-again").getAttribute("aria-live")).toBe("polite");
    const order = [...(await answers()).querySelectorAll("[data-testid='link-web'], [data-testid='turn-done']")].map((el) => el.getAttribute("data-testid"));
    expect(order).toEqual(["turn-done", "link-web"]);
    expect(screen.getByTestId("link-answer")).toBe(answer);
  });

  it("cards for the first three links; with no words the fourth stays, and only it is asked", async () => {
    await start();
    const four = "https://a.example https://b.example https://c.example https://d.example";
    paste(four);
    await waitFor(() => expect(cards()).toHaveLength(3));
    expect(field()).toHaveProperty("value", four);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(1));
    expect(sentTexts()).toEqual(["https://d.example"]);
    expect(cards()).toHaveLength(3);
  });

  it("two links and no words: the field empties and nothing is asked", async () => {
    await start();
    paste(`${A} https://tickets.example/jazz`);
    await waitFor(() => expect(cards()).toHaveLength(2));
    expect(field()).toHaveProperty("value", "");
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
    await tick();
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
  });

  it("an address still being typed is not lost when another is pasted before it", async () => {
    await start();
    for (const part of ["h", "ht", "htt", "http", "https", "https:", "https:/", "https://", "https://t"]) paste(part);
    paste(`${A} https://t`);
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(field()).toHaveProperty("value", `${A} https://t`);
  });

  it("a double tap on a suggested question asks once", async () => {
    const ask = vi.fn<TillyPort["ask"]>(() => new Promise<never>(() => undefined));
    hold.port = { ...hold.port!, ask };
    await start();
    const prompt = screen.getByRole("button", { name: "What's on now near me" });
    fireEvent.click(prompt);
    fireEvent.click(prompt);
    await tick();
    expect(ask).toHaveBeenCalledTimes(1);
    // A different suggestion is still asked.
    fireEvent.click(screen.getByRole("button", { name: "Date idea under 3,000" }));
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
  });
});

describe("raw letters, a long text, a second tap on an answer", () => {
  const start = async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
  };
  const sendIt = () => fireEvent.click(screen.getByRole("button", { name: "Send" }));
  /** A Tilly that answers the first question at once and never the next. */
  const thenSilent = (first: TillyPort["ask"]) => {
    let calls = 0;
    const ask = vi.fn<TillyPort["ask"]>((...args) => (calls++ === 0 ? first(...args) : new Promise<never>(() => undefined)));
    hold.port = { ...hold.port!, ask };
    return ask;
  };

  it("a social address with raw letters in its path: one card, the field empties, nothing is asked", async () => {
    await start();
    paste("https://www.instagram.com/p/abc/菜单");
    await screen.findByTestId("link-social");
    expect(field()).toHaveProperty("value", "");
    await tick();
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
  });

  it("a host that begins with \"-\" keeps a card, and nothing of it is asked", async () => {
    await start();
    paste("https://-x.example/a");
    expect((await screen.findByTestId("link-refused")).textContent).toBe("I can't open that page.");
    expect(field()).toHaveProperty("value", "");
    expect(hold.ask).not.toHaveBeenCalled();
  });

  it("a text over 200 letters put over a longer one is not sent, and stays", async () => {
    await start();
    paste(`hi https://www.lantern-house.example/menu?${"q".repeat(300)}`);
    const words = "table ".repeat(40).trim();
    paste(words);
    sendIt();
    await tick();
    expect(hold.ask).not.toHaveBeenCalled();
    expect(field()).toHaveProperty("value", words);
    expect(screen.getByTestId("tilly-limit").textContent).toBe("Not sent: 200 letters at most.");
  });

  it("a double tap on one of Tilly's answer buttons asks once", async () => {
    const ask = thenSilent(answerWithQuestion().getMockImplementation()!);
    await start();
    paste("Somewhere tonight");
    sendIt();
    const answer = await screen.findByRole("button", { name: "Dinner" });
    fireEvent.click(answer);
    fireEvent.click(answer);
    await tick();
    expect(ask).toHaveBeenCalledTimes(2);
    // The other answer is still asked.
    fireEvent.click(screen.getByRole("button", { name: "Drinks" }));
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(3));
  });

  it("a double tap on \"Try again\" asks once", async () => {
    const ask = thenSilent(async () => { throw new Error("boom"); });
    await start();
    paste("Somewhere tonight");
    sendIt();
    const again = await screen.findByRole("button", { name: "Try again" });
    fireEvent.click(again);
    fireEvent.click(again);
    await tick();
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe("a photo in the sheet", () => {
  it("signed out: one line and a Sign in button, with no picker and no page change", async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    fireEvent.click(camera());
    const card = await screen.findByTestId("poster-sign-in");
    expect(hold.pick).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    fireEvent.click(within(card).getByRole("button", { name: "Sign in" }));
    expect(router.push).toHaveBeenCalledWith("/welcome");
  });

  it("signed in: the poster is read and checked inside the sheet; nothing is sent until the tap", async () => {
    hold.pick = vi.fn(async () => picked("amapiano-friday.png"));
    const s = await setup({ signedIn: true });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    const before = s.api.calls.length;
    fireEvent.click(camera());
    const check = await screen.findByTestId("poster-check");
    expect((await answers()).contains(check)).toBe(true);
    expect(router.push).not.toHaveBeenCalled();
    expect((screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement).value).toBe("Amapiano Friday with DJ Kito Wave");
    expect(screen.getByRole("button", { name: "Send to Plansy" })).toBeTruthy();
    expect(hold.ask).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    expect(s.api.calls).toHaveLength(before);
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to Plansy" }));
    await screen.findByTestId("poster-sent");
  });

  it("signed in, a photo the fixture cannot read: the honest line and an empty form to type into", async () => {
    hold.pick = vi.fn(async () => picked("holiday.png"));
    const s = await setup({ signedIn: true });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    fireEvent.click(camera());
    expect((await screen.findByTestId("poster-cant-read")).textContent).toBe("I can't read images yet. Add the details and a person on our team will check them.");
    expect((screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement).value).toBe("");
  });
});

describe("cards keep their edits when Tilly gets a new turn", () => {
  it("a poster card keeps its edits and rights switch across an Ask, and it is read once", async () => {
    hold.pick = vi.fn(async () => picked("amapiano-friday.png"));
    const s = await setup({ signedIn: true });
    const calls = () => s.api.calls.filter((c) => /submission|poster/i.test(JSON.stringify(c)));
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    fireEvent.click(camera());
    await screen.findByTestId("poster-check");
    const name = () => screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;
    fireEvent.change(name(), { target: { value: "Edited name" } });
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    const callsBefore = calls().length;

    // A new Ask: the card moves from the tail into place among the turns, and must not remount.
    paste("Rooftops in Westlands");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByTestId("turn-done");
    paste("Any parking?");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(hold.ask).toHaveBeenCalledTimes(2));
    await tick();
    expect(name().value).toBe("Edited name");
    expect(screen.getByRole("switch", { name: "I made this, or it's public" }).getAttribute("aria-checked")).toBe("true");
    expect(calls()).toHaveLength(callsBefore);
  });

  it("a link card is read once across an Ask", async () => {
    const s = await setup({ signedIn: false });
    render(s.wrap(<TillyHeaderButton context={contextFor("activity")} />));
    await open();
    paste("https://www.lantern-house.example/menu");
    const answer = await screen.findByTestId("link-answer");
    paste("Rooftops in Westlands");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await screen.findByTestId("turn-done");
    // The very same node: it was not rebuilt.
    expect(screen.getByTestId("link-answer")).toBe(answer);
  });
});
