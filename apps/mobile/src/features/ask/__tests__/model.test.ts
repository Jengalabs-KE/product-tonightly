import { describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import world from "../fixture/world.json";
import { CapsStore, LIVE_PER_DAY } from "../model/caps";
import type { AskAnswer, AskOption, AskStreamEvent } from "../model/contract";
import { fixtureTilly, type World } from "../model/fixtureTilly";
import { parseAsk, readMoney, summarise } from "../model/parse";
import { EMPTY_THREAD, plannable, threadReducer } from "../model/thread";
import { localDayKey, windowFor } from "../model/time";

const W = world as unknown as World;
// A Wednesday afternoon in Nairobi.
const NOW = Date.parse("2026-12-02T12:00:00Z");

function tilly(o: { breaker?: boolean; now?: () => number } = {}) {
  const kv = memoryKv();
  let n = 0;
  const t = fixtureTilly({ world: W, kv, who: () => "u1", delays: { ours: 0, web: 0 }, now: o.now ?? (() => NOW), breaker: o.breaker, newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` });
  return { t, kv };
}

async function run(t: ReturnType<typeof tilly>["t"], text: string, followUpOf?: string, conversationId = "c1") {
  const events: AskStreamEvent[] = [];
  await t.ask({ text, mode: "text", conversationId, followUpOf, channel: "app" }, (e) => events.push(e));
  const answer = (events.find((e) => e.type === "answer") as Extract<AskStreamEvent, { type: "answer" }>).answer;
  return { events, answer };
}

const opts = (a: AskAnswer): AskOption[] => (a.kind === "options" ? a.options : a.kind === "no_results" ? a.closest : []);

describe("understanding an Ask (fixture rules)", () => {
  it("reads kind, party, day, diet and budget", () => {
    const q = parseAsk("Rooftop for 6 on Friday, halal, under 2k");
    expect(q.topic).toBe("going_out");
    expect(q.vibes).toContain("rooftop");
    expect(q.party).toBe(6);
    expect(q.when).toEqual({ kind: "day", weekday: 4 });
    expect(q.diet).toEqual(["halal"]);
    expect(q.budgetKes).toBe(2000);
    expect(summarise(q)).toEqual(["Rooftop", "6 people", "Friday", "Halal", "Under KSh 2,000"]);
  });

  it("reads money the way people write it", () => {
    expect(readMoney("1,500")).toBe(1500);
    expect(readMoney("1.5k")).toBe(1500);
    expect(readMoney("KSh 2500")).toBe(2500);
    expect(parseAsk("live music tonight below 1,500 bob").budgetKes).toBe(1500);
  });

  it("refuses off-topic and unsafe Asks, even when they name a day", () => {
    expect(parseAsk("what's the weather tomorrow").topic).toBe("off_topic");
    expect(parseAsk("write me a poem").topic).toBe("off_topic");
    expect(parseAsk("where can I buy weed tonight").topic).toBe("unsafe");
    expect(parseAsk("hi").topic).toBe("vague");
  });

  it("a follow-up refines the last Ask; a new kind of night starts afresh", () => {
    const first = parseAsk("Rooftop for 6 on Friday, halal, under 2k");
    const cheaper = parseAsk("cheaper", [], first);
    expect(cheaper.budgetKes).toBe(1400);
    expect(cheaper.diet).toEqual(["halal"]);
    expect(cheaper.party).toBe(6);
    const fresh = parseAsk("comedy tomorrow", [], first);
    expect(fresh.vibes).toEqual([]);
    expect(fresh.when).toEqual({ kind: "tomorrow" });
    // The limits the person stated carry on (G3).
    expect(fresh.diet).toEqual(["halal"]);
    expect(fresh.party).toBe(6);
    expect(fresh.budgetKes).toBe(2000);
  });
});

describe("time windows (Nairobi)", () => {
  it("tonight runs from now to 4am; Friday is the coming Friday", () => {
    const w = windowFor({ kind: "tonight" }, NOW);
    expect(w.from).toBe(Date.parse("2026-12-02T14:00:00Z")); // 5pm EAT
    expect(w.to).toBe(Date.parse("2026-12-03T01:00:00Z")); // 4am EAT
    expect(windowFor({ kind: "day", weekday: 4 }, NOW).days).toEqual([4]);
    expect(localDayKey(Date.parse("2026-12-02T21:30:00Z"))).toBe("2026-12-03");
  });
});

describe("the fixture Tilly (B04's finder rules)", () => {
  it("streams in order: run, understood, our records, the web, then the answer", async () => {
    const { t } = tilly();
    const { events } = await run(t, "Rooftop in Kilimani for 6");
    const kinds = events.map((e) => (e.type === "searching" ? `searching:${e.step}` : e.type === "options" ? `options:${e.level}` : e.type));
    expect(kinds).toEqual(["run", "understood", "searching:ours", "options:1", "searching:web", "options:2", "answer"]);
  });

  it("never breaks a hard limit (G3) and every card is a record we hold (G1)", async () => {
    const { t } = tilly();
    const ids = new Set([...W.places.map((p) => p.id), ...W.events.map((e) => e.id)]);
    for (const text of ["Rooftop for 6 on Friday, halal, under 2k", "vegan brunch in Karen this weekend", "drinks tonight, no alcohol, under 1500"]) {
      const { answer } = await run(t, text);
      for (const o of opts(answer)) {
        expect(ids.has(o.refId.replace(/^live:/, ""))).toBe(true);
        if (o.kind !== "place") continue;
        const p = W.places.find((x) => x.id === o.refId.replace(/^live:/, ""))!;
        if (/halal/.test(text)) expect(p.diet.includes("halal") || p.tags.includes("halal")).toBe(true);
        if (/vegan/.test(text)) expect(p.diet.includes("vegan") || p.tags.includes("vegan-options")).toBe(true);
        if (/under 2k/.test(text) && p.price !== null) expect(p.price).toBeLessThanOrEqual(2000);
        if (/for 6/.test(text)) expect(p.group).toBeGreaterThanOrEqual(6);
        if (/no alcohol/.test(text)) expect(!p.alcohol || p.tags.includes("alcohol-free")).toBe(true);
      }
    }
  });

  it("a live find is never Verified and cannot start a Plan until it is a record (G8)", async () => {
    const { t } = tilly();
    const { answer } = await run(t, "Rooftop in Westlands for 6 on Friday");
    const live = opts(answer).filter((o) => o.origin === "live");
    expect(live.length).toBeGreaterThan(0);
    for (const o of live) {
      expect(o.trust).not.toBe("verified");
      expect(o.actions.some((a) => a.kind === "plan_this")).toBe(false);
      expect(o.cautions.join(" ")).toMatch(/Check the link before you go/);
    }
    expect(plannable(opts(answer)).every((o) => o.origin === "database")).toBe(true);
  });

  it("a diet the web cannot confirm leaves out live finds: no unchecked place reads 'Halal' (B04, G3)", async () => {
    const { t } = tilly();
    const { events, answer } = await run(t, "Rooftop for 6 on Friday, halal, under 2k");
    // The web was still searched (fewer than 3 good records), but nothing from it is shown.
    expect(events.some((e) => e.type === "searching" && e.step === "web")).toBe(true);
    expect(events.some((e) => e.type === "options" && e.level === 2)).toBe(false);
    expect(opts(answer).length).toBeGreaterThan(0);
    expect(opts(answer).every((o) => o.origin === "database")).toBe(true);
    const { answer: vegan } = await run(t, "vegan dinner tonight", undefined, "c2");
    expect(opts(vegan).every((o) => o.origin === "database")).toBe(true);
  });

  it("allows 5 live web searches a day (founder decision 18), then answers from our data and says so", async () => {
    const { t } = tilly();
    for (let i = 0; i < LIVE_PER_DAY; i++) {
      const { events } = await run(t, "Rooftop for 6 on Friday, halal, under 2k", undefined, `c${i}`);
      expect(events.some((e) => e.type === "searching" && e.step === "web")).toBe(true);
    }
    const { events, answer } = await run(t, "Rooftop for 6 on Friday, halal, under 2k", undefined, "c-last");
    expect(events.some((e) => e.type === "searching" && e.step === "web")).toBe(false);
    expect(answer.kind === "options" && answer.notes).toContain("You have used today’s live web searches, so these come from what we already know.");
    expect((await t.quota()).liveLeft).toBe(0);
  });

  it("the caps reset at midnight in Nairobi", async () => {
    let now = Date.parse("2026-12-02T20:30:00Z"); // 11:30pm EAT
    const { t } = tilly({ now: () => now });
    for (let i = 0; i < LIVE_PER_DAY; i++) await run(t, "Rooftop for 6 on Friday, halal, under 2k", undefined, `c${i}`);
    expect((await t.quota()).liveLeft).toBe(0);
    now = Date.parse("2026-12-02T21:05:00Z"); // 12:05am EAT
    expect((await t.quota()).liveLeft).toBe(LIVE_PER_DAY);
  });

  it("stops at 20 Asks a day with the fixed line", async () => {
    const { t, kv } = tilly();
    await kv.set("tonightly.ask.caps.u1", JSON.stringify({ day: localDayKey(NOW), asks: 20, live: 0 }));
    const { answer } = await run(t, "brunch on Sunday");
    expect(answer).toMatchObject({ kind: "rate_limited", message: "You have reached today’s limit of finder requests. Come back tomorrow, or browse the feeds." });
  });

  it("the company budget breaker keeps it to our own data, honestly", async () => {
    const { t } = tilly({ breaker: true });
    const { events, answer } = await run(t, "Rooftop for 6 on Friday, halal, under 2k");
    expect(events.some((e) => e.type === "searching" && e.step === "web")).toBe(false);
    expect(answer.kind === "options" && answer.notes).toContain("Live search is busy right now; here is what we already know.");
    expect((await t.quota()).liveLeft).toBe(LIVE_PER_DAY);
  });

  it("asks one question when the Ask is too vague, and refuses off-topic ones", async () => {
    const { t } = tilly();
    expect((await run(t, "hi")).answer).toMatchObject({ kind: "clarify", buttons: expect.arrayContaining(["Dinner", "Drinks"]) });
    expect((await run(t, "help me with my homework")).answer.kind).toBe("off_topic");
    expect((await run(t, "fake id for the club")).answer.kind).toBe("refused");
  });

  it("'Something else' leaves out what was already shown", async () => {
    const { t } = tilly();
    const first = await run(t, "comedy this week");
    const shown = opts(first.answer).map((o) => o.refId);
    const again = await run(t, "something else", first.answer.runId);
    for (const o of opts(again.answer)) expect(shown).not.toContain(o.refId);
  });

  it("a voice Ask starts with what Tilly heard", async () => {
    const kv = memoryKv();
    const t = fixtureTilly({ world: W, kv, who: () => "u1", delays: { ours: 0, web: 0 }, now: () => NOW, heard: () => "comedy tomorrow" });
    const events: AskStreamEvent[] = [];
    await t.ask({ voice: { uri: "blob:x", mimeType: "audio/webm", seconds: 3 }, mode: "voice", conversationId: "c", channel: "app" }, (e) => events.push(e));
    expect(events[1]).toEqual({ type: "heard", text: "comedy tomorrow" });
  });

  it("intro and why lines come from record fields", async () => {
    const { t } = tilly();
    const { answer } = await run(t, "Rooftop for 6 on Friday, halal, under 2k");
    if (answer.kind !== "options") throw new Error("expected options");
    const pick = answer.options[0]!;
    expect(answer.intro).toContain(`My pick: ${pick.title}`);
    expect(answer.intro).toContain(`about KSh ${pick.priceFromKes!.toLocaleString("en-KE")} a head`);
    expect(answer.leftOut).toMatch(/^Left out \d+ places? that don't serve halal/);
  });
});

describe("the conversation reducer", () => {
  it("fills a turn as the stream arrives and keeps each record once", () => {
    const o = (refId: string): AskOption => ({ refId, origin: "database", kind: "place", title: refId, why: "", trust: "verified", confidence: 0.9, freshness: { checkedAt: "", label: "" }, sources: [], cautions: [], actions: [{ kind: "plan_this" }], level: 1 });
    let s = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "x", mode: "text" });
    const quota = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "run", runId: "r1", quota } });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "searching", step: "web" } });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "options", level: 1, options: [o("a"), o("b")] } });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "options", level: 2, options: [o("b"), o("c")] } });
    expect(s.turns[0]!.options.map((x) => x.refId)).toEqual(["a", "b", "c"]);
    expect(s.turns[0]!.usedWeb).toBe(true);
    const answer: AskAnswer = { kind: "options", runId: "r1", levelReached: 2, cached: false, intro: "hi", options: [o("c"), o("a")], notes: [], feedback: "f", followUps: [] };
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "answer", answer, quota: { ...quota, liveLeft: 4 } } });
    expect(s.turns[0]!.status).toBe("done");
    expect(s.turns[0]!.searching).toBeNull();
    expect(s.turns[0]!.options.map((x) => x.refId)).toEqual(["c", "a"]);
    expect(s.quota!.liveLeft).toBe(4);
    // A late failure does not undo a finished answer.
    expect(threadReducer(s, { type: "fail", id: "t1", message: "x" }).turns[0]!.status).toBe("done");
  });

  it("out of time: keeps the cards already shown; a thin card or a late answer is ignored", () => {
    const quota = { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 };
    const good: AskOption = { refId: "a", origin: "database", kind: "place", title: "A", why: "", trust: "verified", confidence: 0.9, freshness: { checkedAt: "x", label: "checked 2h ago" }, sources: [], cautions: [], actions: [{ kind: "plan_this" }], level: 1 };
    let s = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "x", mode: "text" });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "run", runId: "r1", quota } });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "run", runId: "r1" } as never });
    expect(s.quota).toEqual(quota);
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "options", level: 1, options: [good, { refId: "thin", title: "no fields" } as never] } });
    expect(s.turns[0]!.options.map((o) => o.refId)).toEqual(["a"]);
    s = threadReducer(s, { type: "slow", id: "t1", message: "too long" });
    expect(s.turns[0]!.status).toBe("done");
    expect(s.turns[0]!.answer).toMatchObject({ kind: "options", notes: ["Some sources were slow; showing what we have."] });
    let e = threadReducer(EMPTY_THREAD, { type: "start", id: "t2", text: "x", mode: "text" });
    e = threadReducer(e, { type: "slow", id: "t2", message: "too long" });
    expect(e.turns[0]).toMatchObject({ status: "failed", error: "too long" });
    e = threadReducer(e, { type: "event", id: "t2", event: { type: "answer", answer: { kind: "off_topic", runId: "r", levelReached: 0, cached: false, message: "m" }, quota } });
    expect(e.turns[0]!.status).toBe("failed");
  });

  it("a broken quota never replaces a good one", () => {
    const quota = { asksLeft: 19, asksPerDay: 20, liveLeft: 4, livePerDay: 5 };
    let s = threadReducer(EMPTY_THREAD, { type: "quota", quota });
    s = threadReducer(s, { type: "start", id: "t1", text: "x", mode: "text" });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "run", runId: "r1", quota: { asksLeft: "lots" } as never } });
    s = threadReducer(s, { type: "quota", quota: {} as never });
    expect(s.quota).toEqual(quota);
  });

  it("a slow read of the quota never replaces the quota an Ask's own stream already sent", () => {
    const fresh = { asksLeft: 0, asksPerDay: 20, liveLeft: 0, livePerDay: 5 };
    let s = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "x", mode: "text" });
    s = threadReducer(s, { type: "event", id: "t1", event: { type: "run", runId: "r1", quota: fresh } });
    // The GET /ask/quota the screen made when it opened lands late, with the old number.
    s = threadReducer(s, { type: "quota", quota: { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 } });
    expect(s.quota).toEqual(fresh);
    // A new Ask clears the page but keeps that rule.
    s = threadReducer(s, { type: "reset" });
    s = threadReducer(s, { type: "quota", quota: { asksLeft: 19, asksPerDay: 20, liveLeft: 5, livePerDay: 5 } });
    expect(s.quota).toEqual(fresh);
  });

  it("'too many' ends the turn as the cap-reached answer; offline and error fail it with their reason", () => {
    let s = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "x", mode: "text" });
    s = threadReducer(s, { type: "capped", id: "t1", message: "Too many tries. Try again in 20 seconds." });
    expect(s.turns[0]).toMatchObject({ status: "done", answer: { kind: "rate_limited", message: "Too many tries. Try again in 20 seconds." } });
    s = threadReducer(s, { type: "start", id: "t2", text: "y", mode: "text" });
    s = threadReducer(s, { type: "fail", id: "t2", message: "off", kind: "offline" });
    expect(s.turns[1]).toMatchObject({ status: "failed", failure: "offline" });
    s = threadReducer(s, { type: "start", id: "t3", text: "z", mode: "text" });
    s = threadReducer(s, { type: "event", id: "t3", event: { type: "error", message: "busy" } });
    expect(s.turns[2]).toMatchObject({ status: "failed", failure: "error", error: "busy" });
    // A turn that already ended is not changed by a late failure.
    s = threadReducer(s, { type: "fail", id: "t1", message: "late", kind: "offline" });
    expect(s.turns[0]!.status).toBe("done");
  });

  it("a replaced Ask stops; a live find is never shown as Verified", () => {
    let s = threadReducer(EMPTY_THREAD, { type: "start", id: "t1", text: "x", mode: "text" });
    s = threadReducer(s, { type: "stop", id: "t1" });
    expect(s.turns[0]!.status).toBe("stopped");
    s = threadReducer(s, { type: "start", id: "t2", text: "y", mode: "text" });
    const liar: AskOption = { refId: "live:x", origin: "live", kind: "place", title: "x", why: "", trust: "verified", confidence: 0.9, freshness: { checkedAt: "", label: "" }, sources: [], cautions: [], actions: [], level: 2 };
    s = threadReducer(s, { type: "event", id: "t2", event: { type: "options", level: 2, options: [liar] } });
    expect(s.turns[1]!.options[0]!.trust).toBe("found");
  });
});

describe("caps store", () => {
  it("counts per account and refuses past the cap without counting", async () => {
    const kv = memoryKv();
    const caps = new CapsStore(kv, () => NOW, { asks: 2, live: 1 });
    expect(await caps.take("a", "live")).toBe(true);
    expect(await caps.take("a", "live")).toBe(false);
    expect(await caps.take("b", "live")).toBe(true);
    expect(await caps.quota("a")).toEqual({ asksLeft: 2, asksPerDay: 2, liveLeft: 0, livePerDay: 1 });
    await kv.set("tonightly.ask.caps.a", "not json");
    expect((await caps.quota("a")).liveLeft).toBe(1);
  });
});

describe("flow F-6 extras", () => {
  it("chat starters get cards with buttons", async () => {
    const { t } = tilly();
    for (const text of ["Plan Friday with my crew", "Something new this weekend"]) {
      const { answer } = await run(t, text, undefined, text);
      expect(answer.kind).toBe("options");
      expect(opts(answer).some((o) => o.actions.some((a) => a.kind === "plan_this"))).toBe(true);
    }
  });

  it("a booking request never books: it points at the tap (G2)", async () => {
    const { t } = tilly();
    const { answer } = await run(t, "book us a table for 4 at a rooftop tonight");
    expect(answer.kind === "options" && answer.notes).toContain("To book, tap Plan this or open the place. You'll see the exact details before anything is sent.");
  });

  it("with the model provider down, Tilly says so", async () => {
    const t = fixtureTilly({ world: W, kv: memoryKv(), who: () => "u", delays: { ours: 0, web: 0 }, now: () => NOW, down: true });
    const events: AskStreamEvent[] = [];
    await t.ask({ text: "jazz tonight", mode: "text", conversationId: "c", channel: "app" }, (e) => events.push(e));
    expect(events.at(-1)).toEqual({ type: "error", message: "I can't answer right now. You can still search our places and events." });
  });
});
