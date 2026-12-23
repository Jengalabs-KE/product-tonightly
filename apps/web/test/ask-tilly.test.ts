// The call to Tilly and the cards made from her answer (pex43). Fixtures only: no network, no model.
import { describe, expect, it, vi } from "vitest";
import { askTilly, readAnswer, readNdjson, type AskDeps } from "../src/consumer/lib/ask";
import { MAX_CARDS, MAX_SOURCES, priceWords, toCard, toCards } from "../app/(consumer)/ask/model";
import { EVENT_ID, GIG, GRILL, LIVE_FIND, NOW, PLACE_ID, ROOFTOP, RUN_ID, answerOf, chunked, ndjson, streamLines, tillyFetch } from "./ask-fixture";

const BASE = "https://api.example.test";
const deps = (net: ReturnType<typeof tillyFetch>, patch: Partial<AskDeps> = {}): AskDeps => ({ baseUrl: BASE, fetch: net.fn as AskDeps["fetch"], conversationId: "conv-1", ...patch });

describe("askTilly", () => {
  it("posts the Ask as a web Ask and returns the final answer of the stream", async () => {
    const answer = answerOf([ROOFTOP, GIG]);
    const net = tillyFetch(() => ndjson(streamLines(answer), 7));
    const r = await askTilly("  rooftop tonight ", deps(net, { token: "made-up-access", deviceId: "web-made-up" }));
    expect(r).toEqual({ status: "answer", answer: expect.objectContaining({ kind: "options", runId: RUN_ID }) });
    expect(net.calls).toHaveLength(1);
    expect(net.calls[0]).toMatchObject({
      url: `${BASE}/ask`,
      method: "POST",
      body: { text: "rooftop tonight", mode: "text", conversationId: "conv-1", channel: "web" },
    });
    expect(net.calls[0]!.headers).toMatchObject({ authorization: "Bearer made-up-access", "x-device-id": "web-made-up" });
    if (r.status === "answer" && r.answer.kind === "options") expect(r.answer.options.map((o) => o.refId)).toEqual([PLACE_ID, EVENT_ID]);
  });

  it("sends no sign-in or device number when there is none, and cuts a long Ask at 500 characters", async () => {
    const net = tillyFetch(() => ndjson(streamLines(answerOf([ROOFTOP]))));
    await askTilly("x".repeat(900), deps(net));
    expect(Object.keys(net.calls[0]!.headers).sort()).toEqual(["accept", "content-type"]);
    expect(String(net.calls[0]!.body.text)).toHaveLength(500);
  });

  it("does not call at all for empty words", async () => {
    const net = tillyFetch(() => ndjson([]));
    expect((await askTilly("   ", deps(net))).status).toBe("failed");
    expect(net.calls).toHaveLength(0);
  });

  it("takes the answer whatever comes first: progress lines, a junk line, a split line", async () => {
    const lines = streamLines(answerOf([GRILL]));
    lines.splice(2, 0, "this is not json", "");
    const net = tillyFetch(() => ndjson(lines, 3));
    const r = await askTilly("grill", deps(net));
    expect(r.status).toBe("answer");
  });

  it("reads a last line that has no newline at the end", async () => {
    const text = streamLines(answerOf([GRILL])).join("\n");
    const net = tillyFetch(() => new Response(chunked(text, 11), { status: 200 }));
    expect((await askTilly("grill", deps(net))).status).toBe("answer");
  });

  it.each([
    ["a 500", () => new Response("boom", { status: 500 })],
    ["a 429", () => new Response("{}", { status: 429 })],
    ["no body", () => new Response(null, { status: 200 })],
    ["an error line", () => ndjson([JSON.stringify({ type: "error", message: "I can't answer right now." })])],
    ["no answer line", () => ndjson(streamLines(null).slice(0, 4))],
    ["an answer that is not one of ours", () => ndjson(streamLines({ runId: RUN_ID, kind: "mystery" }))],
    ["an answer with no run id", () => ndjson(streamLines({ kind: "off_topic", message: "hi" }))],
  ])("gives \"failed\" with words for people, never throws, for %s", async (_n, reply) => {
    const net = tillyFetch(reply);
    const r = await askTilly("rooftop", deps(net));
    expect(r.status).toBe("failed");
    expect(r).toEqual({ status: "failed", message: expect.stringMatching(/\S/) });
  });

  it("says the sign-in has ended on a 401, but only when one was sent", async () => {
    const no = () => new Response("{}", { status: 401 });
    expect(await askTilly("rooftop", deps(tillyFetch(no), { token: "made-up-access" }))).toEqual({ status: "signed_out" });
    expect((await askTilly("rooftop", deps(tillyFetch(no)))).status).toBe("failed");
  });

  it("gives \"failed\" when the network throws", async () => {
    const r = await askTilly("rooftop", { ...deps(tillyFetch(() => ndjson([]))), fetch: vi.fn().mockRejectedValue(new Error("down")) });
    expect(r.status).toBe("failed");
  });

  it("keeps the error line's own words", async () => {
    const net = tillyFetch(() => ndjson([JSON.stringify({ type: "error", message: "Voice isn't available right now." })]));
    expect(await askTilly("rooftop", deps(net))).toEqual({ status: "failed", message: "Voice isn't available right now." });
  });
});

describe("readNdjson", () => {
  it("yields one value per line, across any chunking", async () => {
    const out: unknown[] = [];
    for await (const v of readNdjson(chunked('{"a":1}\n{"b":2}\n\nnot json\n{"c":3}', 2))) out.push(v);
    expect(out).toEqual([{ a: 1 }, { b: 2 }, { c: 3 }]);
  });

  it("keeps a multi-byte character that is cut between chunks", async () => {
    const out: unknown[] = [];
    for await (const v of readNdjson(chunked('{"t":"Kilimani café ☕"}\n', 1))) out.push(v);
    expect(out).toEqual([{ t: "Kilimani café ☕" }]);
  });
});

describe("readAnswer", () => {
  it("keeps what it knows and drops what it does not", () => {
    const a = readAnswer({
      runId: RUN_ID, kind: "options", intro: "Here.", notes: ["n", 5], followUps: [],
      options: [{ ...ROOFTOP, trust: "mystery", extra: "dropped" }, { refId: "x" }, null, { ...GRILL, kind: "vehicle" }],
    });
    expect(a?.kind).toBe("options");
    if (a?.kind !== "options") return;
    expect(a.notes).toEqual(["n"]);
    expect(a.options).toHaveLength(1);
    // A trust label it does not know is shown as the weakest one, never as Verified.
    expect(a.options[0]!.trust).toBe("unconfirmed");
    expect(a.options[0]).not.toHaveProperty("extra");
  });

  it("drops sources with no label, keeps ones with no address", () => {
    const a = readAnswer({ runId: RUN_ID, kind: "options", intro: "", notes: [], followUps: [], options: [{ ...ROOFTOP, sources: [{ url: "https://x.test", label: "  " }, { label: "Venue page" }, "junk"] }] });
    if (a?.kind !== "options") throw new Error("not options");
    expect(a.options[0]!.sources).toEqual([{ url: "", label: "Venue page", seenAt: "" }]);
  });

  it.each([null, "text", 5, {}, { runId: 5, kind: "options" }, { runId: RUN_ID, kind: "clarify" }, { runId: RUN_ID, kind: "refused" }])("refuses %j", (v) => {
    expect(readAnswer(v)).toBeNull();
  });
});

describe("toCard", () => {
  it("needs a source: a card with none is dropped", () => {
    expect(toCard({ ...ROOFTOP, sources: [] }, NOW)).toBeNull();
    expect(toCards([{ ...ROOFTOP, sources: [] }, GRILL], NOW).map((c) => c.id)).toEqual([GRILL.refId]);
  });

  it("makes the source line from the source's own label, link and time", () => {
    const c = toCard(ROOFTOP, NOW)!;
    expect(c.sources).toEqual([
      { name: "Venue page", checked: "2h ago", href: "https://example.test/test-rooftop" },
      { name: "Map listing", checked: "30h ago", href: "https://example.test/maps/test-rooftop" },
    ]);
    expect(c.checked).toBe("Checked 2h ago");
  });

  it("keeps a source whose address is not a web address, without the link", () => {
    const c = toCard({ ...ROOFTOP, sources: [{ url: "data:text/html,x", label: "Venue page", seenAt: "not a date" }] }, NOW)!;
    expect(c.sources).toEqual([{ name: "Venue page" }]);
  });

  it(`lists at most ${MAX_SOURCES} sources and draws at most ${MAX_CARDS} cards`, () => {
    const many = { ...ROOFTOP, sources: Array.from({ length: 9 }, (_, i) => ({ url: `https://example.test/${i}`, label: `Source ${i}`, seenAt: NOW.toISOString() })) };
    expect(toCard(many, NOW)!.sources).toHaveLength(MAX_SOURCES);
    const cards = toCards(Array.from({ length: 20 }, (_, i) => ({ ...GRILL, refId: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` })), NOW);
    expect(cards).toHaveLength(MAX_CARDS);
  });

  it("links only what is ours: a live find, or an id that is not an id, gets no Plan, Save or page", () => {
    for (const o of [LIVE_FIND, { ...ROOFTOP, refId: "../../admin" }, { ...ROOFTOP, origin: "live" as const }]) {
      const c = toCard(o, NOW)!;
      expect([c.ours, c.planHref, c.detailHref, c.save]).toEqual([false, null, null, null]);
    }
    const ours = toCard(ROOFTOP, NOW)!;
    expect(ours).toMatchObject({ ours: true, planHref: `/plans/new?placeId=${PLACE_ID}`, detailHref: `/places/${PLACE_ID}/test-rooftop`, save: { kind: "place", placeId: PLACE_ID } });
  });

  it("offers an action only when Tilly sent it", () => {
    const c = toCard({ ...ROOFTOP, actions: [] }, NOW)!;
    expect([c.planHref, c.save, c.directionsHref, c.ticketsHref, c.messageHref]).toEqual([null, null, null, null, null]);
    const msg = toCard({ ...GRILL, actions: [{ kind: "message_venue", url: "https://wa.me/254700000000?text=Hello" }] }, NOW)!;
    expect(msg.messageHref).toBe("https://wa.me/254700000000?text=Hello");
    expect(toCard({ ...GRILL, actions: [{ kind: "message_venue", url: "javascript:void(0)" }] }, NOW)!.messageHref).toBeNull();
  });

  it("reads an event's time, a place never gets one", () => {
    expect(toCard(GIG, NOW)!.when).toBe("Tonight · 8pm");
    expect(toCard({ ...GIG, startsAt: "garbage" }, NOW)!.when).toBeNull();
    expect(toCard({ ...ROOFTOP, startsAt: GIG.startsAt }, NOW)!.when).toBeNull();
  });

  it("words the price", () => {
    expect(priceWords(0)).toBe("Free");
    expect(priceWords(1500)).toBe("From KSh 1,500");
    expect(priceWords(1500, "place")).toBe("about KSh 1,500 a head"); // U46
    expect([priceWords(undefined), priceWords(-5), priceWords(Number.NaN)]).toEqual([null, null, null]);
  });
});
