// @vitest-environment jsdom
/**
 * Every sentence of the open party page, held against the facts, in every state the server can give.
 *
 * The states are not listed by hand: everything is crossed with everything, and what cannot be is left out with a
 * reason (`impossible`). What the server answers comes from its own code (apps/api/src/modules/parties/read.ts), with a
 * stand-in for the database. The page is then opened, and each sentence on it needs a rule in RULES that holds. A new
 * sentence has no rule, so it turns this test red until somebody says when it is true.
 *
 * PARTY_TABLE=<file> writes the whole table there. All people and addresses are made up.
 */
import { writeFileSync } from "node:fs";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { linkOn, partyStatus, partyView, preview, seesDetails, type PartyRow, type RsvpRow } from "../../../../../api/src/modules/parties/read";
import { _resetApiForTests } from "../../_lib/api";
import { _resetStoreForTests, clearSession, saveSession } from "../../_lib/store";
import { GuestParty } from "../_components/GuestParty";
import { PartyGone } from "../_components/PartyGone";
import type { PartyView } from "../_lib/guest";
import { TRUSTED_MS } from "../_lib/party-watch";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PLAN = "0b8f2b5e-3c1d-4a2b-9c8d-7e6f5a4b3c2d";
const CODE = "PARTY7AB";
const HOME = "12 Fixture Court";
const NOW = new Date("2029-12-30T09:00:00Z");

// ---- what is crossed ----

const DIMS = {
  who: ["host", "host, Plansy only", "on the link", "Plansy only", "signed out", "never answered"],
  answer: ["none", "going", "maybe", "can't"],
  /** For a host: somebody else is waiting, or nobody is. Blocked: by the host, or the host by them. */
  standing: ["waiting", "let in", "told no", "blocked"],
  party: ["open", "closed", "full", "begun", "called off", "over"],
  link: ["on", "off"],
  approval: ["asked", "not asked", "switched off", "switched on"],
  address: ["given", "none yet"],
  reading: ["fresh", "none for a minute"],
  /** The page was open before things became so, or was opened after. */
  opened: ["before", "after"],
} as const;
type Dim = keyof typeof DIMS;
type State = { [K in Dim]: (typeof DIMS)[K][number] };
const KEYS = Object.keys(DIMS) as Dim[];
const every = KEYS.reduce<Partial<State>[]>((all, k) => all.flatMap((s) => DIMS[k].map((v) => ({ ...s, [k]: v }))), [{}]) as State[];

const isHost = (s: State) => s.who.startsWith("host");
const asks = (s: State) => s.approval === "asked" || s.approval === "switched on";
const reads = (s: State) => isHost(s) || s.who === "on the link" || s.who === "signed out";

/** Why a state cannot be, or says the same as another one. Null: the server can give it. */
function impossible(s: State): string | null {
  if (isHost(s) || s.who === "never answered") {
    if (s.answer !== "none") return "the host, and who never answered, have no answer";
    if (s.standing === "told no" || (isHost(s) && s.standing === "blocked")) return "no answer, so no standing";
    if (s.who === "never answered" && s.standing !== "waiting" && s.standing !== "blocked") return "no answer, so no standing";
  } else if (s.answer === "none") {
    if (s.who === "signed out") return "signed out after an answer: there is one";
    if (s.standing !== "waiting" && s.standing !== "blocked") return "no answer, so no standing";
  }
  if (s.standing === "waiting" && s.approval === "not asked" && (isHost(s) || s.answer !== "none")) return "nobody waits where approval was never asked";
  if (s.opened === "before" && !reads(s)) return "the page of somebody who is not signed in does not read again";
  if (s.reading !== "fresh" && !(reads(s) && !(s.who === "signed out" && s.opened === "after"))) return "nothing is read, so nothing grows old";
  if (s.who === "host, Plansy only" && s.opened === "after" && !opens(s) && s.reading !== "fresh") return "nothing is read, so nothing grows old";
  if (s.standing === "blocked" && s.who === "signed out" && s.opened === "before") return "the page of somebody who is blocked has nothing to sign out with";
  if (s.standing === "blocked" && s.who === "on the link" && s.opened === "after" && s.reading !== "fresh") return "the server gives nothing, so nothing grows old";
  if (s.who === "on the link" && s.answer === "none" && !opens(s) && s.reading !== "fresh") return "the server gives nothing, so nothing grows old";
  return null;
}
/** The link opens for somebody new. */
const opens = (s: State) => s.link === "on" && s.party !== "called off" && s.party !== "over";

// ---- the server: its own code, with a stand-in for the database ----

const row = (s: State): PartyRow => {
  const over = s.party === "over";
  const begun = s.party === "begun";
  const day = over ? "2029-12-29" : begun ? "2029-12-30" : "2030-01-05";
  return {
    id: PLAN, title: "Garden party", status: s.party === "called off" ? "cancelled" : "gathering", linkCode: CODE,
    settings: { anyone_with_link: s.link === "on", approval_needed: asks(s) }, stateVersion: 1, planDate: day,
    wStart: new Date(`${day}T${begun ? "07" : "16"}:00:00Z`), wEnd: new Date(`${day}T20:00:00Z`), cityId: null, timeZone: "Africa/Nairobi", areaId: null,
    areaName: "Kilimani", organiserId: "u-host", hostFirstName: "Amani", type: "birthday", cover: null, plusOnesAllowed: 1,
    maxGuests: s.party === "full" ? 3 : 20, rsvpDeadline: new Date(s.party === "closed" || begun || over ? "2029-12-28T09:00:00Z" : "2030-01-04T09:00:00Z"),
    questions: ["Any food we should know about?"], adultsOnly: true, showGuestList: true, placeId: null, placeName: null, placeAreaName: null,
    goingCount: 3, now: NOW,
  };
};
const rsvpOf = (s: State): RsvpRow | null => (s.answer === "none" ? null : {
  userId: "u-guest", answer: s.answer === "can't" ? "cant" : s.answer, accepted: s.standing === "let in" || s.standing === "blocked", declined: s.standing === "told no",
  answers: {}, plusOnes: 0, confirmed18PlusAt: null, updatedAt: NOW,
});
/** Each question of read.ts to the database, by its words. One that is not known here fails. */
function database(s: State) {
  const p = row(s);
  const r = isHost(s) ? null : rsvpOf(s);
  const blocked = s.standing === "blocked";
  const getsAddress = isHost(s) || (p.status !== "cancelled" && !blocked && !!r?.accepted && !r.declined && r.answer !== "cant"); // private.party_address_for
  const tx = async (q: TemplateStringsArray) => {
    const sql = q.join("?");
    if (sql === "(u.deleted_at is null or u.deleted_at > now())") return []; // stillHere: a part of the questions below
    if (sql.includes("join public.party_details")) return [p];
    if (sql.includes("from public.plan_members")) return isHost(s) ? [{}] : [];
    if (sql.includes("party_address_for")) return [{ address: s.address === "given" && getsAddress ? HOME : null }];
    if (sql.includes("as maybe")) return [{ going: 2, maybe: 0, cant: 0, waiting: s.standing === "waiting" ? 1 : 0, plusOnes: 1 }];
    if (sql.includes("select u.first_name")) return [{ firstName: "Zawadi" }, { firstName: "Otieno" }];
    if (sql.includes("from public.party_rsvps where")) return r ? [r] : [];
    if (sql.includes("is_blocked_between")) return [{ blocked }];
    throw new Error(`Not known here: ${sql}`);
  };
  return tx as unknown as Parameters<typeof partyView>[0];
}
type Answer = { status: number; body: unknown };
const GONE: Answer = { status: 404, body: { error: { code: "not_found", message: "This link has expired." } } };
type Server = { preview: PartyView["party"] | null; withLink: Answer; byId: Answer; list: unknown[] };
async function serverIn(s: State): Promise<Server> {
  const p = row(s);
  const view = (linkCode?: string) => partyView(database(s), PLAN, isHost(s) ? "u-host" : "u-guest", { linkCode }).then((body) => ({ status: 200, body }), () => GONE);
  const inList = isHost(s) || (s.answer !== "none" && s.standing !== "told no" && s.standing !== "blocked"); // listMyParties in routes.ts
  return {
    preview: linkOn(p) && partyStatus(p) === "open" ? preview(p) : null, // partyPreview in routes.ts
    withLink: await view(CODE),
    byId: await view(),
    list: inList ? [{ planId: PLAN, title: p.title, planDate: p.planDate, window: { start: p.wStart.toISOString(), end: p.wEnd.toISOString() }, status: partyStatus(p), role: isHost(s) ? "host" : "guest", answer: null }] : [],
  };
}
/** The same person, before the host changed anything. */
const beforeOf = (s: State): State => ({ ...s, standing: s.standing === "blocked" ? "let in" : s.standing, party: "open", link: "on", address: "given", approval: s.approval === "switched off" ? "asked" : s.approval === "switched on" ? "not asked" : s.approval });

// ---- the page ----

let server: Server;
let offline = false;
let asked = 0;
let box: HTMLElement;
const settle = () => act(async () => { for (let i = 0; i < 6; i++) { await vi.advanceTimersByTimeAsync(0); await new Promise((r) => setImmediate(r)); } });
/** Until the page is so, however long a file takes to load on a busy computer. */
async function until(is: () => boolean) {
  const end = performance.now() + 15_000;
  while (!is()) {
    if (performance.now() > end) throw new Error(`Still not so: ${is}\n${box.textContent}`);
    await settle();
  }
}
const pass = async (ms: number) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); await settle(); };
const button = (name: string) => [...box.querySelectorAll("button")].find((b) => b.textContent === name);
const click = async (name: string) => { await act(async () => button(name)!.click()); await settle(); };
const session = (id: string, firstName: string) => ({
  accessToken: `access-${id}`, refreshToken: `refresh-${id}`, expiresAt: new Date(NOW.getTime() + 86_400_000).toISOString(),
  sessionEndsAt: new Date(NOW.getTime() + 7 * 86_400_000).toISOString(), user: { id, kind: "guest", firstName },
}) as never;

const BLOCK = "p,h1,h2,h3,li,button,a,label,span,div,section,header,main";
function sentences(): string[] {
  const parts = new Map<Element, string>();
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const at = walk.currentNode.parentElement!.closest(BLOCK)!;
    parts.set(at, (parts.get(at) ?? "") + walk.currentNode.textContent);
  }
  return [...parts.values()].flatMap((t) => t.split(/(?<=[.?!])\s+/)).map((t) => t.trim()).filter((t) => t.length > 1);
}

/** The page as this person has it in this state, and what a tap on it opens. */
async function pageIn(s: State): Promise<string[][]> {
  const then = await serverIn(s);
  server = s.opened === "before" ? await serverIn(beforeOf(s)) : then;
  offline = false;
  asked = 0;
  vi.setSystemTime(NOW);
  localStorage.clear();
  _resetApiForTests();
  _resetStoreForTests();
  clearSession();
  const onLink = s.who === "host" || s.who === "on the link" || (s.who === "signed out" && s.opened === "before");
  if (onLink) saveSession(isHost(s) ? session("u-host", "Amani") : session("u-guest", "Imani"));
  if (s.who.endsWith("Plansy only")) localStorage.setItem("tn.session.v1", JSON.stringify(isHost(s) ? session("u-host", "Amani") : session("u-guest", "Imani")));
  box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const seen: string[][] = [];
  try {
    const first = server.preview;
    await act(async () => root.render(first ? <GuestParty code={CODE} preview={first} /> : <PartyGone />));
    await settle();
    if (first && s.who.endsWith("Plansy only")) await until(() => asked > 0);
    if (!first && onLink) {
      await until(() => /Your parties|expired/.test(box.textContent!));
      seen.push(sentences());
      if (button("Open")) await click("Open");
    }
    await until(() => !/Opening/.test(box.innerHTML));
    if (isHost(s) && first) await until(() => /You're the host|called off/.test(box.textContent!));
    if (s.opened === "before") {
      server = then;
      await pass(10_000);
    }
    if (s.reading !== "fresh") {
      offline = true;
      await pass(TRUSTED_MS + 1000);
    }
    if (s.who === "signed out" && s.opened === "before") await click("Sign out");
    seen.push(sentences());
    for (const more of ["I already RSVP'd", "I'm already in this party", "Change my answer"]) {
      if (!button(more)) continue;
      await click(more);
      if (more === "Change my answer") await click("Going");
      seen.push(sentences());
    }
    return seen;
  } finally {
    await act(async () => root.unmount());
    box.remove();
  }
}

// ---- when each sentence is true ----

/** What is so, whatever the page thinks. Not taken from what the server sent. */
function facts(s: State) {
  const live = s.party !== "called off" && s.party !== "over";
  const taking = live && s.party !== "closed" && s.party !== "begun";
  const known = s.who === "host" || s.who === "host, Plansy only" ? opens(s) || s.opened === "before" || s.who === "host" : s.who === "on the link";
  const host = isHost(s) && known;
  /** The server knows who this is, and gives them nothing of the party. */
  const blocked = known && s.standing === "blocked";
  const guest = !isHost(s) && known && !blocked && s.answer !== "none";
  const newcomer = taking && s.link === "on" && s.party !== "full";
  const coming = guest && seesDetails(rsvpOf(s)); // the server's own rule for who gets the address
  const fresh = s.reading === "fresh";
  return {
    s, live, taking, known, host, guest, newcomer, fresh, coming, blocked,
    over: s.party === "over", off: s.party === "called off", full: s.party === "full",
    waiting: s.standing === "waiting" && (host || guest),
    cant: guest && s.answer === "can't" && s.standing !== "told no",
    toldNo: guest && s.standing === "told no",
    canAnswer: taking && (host || (guest ? s.standing !== "told no" : newcomer)),
    seesAddress: coming && fresh && s.address === "given" && s.party !== "called off",
  };
}
type Facts = ReturnType<typeof facts>;
const always = () => true;
const RULES: [string | RegExp, (f: Facts) => boolean][] = [
  // The top.
  ["Your party", (f) => f.host],
  ["Amani invited you to", (f) => !f.host],
  ["Garden party", always],
  ["Garden party (called off)", (f) => f.off],
  ["Sat 5 Jan · 7 – 11pm", (f) => !f.over && f.s.party !== "begun"],
  ["Sun 30 Dec · 10am – 11pm", (f) => f.s.party === "begun"],
  ["Sat 29 Dec · 7 – 11pm", (f) => f.over],
  ["3 people going", (f) => f.live],
  [/^RSVP by Fri 4 Jan/, (f) => f.canAnswer],
  ["Plus-one welcome", (f) => f.canAnswer],
  // Who gets the address.
  ["The address is only for guests Amani lets in.", (f) => !f.over && !f.off && asks(f.s)],
  // Waiting, and approval is not asked any more: the host lets them in, or their next answer does (rsvpParty in routes.ts).
  ["The address is only for guests on the list.", (f) => f.guest && f.live && !asks(f.s) && f.waiting],
  // With approval off, the server lets a new guest in by itself (rsvpParty in routes.ts), whoever still waits.
  ["The address is only for guests you let in.", (f) => f.host && f.live && asks(f.s)],
  ["The address is only for guests who answer Going or Maybe.", (f) => f.live && !asks(f.s) && (f.host || !f.waiting)],
  ["Amani hasn't added the address yet.", (f) => f.coming && f.live && f.fresh && f.s.address === "none yet"],
  ["It shows here when they do.", (f) => f.coming && f.live && f.fresh && f.s.address === "none yet"],
  [HOME, (f) => f.seesAddress],
  [/^(The address|Only for guests on the list\.|Please don't share it\.)$/, (f) => f.seesAddress],
  [/^(Add to calendar|Your calendar won't change if the party does\.|This page will\.)$/, (f) => f.seesAddress && f.live],
  ["Who's going", (f) => f.coming && f.fresh && f.live],
  ["Who was going", (f) => f.coming && f.fresh && f.over],
  ["Zawadi, Otieno", (f) => f.coming && f.fresh && !f.off],
  // Called off, over, closed, full.
  [/^(This party is called off|New guests can't open it any more\.)$/, (f) => f.host && f.off],
  [/^(Amani called this party off|It isn't happening, so please don't travel\.|Questions\?|Ask Amani\.)$/, (f) => !f.host && f.off],
  ["This party is over", (f) => f.over],
  ["Guests can't answer any more.", (f) => f.host && f.over],
  [/^RSVPs are closed\.?$/, (f) => f.live && !f.taking],
  [/^This party is full\.?$/, (f) => f.full],
  ["Ask Amani if there's still room.", (f) => f.live && (f.full || !f.taking)],
  // The host.
  ["You're the host", (f) => f.host],
  ["3 going", (f) => f.host && f.live && !f.waiting],
  ["3 going, 1 waiting for you", (f) => f.host && f.live && f.waiting],
  ["Guests answer on this page, from the link you share.", (f) => f.host && f.newcomer],
  [/^(Your link is off\.|New guests can't open it\.)$/, (f) => f.host && f.live && f.s.link === "off"],
  ["New guests can't answer on this page.", (f) => f.host && f.full && f.s.link === "on"],
  // The guest's own answer.
  [/^(Are you coming\?|Your answer|Send RSVP|Bringing anyone\?|Just me|Me \+ 1|Can't go|Cancel)$/, (f) => f.canAnswer && !f.host],
  [/^(Any food we should know about\?|Only the host sees this\.|This party is 18\+, bring ID\.|The host may check at the door\.)$/, (f) => f.canAnswer && !f.host],
  ["Going", (f) => f.canAnswer || (f.guest && f.s.answer === "going" && !f.over)],
  ["Maybe", (f) => f.canAnswer || (f.guest && f.s.answer === "maybe" && !f.over)],
  ["Your RSVP", (f) => f.guest],
  ["Change my answer", (f) => f.guest && f.canAnswer],
  ["Amani has you on the list.", (f) => f.coming && f.live && f.fresh],
  ["Amani had you on the list.", (f) => f.coming && f.over && f.fresh],
  [/^(Amani hasn't let you in yet\.|You'll see it here when they do\.|You can close this page and open the link again later\.)$/, (f) => f.guest && f.waiting && f.live && f.fresh && !f.cant],
  ["There's nothing more to do here.", (f) => f.guest && f.waiting && f.over],
  [/^(You can't make it|Thanks for letting Amani know\.)$/, (f) => f.cant],
  [/^(Not this time|Amani couldn't fit you in for this one\.)$/, (f) => f.toldNo],
  ["We can't find an RSVP from you for this party.", (f) => f.known && !f.host && !f.guest],
  // No answer for a minute.
  [/^(We can't check this right now|Try again)$/, (f) => !f.fresh && f.known],
  ["This page fills in again as soon as we can.", (f) => !f.fresh && f.host],
  ["This page fills in again as soon as we can, with the address if you're on the list and there is one.", (f) => !f.fresh && f.known && !f.host && !f.off],
  ["The day and time above may have changed too.", (f) => !f.fresh && f.live],
  // Signed out.
  [/^(RSVP with your number|So Amani knows who's coming\.)$/, (f) => !f.known && f.newcomer],
  [/^(Already answered\?|I already RSVP'd|I'm already in this party)$/, (f) => !f.known],
  ["Sign in to see your RSVP, and the address if you're on the list and there is one.", (f) => !f.known && !f.off],
  ["Sign in with the number you RSVP'd with to see your RSVP.", (f) => !f.known],
  ["Sign in with the number you RSVP'd with to open your party.", (f) => !f.known],
  [/^Signed in as (Imani|Amani)\.$/, (f) => f.known],
  ["Sign out", (f) => f.known],
  // A link that opens nothing for this person. The same words for every reason, so that they give no hint.
  [/^(This link has expired\.|Ask whoever sent it for a new one\.)$/, (f) => !opens(f.s) || f.blocked],
  [/^(Your parties|Open|We have no party to show for this number\.|Ask the host\.)$/, (f) => f.known],
  // Names of things, and the sign-in form that every link shares.
  [/^(No app needed|Kilimani|Birthday|18\+, bring ID|Host your own party|See what's on in Nairobi|First name|Phone \(for a one-time code\)|Send code|Privacy notice)$/, always],
  [/^(Get reminders for this plan on WhatsApp at this number\?|Only messages about your plans and bookings\.|Reply STOP to end them\.)$/, always],
  [/^(We use your number to sign you in and, if you ask, to send reminders\.|You stay signed in on this browser until 7 days after the plan\.|Under the Kenya Data Protection Act you can see what we hold, fix it or delete it, any time\.)$/, always],
];
const ruleOf = (said: string) => RULES.find(([r]) => (typeof r === "string" ? r === said : r.test(said)));

// ---- the crossing ----

type Row = { state: State; says: string[] };
const table: Row[] = [];
const left = new Map<string, number>();
const known = new Map<string, Promise<string[][]>>();
let opened = 0;

/** States that the page is told the same about, in the same order, are one page. */
async function pageOnce(s: State): Promise<string[][]> {
  const steps = [s.opened === "before" ? await serverIn(beforeOf(s)) : null, await serverIn(s), s.who, s.reading, s.opened];
  const key = JSON.stringify(steps);
  if (!known.has(key)) {
    opened++;
    known.set(key, pageIn(s));
  }
  return known.get(key)!;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  vi.stubEnv("NODE_ENV", "production");
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url, "http://web.test");
    if (offline) throw new TypeError("offline");
    const send = (a: Answer) => Response.json(a.body, { status: a.status });
    if (u.pathname === `/parties/${PLAN}`) {
      asked++;
      return send(u.searchParams.has("linkCode") ? server.withLink : server.byId);
    }
    if (u.pathname === "/parties") return Response.json({ parties: server.list });
    if (u.pathname === "/auth/sign-out") return Response.json({});
    return send({ status: 503, body: { error: { code: "unavailable", message: "No." } } });
  }));
});
afterEach(() => {
  delete (document as { visibilityState?: unknown }).visibilityState;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("every sentence is true in every state the server can give", () => {
  it.each(DIMS.who)("%s", async (who) => {
    const wrong = new Map<string, State[]>();
    for (const s of every.filter((x) => x.who === who)) {
      const why = impossible(s);
      if (why) {
        left.set(why, (left.get(why) ?? 0) + 1);
        continue;
      }
      const f = facts(s);
      const looks = await pageOnce(s);
      const says = [...new Set(looks.flat())];
      table.push({ state: s, says });
      for (const said of says) if (!ruleOf(said)?.[1](f)) wrong.set(said, [...(wrong.get(said) ?? []), s]);
      // And the other way round: a guest who may have the address gets it.
      if (f.seesAddress && !says.includes(HOME)) wrong.set("(the address is missing)", [...(wrong.get("(the address is missing)") ?? []), s]);
    }
    const list = [...wrong].map(([said, at]) => `${ruleOf(said) || said.startsWith("(") ? "Not true" : "No rule"}, ${at.length} states: "${said}"\n    ${boxes(at).slice(0, 4).map(inWords).join("\n    ")}`);
    expect(list.join("\n")).toBe("");
  }, 120_000);
});

// ---- the table, for people ----

type Box = { [K in Dim]: readonly string[] };
/** States as few exact groups: two groups that differ in one thing only become one. */
function boxes(states: State[]): Box[] {
  let all: Box[] = states.map((s) => Object.fromEntries(KEYS.map((k) => [k, [s[k]]])) as unknown as Box);
  for (const k of [...KEYS].reverse()) {
    const by = new Map<string, Box>();
    for (const b of all) {
      const rest = JSON.stringify(KEYS.filter((x) => x !== k).map((x) => b[x]));
      const had = by.get(rest);
      by.set(rest, had ? { ...had, [k]: DIMS[k].filter((v) => had[k].includes(v) || b[k].includes(v)) } : b);
    }
    all = [...by.values()];
  }
  return all;
}
const inWords = (b: Box) => KEYS.filter((k) => b[k].length < DIMS[k].length).map((k) => `${k}: ${b[k].join(" / ")}`).join("; ");
/** Said on every page, or only the name of a thing. */
const PLAIN = /^(No app needed|Garden party|Sat .*|Sun .*|Kilimani|Birthday|18\+, bring ID|Host your own party|See what's on.*|First name|Phone .*|Privacy notice|Get reminders.*|Only messages.*|Reply STOP.*|We use your number.*|You stay signed in.*|Under the Kenya.*|Sign out|Signed in as.*|Send code|Cancel|Just me|Me \+ 1|Can't go|Any food.*|Send RSVP|Bringing anyone\?|Your answer|Only the host sees this\.|This party is 18\+.*|The host may check.*)$/;

afterAll(() => {
  if (!process.env.PARTY_TABLE || table.length === 0) return;
  const total = every.length;
  const out = [`States crossed: ${total}. The server can give: ${table.length}. Different pages opened: ${opened}. Left out: ${total - table.length}.`, "", "| Left out because | States |", "| --- | --- |"];
  for (const [why, n] of left) out.push(`| ${why} | ${n} |`);
  out.push("", "| Sentence | Said in states | Not true in |", "| --- | --- | --- |");
  const said = new Map<string, State[]>();
  for (const r of table) for (const t of r.says) said.set(t, [...(said.get(t) ?? []), r.state]);
  for (const [t, at] of [...said].filter(([t]) => !PLAIN.test(t)).sort((a, b) => b[1].length - a[1].length)) out.push(`| ${t} | ${at.length} | ${at.filter((s) => !ruleOf(t)?.[1](facts(s))).length} |`);
  const groups = new Map<string, State[]>();
  for (const r of table) {
    const key = r.says.filter((t) => !PLAIN.test(t)).join(" · ");
    groups.set(key, [...(groups.get(key) ?? []), r.state]);
  }
  out.push("", `The pages, by what they say (${groups.size}). What a tap opens is counted in.`, "", "| States | When | What it says |", "| --- | --- | --- |");
  for (const [says, at] of groups) out.push(`| ${at.length} | ${boxes(at).map(inWords).join("<br>")} | ${says} |`);
  writeFileSync(process.env.PARTY_TABLE, `${out.join("\n")}\n`);
});
