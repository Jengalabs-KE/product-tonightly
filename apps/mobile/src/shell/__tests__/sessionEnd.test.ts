// pxforget: when a session ends on this phone, by any road, nothing of that person is left for the next one: also when
// the phone will not remove something, and when the app is closed half way. Made-up people and numbers.
import { afterEach, describe, expect, it, vi } from "vitest";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { nightKeys, saveCard, saveContact, saveHomeSafe, saveTravel, loadContact, loadTravel, sweepNight } from "@/src/features/night/data/store";
import { localSquareUps } from "@/src/features/night/data/squareUp";
import { CARD_VERSION } from "@/src/features/night/logic/card";
import { readPhoneSaves, togglePhoneSave } from "@/src/features/onboarding/phoneKept";
import { recordTerms } from "@/src/features/onboarding/terms";
import { getNotTold, notToldText } from "@/src/features/night/data/notTold";
import { queueVote, readOutbox } from "@/src/features/plan/data/outbox";
import { memoryKv, type Kv } from "../kv.web";
import * as notifications from "../notifications";
import { bootShell } from "../Shell";
import { fakeApi } from "./fakeApi";

const PLAN = "bbbbbbbb-0000-4000-8000-000000000001";
const PLAN2 = "bbbbbbbb-0000-4000-8000-000000000002";
const NEXT = "cccccccc-0000-4000-8000-000000000009";
const FRIEND = "cccccccc-0000-4000-8000-000000000007";
/** What may stay: about the phone, not a person. */
const STAYS = ["tonightly.device-id", "tonightly.first-open-seen"];
const left = (data: Record<string, string>) => Object.keys(data).filter((k) => !STAYS.includes(k)).sort();

type Mem = ReturnType<typeof memoryKv>;
const start = (kv: Kv, api = fakeApi({ firstName: "Amani" })) => bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });

async function signIn(kv: Kv, api = fakeApi({ firstName: "Amani" })) {
  const shell = await start(kv, api);
  await shell.session.startPhone(api.phone);
  const { user } = await shell.session.verifyPhone(api.phone, "123456");
  return { shell, api, id: user.id };
}

/** Everything the person at `id` leaves on the phone, through the features' own code. */
async function use(kv: Kv, id: string) {
  await saveContact(kv, id, { name: "Zawadi", phone: "+254000111222" });
  for (const planId of [PLAN, PLAN2]) {
    await saveCard(kv, {
      v: CARD_VERSION, planId, title: "Dinner", kind: "plan", status: "booked", tz: "Africa/Nairobi", planDate: "2099-12-05", startMin: 1200, endMin: 1380, timeFrom: "booking",
      venue: null, booking: null, people: [], myId: id, myState: "in", organiserName: null, savedAt: 1, decision: null,
    });
  }
  await saveHomeSafe(kv, id, PLAN, { on: true, at: 5, homeAt: null, snoozedAt: null, told: false });
  await saveTravel(kv, id, PLAN, 40);
  await localSquareUps({ kv }).create(PLAN, id, [id, FRIEND], {
    collectorName: "Amani", names: { [id]: "Amani", [FRIEND]: "Otieno" }, venue: "Saffron Yard", payTo: { kind: "mpesa", number: "+254000345678" },
    draft: { mode: "even", total: "9,000", tip: 0, members: [id, FRIEND], fixed: {}, items: [] },
  });
  await queueVote(kv, id, PLAN, "p1", { value: "in", via: "list", at: 1 });
  await recordTerms(kv, id, { version: "t-1", acceptedAt: "2026-12-23T10:00:00.000Z" });
  await kv.set(`tonightly.hub.area.${id}`, "Kilimani");
  await togglePhoneSave(kv, { placeId: "p-1" }, "Saffron Yard");
}

/** A store that fails (or never answers) when it is asked to remove a key. */
function stubborn(mem: Mem, how: (key: string) => "ok" | "refuse" | "hang"): Kv {
  return {
    get: mem.get,
    set: mem.set,
    remove: (key) => (how(key) === "refuse" ? Promise.reject(new Error("keychain")) : how(key) === "hang" ? new Promise<void>(() => undefined) : mem.remove(key)),
  };
}

describe("pxforget: the last person's data goes when a session ends", () => {
  it("the test really leaves something of each kind", async () => {
    const mem = memoryKv();
    const { shell, id } = await signIn(mem);
    await use(shell.kv, id);
    const all = JSON.stringify(mem.data);
    for (const s of ["+254000111222", "+254000345678", "Kilimani", '"p1"', "Dinner", "Saffron Yard"]) expect(all).toContain(s.replace(/"/g, '\\"'));
  });

  it("a sign-out", async () => {
    const mem = memoryKv();
    const { shell, id } = await signIn(mem);
    await use(shell.kv, id);
    await shell.session.signOut();
    expect(shell.session.getState().status).toBe("signedOut");
    expect(left(mem.data)).toEqual([]);
  });

  it("the API ending it (a deletion, or Sign out everywhere on another phone)", async () => {
    const mem = memoryKv();
    const { shell, api, id } = await signIn(mem);
    await use(shell.kv, id);
    api.endAll();
    expect(await shell.session.refresh()).toBe(false);
    expect(shell.session.getState().status).toBe("signedOut");
    expect(left(mem.data)).toEqual([]);
  });

  it("someone else signing in over it", async () => {
    const mem = memoryKv();
    const { shell } = await signIn(mem);
    // The stand-in API has one account, so the one who was here before is written by hand.
    await shell.session.signOut();
    const s = { refreshToken: "r", sessionId: "s", user: { id: NEXT, firstName: "Otieno" } };
    mem.data["tonightly.session"] = JSON.stringify(s);
    const api = fakeApi({ firstName: "Amani", newAccount: false });
    const again = await start(mem, api);
    await use(again.kv, NEXT);
    await again.session.startPhone(api.phone);
    await again.session.verifyPhone(api.phone, "123456");
    expect(left(mem.data)).toEqual(["tonightly.session"]);
    expect(JSON.stringify(mem.data)).not.toContain(NEXT);
  });
});

describe("pxforget: clearing that fails or is cut short", () => {
  it("the phone refuses to remove some of it: hidden from the next person at once, gone at the next start", async () => {
    const mem = memoryKv();
    let broken = false;
    const kv = stubborn(mem, (k) => (broken && /contact|squareup|outbox|phone\.saves|night\.card/.test(k) ? "refuse" : "ok"));
    const { shell, id } = await signIn(kv);
    await use(shell.kv, id);
    broken = true;
    await shell.session.signOut();
    expect(shell.session.getState().status).toBe("signedOut");
    expect(JSON.stringify(mem.data)).toContain("+254000111222"); // still in the store
    expect(await loadContact(shell.kv, id)).toBeNull();
    expect(await readOutbox(shell.kv, id, PLAN)).toEqual({});
    expect(await readPhoneSaves(shell.kv)).toEqual([]);
    // The next start still cannot, and still shows nothing.
    const second = await start(kv);
    expect(second.session.getState().status).toBe("signedOut");
    expect(await loadContact(second.kv, id)).toBeNull();
    expect(await readPhoneSaves(second.kv)).toEqual([]);
    broken = false;
    await start(kv);
    expect(left(mem.data)).toEqual([]);
  });

  it("what the next person keeps meanwhile is theirs: the late clearing leaves it", async () => {
    const mem = memoryKv();
    let broken = false;
    const kv = stubborn(mem, (k) => (broken && k.includes("phone.saves") ? "refuse" : "ok"));
    const { shell, id } = await signIn(kv);
    await use(shell.kv, id);
    broken = true;
    await shell.session.signOut();
    await togglePhoneSave(shell.kv, { placeId: "p-next" }, "Next Place");
    broken = false;
    const second = await start(kv);
    expect((await readPhoneSaves(second.kv)).map((s) => s.name)).toEqual(["Next Place"]);
  });

  it.each(["tonightly.session", "tonightly.night.contact", "tonightly.night.card", "tonightly.plan.outbox", "tonightly.phone.saves", "tonightly.leaving"])("the app is closed while %s is being removed: the next start is signed out and clean", async (at) => {
    const mem = memoryKv();
    let hang = false;
    const { shell, id } = await signIn(stubborn(mem, (k) => (hang && k.startsWith(at) ? "hang" : "ok")));
    await use(shell.kv, id);
    hang = true;
    void shell.session.signOut();
    await new Promise((r) => setTimeout(r, 30));
    const next = await start(memoryKvOver(mem));
    expect(next.session.getState().status).toBe("signedOut");
    expect(left(mem.data)).toEqual([]);
  });

  it("closed while the API is still being told: the next start is signed out and clean, and the API hears of it", async () => {
    const mem = memoryKv();
    const api = fakeApi({ firstName: "Amani" });
    let hang = false;
    const slow = ((url: string, init?: RequestInit) => (hang ? new Promise(() => undefined) : api.fetch(url, init))) as typeof fetch;
    const shell = await bootShell({ kv: mem, fetch: slow, baseUrl: "http://api.test" });
    await shell.session.startPhone(api.phone);
    const { user } = await shell.session.verifyPhone(api.phone, "123456");
    await use(shell.kv, user.id);
    hang = true;
    void shell.session.signOut();
    await new Promise((r) => setTimeout(r, 30));
    const next = await start(mem, api);
    expect(next.session.getState().status).toBe("signedOut");
    expect(left(mem.data)).toEqual([]);
    await vi.waitFor(() => expect(api.callsTo("/auth/sign-out")).toHaveLength(1));
    expect(api.liveTokens()).toBe(0);
  });

  it("a slow save that ends after the sign-out keeps nothing", async () => {
    const mem = memoryKv();
    const { shell, id } = await signIn(mem);
    await shell.session.signOut();
    await saveContact(shell.kv, id, { name: "Zawadi", phone: "+254000111222" });
    await queueVote(shell.kv, id, PLAN, "p1", { value: "in", via: "list", at: 1 });
    expect(left(mem.data)).toEqual([]);
  });

  it("the same person signing in again can keep things again, also after the next start", async () => {
    const mem = memoryKv();
    const { shell, api, id } = await signIn(mem);
    await shell.session.signOut();
    await shell.session.startPhone(api.phone);
    await shell.session.verifyPhone(api.phone, "123456");
    await saveContact(shell.kv, id, { name: "Zawadi", phone: "+254000111222" });
    const again = await start(mem, api);
    expect(again.session.getState().status).toBe("signedIn");
    expect((await loadContact(again.kv, id))?.name).toBe("Zawadi");
  });

  it("two plans saved at the same moment are both found at the sign-out", async () => {
    const mem = memoryKv();
    const { shell, id } = await signIn(mem);
    await Promise.all([PLAN, PLAN2].flatMap((p) => [saveTravel(shell.kv, id, p, 40), queueVote(shell.kv, id, p, "p1", { value: "in", via: "list", at: 1 })]));
    await shell.session.signOut();
    expect(left(mem.data)).toEqual([]);
  });

  it("a sweep of old nights while a card is being saved does not lose track of it", async () => {
    const mem = memoryKv();
    const { shell, id } = await signIn(mem);
    await Promise.all([sweepNight(shell.kv, id, 1), saveTravel(shell.kv, id, PLAN, 40), sweepNight(shell.kv, id, 1), use(shell.kv, id), sweepNight(shell.kv, id, 1)]);
    await shell.session.signOut();
    expect(left(mem.data)).toEqual([]);
  });

  it("a screen opened right after a save, not waiting for it, sees it", async () => {
    const mem = memoryKv();
    await saveTravel(mem, NEXT, PLAN2, 10);
    void saveTravel(mem, NEXT, PLAN, 40);
    expect(await loadTravel(mem, NEXT, PLAN)).toBe(40);
  });

  it("a read of the phone's store that never answers does not hold up a later save for long", async () => {
    const mem = memoryKv();
    let hang = true;
    const kv: Kv = { ...mem, get: (k) => (hang ? new Promise(() => undefined) : mem.get(k)) };
    void saveTravel(kv, NEXT, PLAN, 40);
    hang = false;
    await saveHomeSafe(kv, NEXT, PLAN2, { on: true, at: 5, homeAt: null, snoozedAt: null, told: false });
    expect(mem.data[nightKeys.homeSafe(NEXT, PLAN2)]).toBeDefined();
  });

  it("the app is closed between a plan's two writes: the sign-out still finds it", async () => {
    const mem = memoryKv();
    let writes = Infinity;
    const kv: Kv = { ...mem, set: (k, v) => (writes-- > 0 ? mem.set(k, v) : new Promise<void>(() => undefined)) };
    const { shell, api, id } = await signIn(kv);
    writes = 1;
    void saveTravel(shell.kv, id, PLAN, 40);
    await new Promise((r) => setTimeout(r, 10));
    const next = await start(mem, api);
    await next.session.signOut();
    expect(left(mem.data)).toEqual([]);
  });
});

describe("pxforget: a session that ends by itself in the middle of a night out", () => {
  const says = () => notToldText(getNotTold(), null)?.text ?? "";
  /** A copy of the refresh token was swapped and used elsewhere, so the API refuses this phone's next try. */
  async function copied(kv: Kv) {
    const { shell, api, id } = await signIn(kv);
    await saveContact(shell.kv, id, { name: "Zawadi", phone: "+254000111222" });
    await saveHomeSafe(shell.kv, id, PLAN, { on: true, at: Date.now() + 3600_000, homeAt: null, snoozedAt: null, told: false });
    const res = await api.fetch("http://api.test/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken: JSON.parse((await kv.get("tonightly.session"))!).refreshToken }) });
    const { accessToken } = (await res.json()) as { accessToken: string };
    await api.fetch("http://api.test/me", { headers: { authorization: `Bearer ${accessToken}` } });
    return { shell, api };
  }

  it("says they were signed out and that the home-safe check is off, until they have read it", async () => {
    const mem = memoryKv();
    const { shell, api } = await copied(mem);
    expect(await shell.session.refresh()).toBe(false);
    expect(shell.session.getState().status).toBe("signedOut");
    for (const again of [false, true]) {
      if (again) await start(mem, api);
      expect(says()).toContain("You were signed out");
      expect(says()).toContain('"Home safe?" check is off');
    }
  });

  it("also when the app is closed in the same moment", async () => {
    const mem = memoryKv();
    let hang = false;
    const { shell, api } = await copied(stubborn(mem, (k) => (hang && k === "tonightly.session" ? "hang" : "ok")));
    hang = true;
    void shell.session.refresh();
    await new Promise((r) => setTimeout(r, 30));
    await start(memoryKvOver(mem), api);
    expect(says()).toContain('"Home safe?" check is off');
    expect(JSON.stringify(mem.data)).not.toContain("+254000111222");
  });
});

/** The same stored data in a store that works (the app after a restart). */
function memoryKvOver(mem: Mem): Kv {
  return { get: mem.get, set: mem.set, remove: mem.remove };
}

describe("pxforget: a proxy's refusal does not end a session", () => {
  it.each([
    [401, ""], [403, ""], [404, ""],
    [401, '{"error":"unauthorized"}'], [401, '{"error":{"code":"unauthorized","message":"Log in to the network."}}'], [403, '{"message":"blocked"}'], [404, '{"code":404}'],
    [401, "<html>Log in to the wifi</html>"],
  ])("%i %s", async (status, body) => {
    const mem = memoryKv();
    const { shell, id } = await signIn(mem);
    await use(shell.kv, id);
    const foreign = (async () => new Response(body, { status })) as unknown as typeof fetch;
    const again = await bootShell({ kv: mem, fetch: foreign, baseUrl: "http://api.test" });
    expect(await again.session.refresh()).toBe(false);
    expect(again.session.getState().status).toBe("signedIn");
    expect((await loadContact(again.kv, id))?.name).toBe("Zawadi");
  });
});

describe("pxforget: alerts set for the last person", () => {
  it("the app's own session store clears the phone's alerts", async () => {
    const clear = vi.mocked(notifications.clearAlerts).mockClear();
    const { shell } = await signIn(memoryKv());
    await shell.session.signOut();
    expect(clear).toHaveBeenCalledTimes(1);
  });

  const os = Platform.OS;
  afterEach(() => { Platform.OS = os; });
  it("each home-safe alert is cancelled by its own ID on a phone, and one that will not go is tried again", async () => {
    const mem = memoryKv();
    const { shell, api, id } = await signIn(mem);
    await use(shell.kv, id);
    Platform.OS = "ios";
    const cancel = vi.mocked(Notifications.cancelScheduledNotificationAsync);
    cancel.mockReset().mockRejectedValueOnce(new Error("busy")).mockResolvedValue(undefined);
    await shell.session.signOut();
    const ids = () => cancel.mock.calls.map(([x]) => x).join(" ");
    expect(ids()).toContain(PLAN);
    expect(ids()).toContain(PLAN2);
    expect(mem.data[nightKeys.index(id)]).toBeDefined(); // kept, to find them again
    cancel.mockClear();
    await start(mem, api);
    expect(ids()).toContain(PLAN);
    expect(left(mem.data)).toEqual([]);
  });
});

vi.mock("../notifications", { spy: true });
vi.mock("expo-notifications", () => ({
  cancelScheduledNotificationAsync: vi.fn(async () => undefined),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => undefined),
  dismissAllNotificationsAsync: vi.fn(async () => undefined),
  unregisterForNotificationsAsync: vi.fn(async () => undefined),
}));
