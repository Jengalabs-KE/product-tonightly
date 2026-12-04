/**
 * The gate itself: the first send asks and sends nothing; "Not now" sends nothing; "I agree" sends
 * once; later sends go straight through; another account, a new rules version or a phone that
 * cannot read its memory asks again, and nothing is ever sent silently.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { useState, type ReactNode } from "react";
import { Pressable, Text as RNText, TextInput, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Kv } from "@/src/shell/kv";
import { memoryKv } from "@/src/shell/kv.web";
import { ShellProvider, type ShellDeps } from "@/src/shell/Shell";
import { readAccepted, RULES_VERSION, rulesKey } from "../rules";
import { useRulesGate } from "../useRulesGate";

afterEach(() => cleanup());

/** A session that can switch accounts while the screen stays open. */
function fakeSession(first: string | null) {
  let state = first ? { status: "signedIn", user: { id: first, kind: "member" }, isNewAccount: false } : { status: "signedOut" };
  const subs = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    switchTo(id: string) {
      state = { status: "signedIn", user: { id, kind: "member" }, isNewAccount: false };
      subs.forEach((f) => f());
    },
  };
}

function app(o: { kv?: Kv; user?: string | null } = {}) {
  const kv = o.kv ?? memoryKv();
  const session = fakeSession(o.user === undefined ? "user-a" : o.user);
  const deps = { api: {}, session, analytics: { track: vi.fn() }, prefs: {}, kv, deviceId: "device-1" } as unknown as ShellDeps;
  const wrap = (ui: ReactNode) => (
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={deps}>{ui}</ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
  // Tests that look inside the store pass a memory one (or a wrapper of it that keeps `data`).
  return { kv: kv as ReturnType<typeof memoryKv>, session, wrap };
}

/** A screen with a text box and a send button that goes through the gate. */
function Probe({ send, version }: { send: () => void; version?: number }) {
  const gate = useRulesGate({ version });
  const [text, setText] = useState("Great lamb, loud band");
  return (
    <View>
      <TextInput testID="box" value={text} onChangeText={setText} />
      <Pressable testID="go" onPress={() => void gate.guard(send)}><RNText>Send</RNText></Pressable>
      {gate.sheet}
    </View>
  );
}

const sheetOpen = () => screen.queryByTestId("rules-sheet") !== null;
const tap = (id: string) => fireEvent.click(screen.getByTestId(id));

describe("the community rules gate", () => {
  it("the first send shows the sheet and sends nothing", async () => {
    const a = app();
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(screen.getByText("I agree")).toBeTruthy();
    expect(screen.getByText("Not now")).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  });

  it("Not now sends nothing, closes the sheet and keeps the typed text; the next send asks again", async () => {
    const a = app();
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    tap("rules-not-now");
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(send).not.toHaveBeenCalled();
    expect((screen.getByTestId("box") as HTMLInputElement).value).toBe("Great lamb, loud band");
    expect(await readAccepted(a.kv, "user-a")).toBe(false);
    tap("go");
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
  });

  it("I agree sends once and keeps the yes; later sends go straight through with no sheet", async () => {
    const a = app();
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(a.kv.data[rulesKey("user-a")]).toBe(String(RULES_VERSION));
    tap("go");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(sheetOpen()).toBe(false);
  });

  it("a yes kept on the phone is honoured by a fresh screen with no sheet", async () => {
    const a = app({ kv: memoryKv({ [rulesKey("user-a")]: String(RULES_VERSION) }) });
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(sheetOpen()).toBe(false);
  });

  it("two quick taps on Send ask once, and two quick taps on I agree send once", async () => {
    const a = app();
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    tap("go");
    await screen.findByTestId("rules-sheet");
    expect(screen.getAllByTestId("rules-sheet")).toHaveLength(1);
    tap("rules-agree");
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("another account on the same phone is asked again, and each account keeps its own yes", async () => {
    const a = app({ kv: memoryKv({ [rulesKey("user-a")]: String(RULES_VERSION) }), user: "user-b" });
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(a.kv.data[rulesKey("user-b")]).toBe(String(RULES_VERSION));
    expect(a.kv.data[rulesKey("user-a")]).toBe(String(RULES_VERSION));
  });

  it("switching account while the screen is open asks the new account, and not the first one's yes", async () => {
    const a = app();
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    a.session.switchTo("user-b");
    tap("go");
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("a new rules version asks again, after a yes to the old one", async () => {
    const a = app({ kv: memoryKv({ [rulesKey("user-a")]: String(RULES_VERSION) }) });
    const send = vi.fn();
    render(a.wrap(<Probe send={send} version={RULES_VERSION + 1} />));
    tap("go");
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(a.kv.data[rulesKey("user-a")]).toBe(String(RULES_VERSION + 1));
  });

  it("a phone that cannot read its memory asks again and never sends silently", async () => {
    const real = memoryKv({ [rulesKey("user-a")]: String(RULES_VERSION) });
    const broken: Kv = { ...real, get: async () => { throw new Error("keychain locked"); } };
    const a = app({ kv: broken });
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    expect(await screen.findByTestId("rules-sheet")).toBeTruthy();
    expect(send).not.toHaveBeenCalled();
    tap("rules-not-now");
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(send).not.toHaveBeenCalled();
  });

  it("a phone that cannot keep the yes still sends once after I agree, and does not ask again in this run", async () => {
    const real = memoryKv();
    const noWrite: Kv = { ...real, set: async () => { throw new Error("keychain locked"); } };
    const a = app({ kv: noWrite });
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    tap("go");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(sheetOpen()).toBe(false);
  });

  it("signed out: asks, and agreeing keeps nothing for nobody", async () => {
    const a = app({ user: null });
    const send = vi.fn();
    render(a.wrap(<Probe send={send} />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    expect(send).not.toHaveBeenCalled();
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(Object.keys(a.kv.data)).toEqual([]);
  });

  it("a sheet that goes away with neither button leaves the send button alive: the next tap asks again, once, and sends once", async () => {
    const a = app();
    const send = vi.fn();
    function Hideable() {
      const gate = useRulesGate();
      const [shown, setShown] = useState(true);
      return (
        <View>
          <Pressable testID="go" onPress={() => void gate.guard(send)}><RNText>Send</RNText></Pressable>
          <Pressable testID="hide" onPress={() => setShown((s) => !s)}><RNText>Hide</RNText></Pressable>
          {shown ? gate.sheet : null}
        </View>
      );
    }
    render(a.wrap(<Hideable />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    tap("hide");
    await waitFor(() => expect(sheetOpen()).toBe(false));
    tap("hide");
    // Back on screen, the sheet is closed and the gate is not stuck.
    expect(sheetOpen()).toBe(false);
    tap("go");
    tap("go");
    await screen.findByTestId("rules-sheet");
    expect(screen.getAllByTestId("rules-sheet")).toHaveLength(1);
    expect(send).not.toHaveBeenCalled();
    tap("rules-agree");
    tap("rules-agree");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sendAfterAgree false: I agree keeps the yes and closes the sheet without sending; the next tap goes straight through", async () => {
    const a = app();
    const send = vi.fn();
    function Once() {
      const gate = useRulesGate();
      return (
        <View>
          <Pressable testID="go" onPress={() => void gate.guard(send, { sendAfterAgree: false })}><RNText>Send</RNText></Pressable>
          {gate.sheet}
        </View>
      );
    }
    render(a.wrap(<Once />));
    tap("go");
    await screen.findByTestId("rules-sheet");
    tap("rules-agree");
    await waitFor(() => expect(sheetOpen()).toBe(false));
    expect(send).not.toHaveBeenCalled();
    expect(a.kv.data[rulesKey("user-a")]).toBe(String(RULES_VERSION));
    tap("go");
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(sheetOpen()).toBe(false);
  });

  it("shows the rules in plain words, ten items, no blanks", async () => {
    const a = app();
    render(a.wrap(<Probe send={vi.fn()} />));
    tap("go");
    const sheet = await screen.findByTestId("rules-sheet");
    expect(screen.getByLabelText("Plansy community rules")).toBeTruthy();
    expect(sheet.querySelectorAll('[data-testid^="rule-"]')).toHaveLength(10);
    expect(sheet.textContent).not.toMatch(/\[|\]|CR-1/);
  });
});
