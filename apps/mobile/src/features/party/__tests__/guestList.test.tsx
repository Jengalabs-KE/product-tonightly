// pxparty1: the host's guest list on the phone, letting a guest in or not, and calling the party off.
import { createAnalytics, memoryTransport } from "@tonightly/analytics";
import { ThemeProvider } from "@tonightly/ui-native";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeClient, sessionClient } from "@/src/shell/api";
import { memoryKv } from "@/src/shell/kv.web";
import { makePrefs } from "@/src/shell/prefs";
import { SessionStore } from "@/src/shell/session";
import { ShellProvider } from "@/src/shell/Shell";
import { PartyScreen } from "../screens/Party";
import { afterCallOff, beforeCallOff, choices, countsOf, inOrder, type Guest } from "../logic/guests";
import { fakePartyApi, ME, type Rsvp } from "./fakePartyApi";

const env = vi.hoisted(() => ({ params: {} as Record<string, string> }));
vi.mock("expo-router", async () => {
  const React = await import("react");
  const { router: r } = await import("@/src/shell/__tests__/setup");
  return {
    router: r, useRouter: () => r, useLocalSearchParams: () => env.params, usePathname: () => "/",
    useFocusEffect: (fn: () => void) => React.useEffect(fn, [fn]), Stack: Object.assign(() => null, { Screen: () => null }),
  };
});
vi.setConfig({ testTimeout: 20_000 });

const STREET = "House 14, Test Lane (made up)";
const Q = "Any food allergies?";
const id = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;
const [OTIENO, GRACE, HALIMA, JUMA] = [id(1), id(2), id(3), id(4)] as const;
const rsvp = (name: string, o: Partial<Rsvp> = {}): Rsvp => ({ name, answer: "going", accepted: false, plusOnes: 0, at: "2030-01-01T10:00:00.000Z", ...o });

/** This account's party (or, with `host: false`, one it answered), open on the phone. */
async function open(guests: Record<string, Rsvp>, o: { host?: boolean; pollMs?: number; before?: (api: ReturnType<typeof fakePartyApi>) => void } = {}) {
  const api = fakePartyApi();
  const kv = memoryKv();
  const cd = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test", validate: true };
  const session = new SessionStore({ kv, deviceId: cd.deviceId, platform: "ios", makeClient: (t) => makeClient(t, cd) });
  await session.restore();
  await session.startPhone(api.auth.phone);
  await session.verifyPhone(api.auth.phone, "123456");
  const p = api.seedOthers("Amani's 30th");
  Object.assign(p, { address: STREET, questions: [Q], ...(o.host === false ? {} : { hostId: ME }) });
  for (const [k, r] of Object.entries(guests)) p.rsvps.set(k, r);
  o.before?.(api);
  env.params = { planId: p.planId };
  render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 393, height: 852 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider theme="light" fonts="system">
        <ShellProvider deps={{ api: sessionClient(session, cd), session, analytics: createAnalytics({ platform: "ios", transport: memoryTransport(), strict: true }), prefs: makePrefs(kv), kv, deviceId: cd.deviceId }}>
          <PartyScreen pollMs={o.pollMs ?? 60_000} />
        </ShellProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  await screen.findByTestId("party-status");
  if (o.host !== false && !o.before) await screen.findByTestId("party-guests");
  return { api, p };
}
const row = (g: string) => screen.getByTestId(`party-guest-${g}`);
const letIn = (g: string) => screen.queryByTestId(`party-let-in-${g}`);
const notNow = (g: string) => screen.queryByTestId(`party-not-${g}`);
const decisions = (api: ReturnType<typeof fakePartyApi>) => api.calls.filter((c) => c.path.endsWith("/decision")).map((c) => c.body);

beforeEach(() => { env.params = {}; });
afterEach(cleanup);

describe("the guest list", () => {
  it("has each guest's name, answer, plus-ones and answers, with both buttons on each that waits", async () => {
    await open({
      [HALIMA]: rsvp("Halima", { accepted: true, answer: "maybe" }),
      [OTIENO]: rsvp("Otieno", { plusOnes: 2, answers: { [Q]: "Peanuts" } }),
      [JUMA]: rsvp("Juma", { answer: "cant" }),
    });
    expect(within(row(OTIENO)).getByText("Otieno")).toBeTruthy();
    expect(row(OTIENO).textContent).toContain("Going + 2 · Waiting for you");
    expect(row(OTIENO).textContent).toContain(`${Q}Peanuts`);
    expect(letIn(OTIENO)!.textContent).toBe("Let in");
    expect(notNow(OTIENO)!.textContent).toBe("Not this time");
    expect(row(HALIMA).textContent).toContain("Maybe · On the list");
    expect(letIn(HALIMA)).toBeNull();
    // Somebody who can't come waits for nothing.
    expect(row(JUMA).textContent).toContain("Can't go");
    expect([letIn(JUMA), notNow(JUMA)]).toEqual([null, null]);
    // Those waiting stand first.
    expect(row(OTIENO).compareDocumentPosition(row(HALIMA)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("is not on a guest's page, and a guest's phone never asks for it", async () => {
    const { api } = await open({ [ME]: rsvp("Me", { accepted: true }), [OTIENO]: rsvp("Otieno", { answers: { [Q]: "Peanuts" } }) }, { host: false });
    expect(screen.queryByTestId("party-guests")).toBeNull();
    expect(document.body.textContent).not.toMatch(/Otieno|Peanuts/);
    expect(screen.queryByTestId("party-call-off")).toBeNull();
    expect(api.calls.some((c) => c.path.endsWith("/guests"))).toBe(false);
  });

  it("nobody yet", async () => {
    await open({});
    expect(screen.getByTestId("party-guests-empty").textContent).toBe("Nobody has answered yet. Share the link to invite people.");
  });

  it("a list that did not load says so, never that nobody answered, and Try again reads it", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno") }, { before: (a) => a.listFails(true) });
    expect((await screen.findByTestId("party-guests-error")).textContent).toContain("We can't show your guests.");
    expect(screen.queryByTestId("party-guests-empty")).toBeNull();
    api.listFails(false);
    fireEvent.click(screen.getByText("Try again"));
    await screen.findByTestId("party-guests");
    expect(row(OTIENO)).toBeTruthy();
  });

  it("a party that is over or off has no buttons", async () => {
    const { p } = await open({ [OTIENO]: rsvp("Otieno") }, { pollMs: 30 });
    p.status = "over";
    await waitFor(() => expect(letIn(OTIENO)).toBeNull());
    expect(notNow(OTIENO)).toBeNull();
    expect(screen.queryByTestId("party-call-off")).toBeNull();
  });
});

describe("Let in and Not this time", () => {
  it("a tap shows at once, in the row and the numbers, before the server answers", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno", { plusOnes: 1 }) });
    const release = api.hold();
    fireEvent.click(letIn(OTIENO)!);
    expect(row(OTIENO).textContent).toContain("On the list");
    expect(screen.getByTestId("party-status").textContent).toBe("2 going");
    // A second tap while it is on its way does nothing.
    fireEvent.click(notNow(OTIENO)!);
    await act(async () => release());
    await waitFor(() => expect(decisions(api)).toEqual([{ accept: true, was: "waiting" }]));
    expect(row(OTIENO).textContent).toContain("On the list");
  });

  it("Not this time on one who waits, and Let in after all", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno") });
    await act(async () => { fireEvent.click(notNow(OTIENO)!); });
    expect(row(OTIENO).textContent).toContain("You said not this time");
    expect(notNow(OTIENO)).toBeNull();
    await act(async () => { fireEvent.click(letIn(OTIENO)!); });
    await waitFor(() => expect(decisions(api)).toEqual([{ accept: false, was: "waiting" }, { accept: true, was: "refused" }]));
    expect(row(OTIENO).textContent).toContain("On the list");
  });

  it("taking off somebody already on the list asks first", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno", { accepted: true }) });
    fireEvent.click(notNow(OTIENO)!);
    expect(decisions(api)).toEqual([]);
    expect(await screen.findByText("Take Otieno off the list?")).toBeTruthy();
    expect(screen.getByText("They're told you can't fit them in. The address goes from their page, but they may have seen it already.")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByTestId("party-take-off")); });
    await waitFor(() => expect(decisions(api)).toEqual([{ accept: false, was: "let_in" }]));
    expect(row(OTIENO).textContent).toContain("You said not this time");
  });

  it("offline: taken back, with a word", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno") });
    api.fail("offline");
    await act(async () => { fireEvent.click(letIn(OTIENO)!); });
    const note = await screen.findByTestId(`party-guest-note-${OTIENO}`);
    expect(note.textContent).toBe("That didn't go through for Otieno. We can't reach Plansy right now. Check your connection and try again.");
    expect(row(OTIENO).textContent).toContain("Waiting for you");
    expect(letIn(OTIENO)).toBeTruthy();
  });

  it("the answer was lost on the way but the server took it: the list says so, with no word of failure", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno") });
    api.loseNextAnswer();
    await act(async () => { fireEvent.click(letIn(OTIENO)!); });
    await waitFor(() => expect(row(OTIENO).textContent).toContain("On the list"));
    expect(screen.queryByTestId(`party-guest-note-${OTIENO}`)).toBeNull();
  });

  it("another phone let them in meanwhile: this No does not turn it round, and says why", async () => {
    const { p } = await open({ [OTIENO]: rsvp("Otieno") });
    p.rsvps.get(OTIENO)!.accepted = true;
    await act(async () => { fireEvent.click(notNow(OTIENO)!); });
    await waitFor(() => expect(row(OTIENO).textContent).toContain("On the list"));
    expect(screen.getByTestId(`party-guest-note-${OTIENO}`).textContent).toBe("Otieno: They were already let in from another phone.");
    expect(p.rsvps.get(OTIENO)).toMatchObject({ accepted: true });
  });

  it("a guest who changed the answer: let in, with what they say now; one who can't come any more is not", async () => {
    const { p } = await open({ [OTIENO]: rsvp("Otieno"), [GRACE]: rsvp("Grace") });
    Object.assign(p.rsvps.get(OTIENO)!, { answer: "maybe", plusOnes: 2 });
    p.rsvps.get(GRACE)!.answer = "cant";
    await act(async () => { fireEvent.click(letIn(OTIENO)!); });
    expect((await screen.findByTestId(`party-guest-note-${OTIENO}`)).textContent).toBe("Otieno changed the answer: Maybe + 2.");
    await act(async () => { fireEvent.click(letIn(GRACE)!); });
    expect((await screen.findByTestId(`party-guest-note-${GRACE}`)).textContent).toBe("Grace: They can't come any more, so there is nobody to let in.");
    await waitFor(() => expect(row(GRACE).textContent).toContain("Can't go"));
    expect(letIn(GRACE)).toBeNull();
  });

  it("a guest who left: the row goes, and a line says so", async () => {
    const { p } = await open({ [OTIENO]: rsvp("Otieno"), [GRACE]: rsvp("Grace") });
    p.rsvps.delete(OTIENO);
    await act(async () => { fireEvent.click(letIn(OTIENO)!); });
    expect((await screen.findByTestId("party-guest-gone")).textContent).toBe("Otieno is no longer on the guest list.");
    expect(screen.queryByTestId(`party-guest-${OTIENO}`)).toBeNull();
    expect(row(GRACE)).toBeTruthy();
  });
});

describe("calling it off", () => {
  it("asks first, calls cancelParty once, says who is not told, and offers no Undo", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno", { accepted: true }), [GRACE]: rsvp("Grace", { kind: "guest" }) });
    fireEvent.click(screen.getByTestId("party-call-off"));
    expect(await screen.findByText("Guests with the app who said Going or Maybe get a notice, also those still waiting for you. The address goes from every guest's page. You can't undo this.")).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByTestId("party-call-off-confirm")); });
    const ended = await screen.findByTestId("party-ended");
    expect(ended.textContent).toBe("You called this party off. The guests with the app get a notice. Grace answered on the web and gets no notice. Tell this guest yourself. The link no longer takes RSVPs.");
    expect(api.calls.filter((c) => c.method === "POST").map((c) => c.path)).toEqual([expect.stringMatching(/^\/parties\/[^/]+\/cancel$/)]);
    expect(document.body.textContent).not.toMatch(/undo it|Bring it back|Everyone in it was told/i);
    expect(letIn(GRACE)).toBeNull();
  });

  it("offline: the party stays on and the sheet says so", async () => {
    const { api } = await open({ [OTIENO]: rsvp("Otieno") });
    api.fail("offline");
    fireEvent.click(screen.getByTestId("party-call-off"));
    await act(async () => { fireEvent.click(await screen.findByTestId("party-call-off-confirm")); });
    expect(await screen.findByText(/We can't reach Plansy right now/)).toBeTruthy();
    expect(screen.queryByTestId("party-ended")).toBeNull();
  });
});

describe("a guest's open page", () => {
  const mine = { [ME]: rsvp("Me", { accepted: true }) };
  const where = () => screen.getByTestId("party-where").textContent;

  it("called off: the address goes without a tap, and the page says who called it off", async () => {
    const { p } = await open(mine, { host: false, pollMs: 30 });
    expect(where()).toContain(STREET);
    p.status = "cancelled";
    await waitFor(() => expect(where()).toBe("No address for this one"));
    expect(screen.getByTestId("party-ended").textContent).toBe("Amani called this party off.");
    expect(document.body.textContent).not.toMatch(/Test Lane|You're on the list/);
  });

  it("let in while it is open: the address comes; taken off the list, or no longer theirs: it goes", async () => {
    const { p } = await open({ [ME]: rsvp("Me") }, { host: false, pollMs: 30 });
    expect(where()).toBe("Shown once the host lets you in");
    p.rsvps.get(ME)!.accepted = true;
    await waitFor(() => expect(where()).toContain(STREET));
    Object.assign(p.rsvps.get(ME)!, { accepted: false, declined: true });
    await waitFor(() => expect(where()).toBe("No address for this one"));
    p.rsvps.delete(ME);
    await screen.findByTestId("party-missing");
    expect(document.body.textContent).not.toContain("Test Lane");
  });
});

describe("the rules in words and numbers", () => {
  const g = (userId: string, o: Partial<Guest> = {}): Guest => ({ userId, firstName: userId, kind: "member", answer: "going", accepted: false, declined: false, plusOnes: 0, answers: {}, confirmed18Plus: false, answeredAt: "2030-01-01T10:00:00.000Z", ...o });

  it("counts as the API does: nobody refused, plus-ones of those let in and going only", () => {
    expect(countsOf([g("a", { accepted: true, plusOnes: 2 }), g("b", { plusOnes: 3 }), g("c", { answer: "maybe", accepted: true, plusOnes: 1 }), g("d", { answer: "cant" }), g("e", { declined: true })]))
      .toEqual({ going: 1, maybe: 1, cant: 1, waiting: 1, plusOnes: 2 });
  });
  it("nobody moves once drawn: a new guest is added at the end", () => {
    const first = inOrder([g("a", { accepted: true }), g("b"), g("c")], []);
    expect(first).toEqual(["b", "c", "a"]);
    expect(inOrder([g("a", { accepted: true }), g("b", { accepted: true }), g("c"), g("d")], first)).toEqual(["b", "c", "a", "d"]);
    expect(inOrder([g("a"), g("c")], first)).toEqual(["c", "a"]);
  });
  it("what may be done with whom", () => {
    expect(choices(g("a"))).toEqual({ letIn: true, notThisTime: true });
    expect(choices(g("a", { accepted: true }))).toEqual({ letIn: false, notThisTime: true });
    expect(choices(g("a", { declined: true }))).toEqual({ letIn: true, notThisTime: false });
    expect(choices(g("a", { answer: "cant" }))).toEqual({ letIn: false, notThisTime: false });
    // Let in once, then can't come: they could answer again and see the address, so they can be taken off.
    expect(choices(g("a", { answer: "cant", accepted: true }))).toEqual({ letIn: false, notThisTime: true });
  });
  it("everyone was told is said only when it is so", () => {
    expect(afterCallOff([])).toBe("You called this party off. Nobody had said Going or Maybe, so there was nobody to tell.");
    expect(afterCallOff([g("a"), g("b", { answer: "cant", kind: "guest" }), g("c", { declined: true, kind: "guest" })])).toBe("You called this party off. Everyone who said Going or Maybe gets a notice.");
    expect(afterCallOff(["a", "b", "c", "d", "e"].map((x) => g(x, { kind: "guest" })))).toBe("You called this party off. a, b, c and 2 more answered on the web and get no notice. Tell them yourself.");
    expect(afterCallOff(null)).toContain("Anyone who answered on the web does not: tell them yourself.");
    expect(beforeCallOff([])).toContain("there is nobody to tell");
  });
});
