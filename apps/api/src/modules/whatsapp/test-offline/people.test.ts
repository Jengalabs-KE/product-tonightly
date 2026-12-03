import { describe, expect, it } from "vitest";
import type { Deps } from "../../../deps";
import { loadWhatsappConfig } from "../config";
import { runCommand } from "../jobs";
import { DbBookingPort, diffPeople, loadPeople, PEOPLE_KIND, writePeople } from "../people";
import { PeopleGateway, PeopleStore } from "../../../../../../services/whatsapp/src/people/index";
import { API_CONFIG, FRIEND, ORGANISER, simGateway } from "./support";

/** A table of rows as the SQL in people.ts reads and writes it, enough to run load, write and the hand-off without a database. */
function fakeTx() {
  const state = new Map<string, unknown>();
  const events: Array<{ stream: string; type: string; planRef: string; payload: Record<string, unknown> }> = [];
  const calls: string[] = [];
  const tx = ((strings: TemplateStringsArray, ...params: unknown[]) => {
    const sql = strings.join("?").replace(/\s+/g, " ").trim();
    calls.push(sql);
    if (sql.startsWith("select key, value from public.whatsapp_state where kind =")) return Promise.resolve([...state].map(([key, value]) => ({ key, value })));
    if (sql.startsWith("delete from public.whatsapp_state where kind = ? and key = ?")) {
      expect(params[0]).toBe(PEOPLE_KIND);
      state.delete(String(params[1]));
      return Promise.resolve([]);
    }
    if (sql.startsWith("insert into public.whatsapp_state (kind, key, value) values")) {
      expect(params[0]).toBe(PEOPLE_KIND);
      state.set(String(params[1]), JSON.parse(JSON.stringify(params[2])));
      return Promise.resolve([]);
    }
    if (sql.startsWith("insert into public.whatsapp_agent_events")) {
      events.push({ stream: "booking", type: "book_requested", planRef: String(params[0]), payload: params[1] as Record<string, unknown> });
      return Promise.resolve([{ id: String(events.length) }]);
    }
    throw new Error(`unexpected SQL: ${sql}`);
  }) as unknown as import("../../../lib/db").Tx;
  (tx as unknown as { json: (v: unknown) => unknown }).json = (v) => v;
  return { tx, state, events, calls };
}

const depsWith = (tx: import("../../../lib/db").Tx, extra: Partial<Deps> = {}) =>
  ({ db: { service: async (_a: unknown, fn: (t: import("../../../lib/db").Tx) => unknown) => fn(tx) }, log: { warn: () => {}, info: () => {}, error: () => {} }, ...extra }) as unknown as Deps;

describe("plans are kept as rows and only what changed is written", () => {
  it("diffPeople: a new plan, a changed plan, a removed plan, and nothing for an equal one", () => {
    const prev = new Map<string, unknown>([["a", { n: 1 }], ["b", { n: 2 }], ["c", { n: 3 }]]);
    const next = new Map<string, unknown>([["a", { n: 1 }], ["b", { n: 5 }], ["d", { n: 4 }]]);
    expect(diffPeople(prev, next)).toEqual([{ key: "b", value: { n: 5 } }, { key: "d", value: { n: 4 } }, { key: "c", value: null }]);
    expect(diffPeople(prev, prev)).toEqual([]);
  });

  it("a worker that is dropped and rebuilt from the rows carries on: the same plan, the same state, the same next step", async () => {
    const { tx } = fakeTx();
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8");
    const s = a.gw.people.store.all()[0]!;
    await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
    await a.say(FRIEND, `JOIN ${s.code}`, "Brian Demo");
    await a.tap(FRIEND, `v1:pp:cy:${s.id}`);
    // save: what the runtime does after each unit of work
    let saved = new Map<string, unknown>();
    await writePeople(tx, diffPeople(saved, a.gw.people.store.exportRows()));
    saved = a.gw.people.store.exportRows();
    // a second worker loads the rows into a new gateway (the first one is gone)
    const b = simGateway();
    b.gw.people.store.importRows(await loadPeople(tx));
    expect(b.gw.people.store.get(s.id)).toEqual(a.gw.people.store.get(s.id));
    expect(b.gw.people.store.byCode(s.code)?.id).toBe(s.id);
    // and goes on: at the cutoff the plan is decided, then locked
    b.clock.set("2026-12-04T09:00:00Z");
    await b.gw.tick();
    expect(b.gw.people.store.get(s.id)!.status).toBe("deciding");
    b.clock.set("2026-12-04T09:20:00Z");
    await b.gw.tick();
    expect(b.gw.people.store.get(s.id)!.status).toBe("on");
    // writing again only touches the plan that changed
    const changes = diffPeople(saved, b.gw.people.store.exportRows());
    expect(changes.map((c) => c.key)).toEqual([s.id]);
  });

  it("the rows hold no phone number and no message text", async () => {
    const { tx, state } = fakeTx();
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8, take everyone's suggestions");
    const s = a.gw.people.store.all()[0]!;
    await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
    await a.say(FRIEND, `JOIN ${s.code}`, "Brian Demo");
    await a.tap(FRIEND, `v1:pp:cy:${s.id}`);
    await a.say(FRIEND, "my budget is 1500 and no pork");
    await writePeople(tx, diffPeople(new Map(), a.gw.people.store.exportRows()));
    const text = JSON.stringify([...state]);
    expect(text).not.toContain(ORGANISER);
    expect(text).not.toContain(FRIEND);
    expect(text).not.toMatch(/budget|pork|JOIN|start planning/);
    expect(text).toContain("ph_"); // hashes
  });

  it("a plan that ages out of the store is deleted from the table", async () => {
    const { tx, state } = fakeTx();
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8");
    await writePeople(tx, diffPeople(new Map(), a.gw.people.store.exportRows()));
    expect(state.size).toBe(1);
    const before = a.gw.people.store.exportRows();
    a.gw.people.store.sweep(new Date("2028-01-01T00:00:00Z"));
    await writePeople(tx, diffPeople(before, a.gw.people.store.exportRows()));
    expect(state.size).toBe(0);
  });
});

describe("Book hands the plan over as one agent-outbox row", () => {
  it("the row has the place, the time and the head count, and the organiser's hash, and nothing about a venue or a number", async () => {
    const { tx, events } = fakeTx();
    const port = new DbBookingPort(depsWith(tx));
    const r = await port.handOff({ sessionId: "pabc234def", code: "ABC234", organiserRef: "wa:ph_0123", placeName: "Saffron Yard", slot: new Date("2026-12-04T17:00:00Z"), partySize: 4, occasion: "dinner", requestedAt: new Date("2026-12-04T09:05:00Z") });
    expect(r).toEqual({ ok: true, ref: "agent_event_1" });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ stream: "booking", type: "book_requested", planRef: "pabc234def" });
    expect(events[0]!.payload).toMatchObject({ placeName: "Saffron Yard", slot: "2026-12-04T17:00:00.000Z", partySize: 4, organiserRef: "wa:ph_0123" });
    expect(JSON.stringify(events[0])).not.toMatch(/\d{9,}/); // no phone number
  });

  it("when the outbox is unavailable the answer is a clean failure, not a thrown error", async () => {
    const tx = (() => Promise.reject(new Error("db down"))) as unknown as import("../../../lib/db").Tx;
    (tx as unknown as { json: (v: unknown) => unknown }).json = (v) => v;
    const port = new DbBookingPort(depsWith(tx));
    expect(await port.handOff({ sessionId: "p1", code: "ABC234", organiserRef: "wa:ph_x", placeName: "X", slot: new Date(), partySize: 2, occasion: "dinner", requestedAt: new Date() })).toEqual({ ok: false, reason: "agent_outbox_unavailable" });
  });

  it("a Book on WhatsApp through the gateway makes that one row and no message on any venue line", async () => {
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8");
    const s = a.gw.people.store.all()[0]!;
    await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
    a.clock.set("2026-12-04T08:30:00Z");
    await a.say(ORGANISER, "who's in"); // the window is open at the cutoff
    a.clock.set("2026-12-04T09:00:00Z");
    await a.gw.tick();
    await a.tap(ORGANISER, `v1:pp:book:${s.id}`);
    expect(a.booking.requests).toHaveLength(1);
    expect(a.graph.sent.every((m) => m.to === ORGANISER)).toBe(true);
  });
});

describe("the organiser acts from the app: the people_command job", () => {
  async function setup() {
    const a = simGateway();
    await a.say(ORGANISER, "start planning dinner Friday at 8");
    const s = a.gw.people.store.all()[0]!;
    await a.tap(ORGANISER, `v1:pp:cy:${s.id}`);
    const organiserHash = a.gw.ctx.hasher.hash(ORGANISER);
    const friendHash = a.gw.ctx.hasher.hash(FRIEND);
    const run = (userId: string, hashesOf: Record<string, string[]>, action: "lock" | "cancel" | "walk_in" | "book", planId = s.id) => {
      const db = { service: async (_a: unknown, fn: (t: unknown) => unknown) => fn(Object.assign(async () => (hashesOf[userId] ?? []).map((h) => ({ phoneHash: h })), { json: (v: unknown) => v })) };
      const rt = { run: async (fn: (gw: PeopleGateway) => Promise<unknown>) => fn(a.gw) };
      return runCommand({ db, log: { warn() {}, info() {}, error() {} } } as unknown as Deps, rt as never, { name: "people_command", planId, userId, action });
    };
    return { a, s, organiserHash, friendHash, run };
  }

  it("the account whose WhatsApp number started the plan can lock it, cancel it, walk in or book", async () => {
    const t = await setup();
    const mine = { u1: [t.organiserHash] };
    expect(await t.run("u1", mine, "lock")).toEqual({ ok: true });
    expect(t.s.id && t.a.gw.people.store.get(t.s.id)!.status).toBe("deciding");
    expect(await t.run("u1", mine, "book")).toEqual({ ok: true });
    expect(t.a.booking.requests).toHaveLength(1);
    expect(await t.run("u1", mine, "book")).toEqual({ ok: false, reason: "already_handed_off" }); // once
  });

  it("another account, a friend's account, a made-up plan id: all answered 'unknown plan' and nothing changes", async () => {
    const t = await setup();
    const before = JSON.stringify(t.a.gw.people.store.get(t.s.id));
    expect(await t.run("u2", { u2: ["ph_somebodyelse"] }, "cancel")).toEqual({ ok: false, reason: "unknown_plan" });
    expect(await t.run("u3", { u3: [t.friendHash] }, "cancel")).toEqual({ ok: false, reason: "unknown_plan" });
    expect(await t.run("u4", {}, "cancel")).toEqual({ ok: false, reason: "unknown_plan" });
    expect(await t.run("u1", { u1: [t.organiserHash] }, "cancel", "pnoplan12345")).toEqual({ ok: false, reason: "unknown_plan" });
    expect(JSON.stringify(t.a.gw.people.store.get(t.s.id))).toBe(before);
  });

  it("cancel ends the plan and a later command is refused as nothing to change", async () => {
    const t = await setup();
    expect(await t.run("u1", { u1: [t.organiserHash] }, "cancel")).toEqual({ ok: true });
    expect(t.a.gw.people.store.get(t.s.id)!.status).toBe("cancelled");
    expect(await t.run("u1", { u1: [t.organiserHash] }, "walk_in")).toEqual({ ok: false, reason: "plan_over" });
  });
});

describe("the switch", () => {
  it("is on in local and test runs, and can be turned off", () => {
    expect(loadWhatsappConfig(API_CONFIG, {}).peopleFlow).toBe(true);
    expect(loadWhatsappConfig(API_CONFIG, { WA_PEOPLE_FLOW: "0" }).peopleFlow).toBe(false);
  });

  it("off: a message that would start a plan gets the gateway's answer as before, and no plan is made", async () => {
    const a = simGateway({ WA_PEOPLE_FLOW: "0" });
    await a.say(ORGANISER, "start our planning session for dinner Friday at 8");
    expect(a.gw.people.store.all()).toHaveLength(0);
    expect(JSON.stringify(a.graph.sent[0]!.body)).toContain("https://tonightly.example/app"); // the gateway's own pointer to the app
  });

  it("on: the same message starts a plan", async () => {
    const a = simGateway();
    await a.say(ORGANISER, "start our planning session for dinner Friday at 8");
    expect(a.gw.people.store.all()).toHaveLength(1);
  });

  it("an empty store loads as an empty store", () => {
    const s = new PeopleStore();
    s.importRows(new Map());
    expect(s.all()).toEqual([]);
  });
});
