// The call to Tilly and the cards made from her answer (pex43). Fixtures only: no network, no model.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { askTilly, readAnswer, readNdjson, type AskDeps } from "../src/consumer/lib/ask";
import { MAX_CARDS, byArea, ksh, priceWords, toCard, toCards } from "../app/(consumer)/ask/model";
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

  it("marks what asking again will not help", async () => {
    const final = async (r: Response) => ((await askTilly("grill", deps(tillyFetch(() => r)))) as { final?: true }).final;
    expect(await final(new Response("{}", { status: 429 }))).toBe(true);
    expect(await final(new Response("{}", { status: 403 }))).toBe(true);
    expect(await final(new Response("boom", { status: 500 }))).toBeUndefined();
  });

  it("hands on how the question was read", async () => {
    let read: string[] = [];
    await askTilly("grill", { ...deps(tillyFetch(() => ndjson(streamLines(answerOf([GRILL]))))), onUnderstood: (s) => { read = s; } });
    expect(read).toEqual(["Rooftop", "Tonight"]);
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
    expect(r).toEqual({ status: "failed", message: expect.stringMatching(/\S/), ...(_n === "a 429" ? { final: true } : {}) });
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
    expect(toCard(ROOFTOP, NOW)!.proof).toEqual({ text: "Checked 2h ago · the venue page", href: "https://example.test/test-rooftop" });
    // The first has no link: the next one stands there, with the time that one was read, not the first one's.
    const own = { url: "/places/x", label: "Plansy listing", seenAt: ROOFTOP.sources[0]!.seenAt };
    expect(toCard({ ...ROOFTOP, sources: [own, { ...ROOFTOP.sources[1]!, label: "Their website" }] }, NOW)!.proof).toEqual({ text: "Checked 30h ago · their website", href: "https://example.test/maps/test-rooftop" });
    expect(toCard({ ...ROOFTOP, sources: [own] }, NOW)!.proof).toEqual({ text: "Checked 2h ago · the Plansy listing", href: null });
  });

  // As apps/api/src/modules/ask/catalog.ts gives them: our listing with the date of the check, then a page with none.
  const site = { url: "https://example.test/own-site", label: "Their website", seenAt: "" };
  const listing = (label: string) => ({ url: `/places/${PLACE_ID}`, label, seenAt: ROOFTOP.freshness!.checkedAt });

  it("gives our check date to the listing it is of, never to the website of a place, which has none", () => {
    const o = { ...ROOFTOP, sources: [listing("OpenStreetMap"), site] };
    expect(toCard(o, NOW)!.proof).toEqual({ text: "Checked 2h ago · OpenStreetMap", href: null });
    const seen = { ...o, freshness: { ...ROOFTOP.freshness!, label: "not checked yet, seen in a source 3 Dec", seenOnly: true } };
    expect(toCard(seen, NOW)!.proof).toEqual({ text: "Not checked yet, seen in a source 3 Dec · OpenStreetMap", href: null });
  });

  it("nor to the ticket page of an event", () => {
    const sources = [{ url: `/events/${EVENT_ID}`, label: "Plansy listing", seenAt: GIG.freshness!.checkedAt }, { url: "https://example.test/tickets", label: "Ticket page", seenAt: "" }];
    const proof = toCard({ ...GIG, sources }, NOW)!.proof;
    expect(proof.text).toMatch(/^Checked .+ · the Plansy listing$/);
    expect(proof.href).toBeNull();
  });

  it("a find on the web keeps its link, and takes the page that has a time", () => {
    const page = { url: "https://example.test/found", label: "Web page", seenAt: LIVE_FIND.sources[0]!.seenAt };
    expect(toCard({ ...LIVE_FIND, sources: [site, page] }, NOW)!.proof).toEqual({ text: "Found on the web page, 3h ago", href: "https://example.test/found" });
  });

  it.each([
    ["Overture Maps", "Overture Maps"], ["OpenStreetMap", "OpenStreetMap"], ["Venue", "the venue"], ["Partner", "a partner of ours"], ["Plansy members", "Plansy members"],
    ["Checked by Plansy", "the Plansy team"], ["Data partner", "a data partner"], ["Listing", "a listing"], ["Plansy listing", "the Plansy listing"],
  ])("the server's label %s reads well after the date", (label, words) => {
    expect(toCard({ ...ROOFTOP, sources: [listing(label), site] }, NOW)!.proof.text).toBe(`Checked 2h ago · ${words}`);
  });

  it("knows every label the server can give a record of ours", () => {
    const code = readFileSync(new URL("../../api/src/modules/ask/catalog.ts", import.meta.url), "utf8");
    const named = [...code.slice(code.indexOf("const SOURCE_LABELS"), code.indexOf("};", code.indexOf("const SOURCE_LABELS"))).matchAll(/^ {2}\w+: "(.+)",$/gm)].map((m) => m[1]!);
    const others = [...code.matchAll(/(?:\?\? |label: )"([^"]+)"/g)].map((m) => m[1]!).filter((l) => /^[A-Z]/.test(l) && code.includes(`"${l}"`));
    expect([...new Set([...named, ...others])].sort()).toEqual(["Checked by Plansy", "Data partner", "Foursquare", "Listing", "OpenStreetMap", "Overture Maps", "Partner", "Plansy listing", "Plansy members", "Their website", "Ticket page", "Venue"]);
  });

  it("says each fact once, in the words the rest of the app has", () => {
    const why = "Street food · Westlands · about KES 300 a person · halal · fits 27 · usually open tonight 5pm to 11pm";
    const c = toCard({ ...ROOFTOP, subtitle: "street-food", priceFromKes: 300, why }, NOW)!;
    expect([c.meta, c.why]).toEqual(["Street food · Westlands · about KSh 300 a head", "Halal · fits 27 people · usually open tonight 5pm to 11pm"]);
    // What the line above does not say stays in the reason, in our words.
    expect(toCard({ ...ROOFTOP, area: undefined, priceFromKes: undefined, why }, NOW)!.why).toContain("Westlands · about KSh 300 a head · halal");
    expect(toCard({ ...GIG, why: "Jazz · Sat 5 Dec, 8:00pm · Test Rooftop, Westlands · free entry" }, NOW)!.why).toBe("Jazz");
    expect(toCard({ ...GIG, startsAt: undefined, why: "Sat 5 Dec, 8:00pm" }, NOW)!.why).toBe("Sat 5 Dec, 8:00pm");
    expect(toCard({ ...ROOFTOP, why: "Westlands" }, NOW)!.why).toBe("");
    // A whole sentence is kept as it is, also when it names the area.
    expect(toCard({ ...ROOFTOP, why: "Westlands is left out for now. Try Kilimani. · Westlands" }, NOW)!.why).toBe("Westlands is left out for now. Try Kilimani.");
    expect(ksh("Here are 2 picks under KES 2,000. KES is a currency.")).toBe("Here are 2 picks under KSh 2,000. KES is a currency.");
  });

  it("a find on a news page is not said to be from the news", () => {
    const news = { ...LIVE_FIND, sources: [{ ...LIVE_FIND.sources[0]!, label: "News" }] };
    expect(toCard(news, NOW)!.proof.text).toBe("Found on a news page, 3h ago");
  });

  it("a find on the web says so, and never that it was checked", () => {
    const c = toCard(LIVE_FIND, NOW)!;
    expect(c.proof).toEqual({ text: "Found on the organiser page, 3h ago", href: "https://example.test/pop-up" });
    expect([c.meta, c.why]).toEqual(["Tomorrow · 10am · Test Garden · Karen", ""]);
    expect(toCard({ ...LIVE_FIND, trust: "verified" }, NOW)!.proof.text).not.toMatch(/checked/i);
  });

  it("says Unconfirmed once", () => {
    expect(toCard(LIVE_FIND, NOW)!.unsure).toBe(false); // its own caution says it
    expect(toCard({ ...LIVE_FIND, cautions: [] }, NOW)!.unsure).toBe(true);
    expect(toCard({ ...LIVE_FIND, cautions: ["18+"] }, NOW)!.unsure).toBe(true);
    expect(toCard(GRILL, NOW)!.unsure).toBe(false);
  });

  it("puts what is in another area apart, only when an area was asked for", () => {
    const cards = toCards([ROOFTOP, GRILL, { ...GIG, area: undefined }], NOW);
    const names = (g: { title: string }[]) => g.map((c) => c.title);
    const areas = ["Westlands", "Kilimani", "Karen"];
    for (const said of ["Westlands", "Near Westlands", "near westlands"]) {
      const { here, further } = byArea(cards, ["Rooftop", said], areas);
      expect([names(here), names(further)]).toEqual([["Test Rooftop", "Test Jazz Night"], ["Test Grill"]]);
    }
    expect(byArea(cards, ["Rooftop", "Tonight"], areas).further).toEqual([]);
    expect(byArea(cards, [], areas).further).toEqual([]);
  });

  it("keeps a source whose address is not a web address, without the link", () => {
    const c = toCard({ ...ROOFTOP, sources: [{ url: "data:text/html,x", label: "Venue page", seenAt: "not a date" }] }, NOW)!;
    expect(c.proof).toEqual({ text: "Checked 2h ago · the venue page", href: null });
  });

  it(`names one of many sources and draws at most ${MAX_CARDS} cards`, () => {
    const many = { ...ROOFTOP, sources: Array.from({ length: 9 }, (_, i) => ({ url: `https://example.test/${i}`, label: `Source ${i}`, seenAt: NOW.toISOString() })) };
    expect(toCard(many, NOW)!.proof.text.match(/·/g)).toHaveLength(1);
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
    const more = [{ kind: "message_venue" as const, url: "https://wa.me/254700000000?text=Hello" }, { kind: "directions" as const, url: "https://example.test/way" }];
    // Ours have both on their own page; a find from the web has no page here.
    expect([toCard({ ...GRILL, actions: more }, NOW)!].map((x) => [x.messageHref, x.directionsHref])).toEqual([[null, null]]);
    const msg = toCard({ ...LIVE_FIND, actions: more }, NOW)!;
    expect([msg.messageHref, msg.directionsHref]).toEqual(["https://wa.me/254700000000?text=Hello", "https://example.test/way"]);
    expect(toCard({ ...LIVE_FIND, actions: [{ kind: "message_venue", url: "javascript:void(0)" }] }, NOW)!.messageHref).toBeNull();
  });

  it("reads an event's time, a place never gets one", () => {
    expect(toCard(GIG, NOW)!.meta).toBe("Tonight · 8pm · Test Rooftop · Westlands · Free");
    expect(toCard({ ...GIG, startsAt: "garbage" }, NOW)!.meta).toBe("Test Rooftop · Westlands · Free");
    expect(toCard({ ...ROOFTOP, startsAt: GIG.startsAt }, NOW)!.meta).toBe("Rooftop bar · Westlands · about KSh 1,500 a head");
  });

  it("words the price", () => {
    expect(priceWords(0)).toBe("Free");
    expect(priceWords(1500)).toBe("From KSh 1,500");
    expect(priceWords(1500, "place")).toBe("about KSh 1,500 a head"); // U46
    expect([priceWords(undefined), priceWords(-5), priceWords(Number.NaN)]).toEqual([null, null, null]);
  });
});
