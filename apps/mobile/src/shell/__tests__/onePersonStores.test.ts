/**
 * What the app keeps outside its pages belongs to one person too. The first part is a list of everything the code keeps
 * in memory: something new is not on it, so the test stops until someone has said whether it goes with the person.
 */
import { act, renderHook } from "@testing-library/react";
import type { Client } from "@tonightly/contracts";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { notForMe, useNotForMe } from "@/src/features/explore/hub/notForMe";
import { saveStore } from "@/src/features/explore/hub/saves";
import { homeSafeRefusal, planClosed } from "@/src/features/night/data/homeSafeTell";
import { choose, useLost, wantedNow } from "@/src/features/me/data/choices";
import { note, sentFor } from "@/src/features/night/data/nightSends";
import { checkTerms, sendTerms } from "@/src/features/onboarding/terms";
import { rememberRow, tappedRow } from "@/src/features/party/ui/shared";
import { closeBookingSheet, openBookingSheet, useBookingSnap } from "@/src/features/plan/booking/item";
import { reduceMotionOn, resetAppearance, setReduceMotion, setThemeChoice, themeChoice } from "@/src/features/settings/appearance";
import { makeClient } from "../api";
import { memoryKv } from "../kv.web";
import { asOneAccount } from "../oneAccount";
import { SessionStore } from "../session";
import { fakeApi } from "./fakeApi";

const ROOT = join(__dirname, "../../..");
const files = ["src", "app"].flatMap((dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|(^|[\\/])(dev|maestro|fixture)[\\/]/.test(f))
    .map((f) => ({ file: relative(ROOT, join(ROOT, dir, f)), text: readFileSync(join(ROOT, dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "") })),
);

const GOES = "goes";
const LISTENERS = "who to tell, not what";
const FIXED = "a fixed list";
const PHONE = "about the phone";
const COUNT = "a number only";
const BUILD = "read once from the build";
/**
 * Everything kept in memory outside a page. "goes": thrown away when the person leaves, with `forgetWithPerson` in the
 * same file. Anything else says why it may stay. A new line here is a decision: when in doubt, it goes.
 */
const KEPT: Record<string, string> = {
  "src/features/ask/anywhere/shared/links.ts: NOT_AN_ACCOUNT": FIXED,
  "src/features/ask/AskScreen.tsx: NOT_THEIRS": FIXED,
  "src/features/ask/model/liveTilly.ts: EVENT_TYPES": FIXED,
  "src/features/ask/poster/pick.ts: picker": PHONE,
  "src/features/ask/voice/recorder.ts: audio": PHONE,
  "src/features/explore/components/CardPhoto.tsx: held": "which card was touched last, for one movement",
  "src/features/explore/components/CardPhoto.tsx: listeners": LISTENERS,
  "src/features/explore/hub/location.ts: listeners": LISTENERS,
  "src/features/explore/hub/notForMe.ts: hidden": GOES,
  "src/features/explore/hub/notForMe.ts: listeners": LISTENERS,
  "src/features/explore/hub/notForMe.ts: person": "whose the hidden cards are",
  "src/features/explore/hub/saves.ts: saveStore": GOES,
  "src/features/explore/hub/saves.ts: savedListeners": LISTENERS,
  "src/features/explore/hub/saves.ts: unsavedListeners": LISTENERS,
  "src/features/explore/hub/useHub.ts: sources": "the app's client, and the routes this API does not have",
  "src/features/explore/saveLink/SaveLinkScreen.tsx: NOT_THEIRS": FIXED,
  "src/features/me/data/choices.ts: NO_ANSWER": FIXED,
  "src/features/onboarding/leftOnPhone.ts: trying": "when the retry of the phone's own saves ends; it holds nothing about anyone",
  "src/features/me/data/choices.ts: last": COUNT,
  "src/features/me/data/choices.ts: left": COUNT,
  "src/features/me/data/choices.ts: listeners": LISTENERS,
  "src/features/me/data/choices.ts: lost": GOES,
  "src/features/me/data/choices.ts: pages": LISTENERS,
  "src/features/me/data/choices.ts: queues": GOES,
  "src/features/me/data/choices.ts: taken": COUNT,
  "src/features/me/data/choices.ts: takenNo": GOES,
  "src/features/me/data/choices.ts: tries": GOES,
  "src/features/me/data/choices.ts: unsureNo": GOES,
  "src/features/me/data/choices.ts: wanted": GOES,
  "src/features/me/data/choices.ts: yesOut": GOES,
  "src/features/me/data/client.ts: FORGETS": FIXED,
  "src/features/me/data/client.ts: REMOVES": FIXED,
  "src/features/me/data/memory.ts: emptied": COUNT,
  "src/features/me/data/memory.ts: pages": LISTENERS,
  "src/features/me/data/memory.ts: removals": COUNT,
  "src/features/me/data/memory.ts: loads": GOES,
  "src/features/me/data/names.ts: cache": GOES,
  "src/features/me/data/names.ts: inFlight": GOES,
  "src/features/me/data/names.ts: listeners": LISTENERS,
  "src/features/me/data/names.ts: version": COUNT,
  "src/features/me/data/tapped.ts: people": GOES,
  "src/features/me/data/tapped.ts: takes": GOES,
  "src/features/night/data/homeAlerts.ts: byDevice": GOES,
  "src/features/night/data/homeSafeTell.ts: inFlight": GOES,
  "src/features/night/data/homeSafeTell.ts: refused": GOES,
  "src/features/night/data/homeSafeTell.ts: tells": GOES,
  "src/features/night/data/homeSafeTell.ts: listeners": LISTENERS,
  "src/features/night/data/homeSafeTell.ts: settled": LISTENERS,
  "src/features/night/data/homeSafeTell.ts: unseen": LISTENERS,
  "src/features/night/data/homeSafeTell.ts: started": GOES,
  "src/features/night/data/nightSends.ts: sent": GOES,
  "src/features/night/data/nightSends.ts: listeners": LISTENERS,
  "src/features/night/data/nightSends.ts: forgotten": COUNT,
  "src/features/night/data/notTold.ts: current": "kept for the person who was signed out, by its own rules (notTold.test.tsx)",
  "src/features/night/data/notTold.ts: store": PHONE,
  "src/features/night/data/notTold.ts: unread": PHONE,
  "src/features/night/data/notTold.ts: endedFor": "whose the note is",
  "src/features/night/data/notTold.ts: writing": "the order of writes",
  "src/features/night/data/notTold.ts: listeners": LISTENERS,
  "src/features/night/data/ports.tsx: liveByClient": GOES,
  "src/features/night/data/squareUp.ts: seq": COUNT,
  "src/features/night/data/unsaved.ts: held": GOES,
  "src/features/night/data/unsaved.ts: asked": COUNT,
  "src/features/night/data/unsaved.ts: pages": LISTENERS,
  "src/features/night/screens/SquareUp.tsx: itemSeq": COUNT,
  "src/features/onboarding/terms.ts: asking": GOES,
  "src/features/onboarding/terms.ts: checks": GOES,
  "src/features/onboarding/terms.ts: later": GOES,
  "src/features/onboarding/terms.ts: sending": GOES,
  "src/features/onboarding/terms.ts: ticked": GOES,
  "src/features/onboarding/terms.ts: watchers": LISTENERS,
  "src/features/party/index.tsx: NewPartyScreen": FIXED,
  "src/features/party/index.tsx: PartyScreen": FIXED,
  "src/features/party/index.tsx: PartiesScreen": FIXED,
  "src/features/party/ui/shared.tsx: tapped": GOES,
  "src/features/place/Vibes.tsx: LABEL": FIXED,
  "src/features/place/sheets.tsx: OPEN": FIXED,
  "src/features/plan/booking/item.ts: snap": GOES,
  "src/features/plan/booking/item.ts: hosts": "which page draws the sheet",
  "src/features/plan/booking/item.ts: subs": LISTENERS,
  "src/features/plan/booking/logic.ts: QUEUED_TEXT": FIXED,
  "src/features/plan/data/booking.ts: n": COUNT,
  "src/features/plan/data/bookingPort.tsx: dev": BUILD,
  "src/features/plan/data/bookingPort.tsx: shared": GOES,
  "src/features/plan/data/justBooked.ts: fresh": GOES,
  "src/features/plan/data/outbox.ts: chains": "the order of writes",
  "src/features/plan/data/told.ts: told": GOES,
  "src/features/plan/data/told.ts: tries": GOES,
  "src/features/plan/data/told.ts: lastTry": COUNT,
  "src/features/plan/data/told.ts: left": COUNT,
  "src/features/plan/data/told.ts: lines": COUNT,
  "src/features/plan/data/told.ts: listeners": LISTENERS,
  "src/features/plan/data/told.ts: readers": LISTENERS,
  "src/features/plan/data/usePlan.ts: memory": GOES,
  "src/features/plan/data/usePlan.ts: copyAt": GOES,
  "src/features/plan/data/usePlan.ts: savedAt": GOES,
  "src/features/plan/data/usePlan.ts: goneAt": GOES,
  "src/features/plan/data/usePlan.ts: order": COUNT,
  "src/features/plan/logic/invite.ts: WEB_URL": BUILD,
  "src/features/plan/ui/sharedTitle.tsx: tapped": GOES,
  "src/features/search/SearchScreen.tsx: NO_PAGES": FIXED,
  "src/features/settings/appearance.ts: theme": PHONE,
  "src/features/settings/appearance.ts: reduce": PHONE,
  "src/features/settings/appearance.ts: loaded": PHONE,
  "src/features/settings/appearance.ts: listeners": LISTENERS,
  "src/features/settings/lowData.ts: value": PHONE,
  "src/features/settings/lowData.ts: loaded": PHONE,
  "src/features/settings/lowData.ts: listeners": LISTENERS,
  "src/features/suggest/afterSave/AfterSaveHost.tsx: active": "the toast on screen; its host starts afresh for each person",
  "src/features/takes/model.ts: VIBE_LABEL": FIXED,
  "src/features/tonight/TonightScreen.tsx: LIVE": FIXED,
  "src/shell/Gate.tsx: OPEN_WITHOUT_NAME": FIXED,
  "src/shell/Gate.tsx: OPEN_WITHOUT_TERMS": FIXED,
  "src/shell/TabsLayout.tsx: OWN_SCROLL_TABS": FIXED,
  "src/shell/arrival.ts: noted": "a link that opened the app, before anyone is known",
  "src/shell/arrival.ts: listeners": LISTENERS,
  "src/shell/arrival.ts: handler": PHONE,
  "src/shell/arrival.ts: SIGN_UP_SCREENS": FIXED,
  "src/shell/coldOpen.ts: hidden": PHONE,
  "src/shell/config.ts: API_URL": BUILD,
  "src/shell/config.ts: PRIVACY_URL": BUILD,
  "src/shell/config.ts: TERMS_URL": BUILD,
  "src/shell/config.ts: MISSING_RELEASE_SETTINGS": BUILD,
  "src/shell/config.ts: STAGING_SIGN_IN": BUILD,
  "src/shell/kv.web.ts: mem": "the phone's store itself: phoneKeys.ts says what goes",
  "src/shell/onePerson.tsx: OWN_WAY": FIXED,
  "src/shell/personMemory.ts: clears": "what to throw away, not what is kept",
  "src/shell/push.ts: ends": COUNT,
  "src/shell/push.ts: line": "the order of calls",
  "src/shell/turns.ts: lines": "the order of writes",
  "src/ui/Steady.tsx: above": "where the buttons above every page stand; it empties as they go",
  "src/ui/Steady.tsx: lastPress": "where the last pressed button stood on the screen, for a second; not what it was",
  "src/ui/Steady.tsx: down": "where the button under the finger stands; it empties with the press",
};

/** Values at the top of a file that can change while the app runs: a `let`, a collection, or whatever a function made. */
function stores(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/^(?:export )?(let|var|const) (\w+)(?:: [^=\n]*(?:=>[^=\n]*)*)? = (.*)$/gm)) {
    const [, kind, name, value] = m as unknown as [string, string, string, string];
    const made = /^new (?!RegExp|Date|Intl)/.test(value) || /^(\[\]|\{\})/.test(value) || (/^[a-z]\w*(<[^(]*>)?\(/.test(value) && !/^(createContext|lazy|require|memo|forwardRef|perPerson)\b/.test(value));
    if (kind !== "const" || made) out.push(name);
  }
  return out;
}

describe("everything kept in memory", () => {
  it("is on the list, with what happens to it when the person leaves", () => {
    const found = files.flatMap(({ file, text }) => stores(text).map((n) => `${file}: ${n}`));
    expect(found.sort()).toEqual(Object.keys(KEPT).sort());
  });

  it("goes with the person when the list says so", () => {
    const missing = Object.entries(KEPT).filter(([k, v]) => v === GOES && !files.find((f) => f.file === k.split(": ")[0])?.text.includes("forgetWithPerson(")).map(([k]) => k);
    expect(missing).toEqual([]);
  });

  it("the check sees a new one", () => {
    expect(stores("let last = null;\nexport const seen = new Map<string, number>();\nconst port = localThing();\nconst list: string[] = [];\nconst N = 4;\nconst f = (x) => x;")).toEqual(["last", "seen", "port", "list"]);
  });
});

it("every navigator draws its pages for one person at a time", () => {
  const bare = files.flatMap(({ file, text }) => [...text.matchAll(/<(Stack|Tabs|Drawer|Slot|NativeTabs|TopTabs)(?=[\s/>])(?!\s+screenLayout=\{onePersonPage\})/g)].map((m) => `${file}: ${m[1]}`));
  expect(bare).toEqual([]);
});

/** A phone with one person signed in. */
async function signedIn() {
  const api = fakeApi({ firstName: "Amani" });
  const deps = { deviceId: "device-abc-123", fetch: api.fetch, baseUrl: "http://api.test" };
  const session = new SessionStore({ kv: memoryKv(), deviceId: deps.deviceId, platform: "ios", makeClient: (t) => makeClient(t, deps) });
  await session.restore();
  const enter = async () => {
    await session.startPhone(api.phone);
    await session.verifyPhone(api.phone, "123456");
    return session.accountId()!;
  };
  const me = await enter();
  return { api, session, me, enter };
}

const PLAN = "aaaaaaaa-bbbb-4ccc-8ddd-000000000001";
const PLACE = "aaaaaaaa-bbbb-4ccc-8ddd-000000000002";
const sendTermsTick = (me: string, call: () => Promise<unknown>) =>
  sendTerms({ call } as unknown as Client, memoryKv(), me, { version: "TOU-1", acceptedAt: "2026-12-24T10:00:00.000Z" });
/** The question whether there is a record of the terms: the same promise for as long as it is kept. */
const askTermsRecord = (me: string) => checkTerms({ call: () => new Promise(() => {}) } as unknown as Client, memoryKv(), me);
let question: Promise<void>;
const STORES: Array<[string, (me: string) => unknown, (me: string) => boolean]> = [
  ["the party opened last", (me) => rememberRow(me, { planId: PLAN } as never), (me) => tappedRow(me, PLAN) !== null],
  ["the booking sheet", () => act(() => openBookingSheet({} as never)), () => renderHook(() => useBookingSnap()).result.current.item !== null],
  ["cards that were hidden", () => act(() => notForMe.hide(`p:${PLACE}`)), () => renderHook(() => useNotForMe(`p:${PLACE}`)).result.current],
  ["what was sent from a night", (me) => note(`${me}:${PLAN}`, { hereError: "made up" }), (me) => sentFor(`${me}:${PLAN}`).hereError !== null],
  ["why an \"I'm home\" was refused", (me) => planClosed(memoryKv(), me, PLAN), (me) => homeSafeRefusal(me, PLAN) !== null],
  // A send that never answers holds its place; once it is thrown away, the account's next send goes out.
  ["a send of the terms tick under way", (me) => void sendTermsTick(me, () => new Promise(() => {})), (me) => {
    let asked = false;
    void sendTermsTick(me, async () => { asked = true; });
    return !asked;
  }],
  ["the question about the terms", (me) => void (question = askTermsRecord(me)), (me) => askTermsRecord(me) === question],
  // A choice that never gets its answer, and one that was refused and not read yet.
  ["a privacy choice on its way", () => act(() => void choose({ about: "profile", field: "takes", value: "only_me", what: "who sees your Takes", run: () => new Promise<never>(() => {}) })), () => wantedNow("profile", "takes") !== undefined],
  ["the line of a refused choice", () => act(async () => void (await choose({ about: "profile", field: "plans", value: "only_me", what: "who sees your plans", queue: "alone", run: async () => { throw new Error("made up"); } }))), () => renderHook(() => useLost()).result.current.length > 0],
  ["the hearts", (me) => saveStore.load({ call: async () => ({ saves: [{ id: "s1", placeId: PLACE }] }) } as unknown as Client, me), () => saveStore.isSaved({ placeId: PLACE })],
];

describe("when a person leaves", () => {
  beforeEach(() => act(() => {
    closeBookingSheet();
    saveStore.reset();
  }));

  it.each(STORES)("%s goes, however the session ended", async (_what, fill, there) => {
    const { api, session, me, enter } = await signedIn();
    await fill(me);
    expect(there(me)).toBe(true);
    await act(async () => session.signOut());
    expect(there(me)).toBe(false);
    await enter();
    await fill(me);
    expect(there(me)).toBe(true);
    api.endAll();
    await act(async () => { await session.refresh(); });
    expect(session.getState().status).toBe("signedOut");
    expect(there(me)).toBe(false);
  });

  it("what belongs to the phone stays", async () => {
    const { session } = await signedIn();
    const kv = memoryKv();
    await setThemeChoice("dark", kv);
    await setReduceMotion(true, kv);
    await session.signOut();
    expect([themeChoice(), reduceMotionOn()]).toEqual(["dark", true]);
    resetAppearance();
  });

  it("a late list of one person's hearts leaves the next person's alone", async () => {
    let fail = () => {};
    const slow = { call: () => new Promise((_r, no) => (fail = () => no(new Error("late")))) } as unknown as Client;
    const quick = { call: async () => ({ saves: [{ id: "s2", placeId: PLACE }] }) } as unknown as Client;
    const first = saveStore.load(slow, "ann");
    await saveStore.load(quick, "ben");
    fail();
    await first;
    expect(saveStore.isSaved({ placeId: PLACE })).toBe(true);
    // Still known as Ben's: asking again for him reads nothing new.
    await saveStore.load({ call: async () => ({ saves: [] }) } as unknown as Client, "ben");
    expect(saveStore.isSaved({ placeId: PLACE })).toBe(true);
  });
});

describe("an answer on its way", () => {
  const ask = (session: SessionStore) => {
    let arrive = () => {};
    const gate = new Promise<void>((r) => (arrive = r));
    let sent = () => {};
    const out = new Promise<void>((r) => (sent = r));
    const answer = asOneAccount(session, async () => {
      sent();
      await gate;
      return "the answer";
    }).catch((e: { status?: number }) => e.status);
    return { answer, arrive, out };
  };

  it("is dropped once the person has left", async () => {
    const { session } = await signedIn();
    const q = ask(session);
    await q.out;
    await session.signOut();
    q.arrive();
    expect(await q.answer).toBe(401);
  });

  it("is dropped when someone else is signed in by then", async () => {
    const { api, session, enter } = await signedIn();
    const q = ask(session);
    await q.out;
    await session.signOut();
    api.nextPerson();
    await enter();
    q.arrive();
    expect(await q.answer).toBe(401);
  });

  it("arrives for the person who asked, and for a visitor who signs in meanwhile", async () => {
    const { session, enter } = await signedIn();
    const q = ask(session);
    await q.out;
    q.arrive();
    expect(await q.answer).toBe("the answer");
    await session.signOut();
    const v = ask(session);
    await v.out;
    await enter();
    v.arrive();
    expect(await v.answer).toBe("the answer");
  });
});
