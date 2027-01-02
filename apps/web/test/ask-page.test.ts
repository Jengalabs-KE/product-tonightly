// The Ask page asks Tilly and draws her cards with their sources (pex43). The network is a fixture:
// every call is recorded, and the test fails if anything but Tilly's own call is made.
// Here the answer is drawn from Tilly's reply without a browser; who the Ask is sent as, and what the
// mounted page does, is in ask-signed-in.test.tsx.
import { readFileSync } from "node:fs";
import * as React from "react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askTilly } from "../src/consumer/lib/ask";
import { API_URL } from "../src/consumer/lib/config";
import { EVENT_ID, GIG, GRILL, LIVE_FIND, NOW, PLACE2_ID, PLACE_ID, ROOFTOP, RUN_ID, answerOf, ndjson, streamLines, tillyFetch, type Call } from "./ask-fixture";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "loading", me: null }, getToken: async () => null, signOut: async () => undefined }),
  deviceId: () => "web-made-up",
  hadSession: false,
}));
// Save and Report use the sign-in session in the browser; here they are markers.
vi.mock("@/src/consumer/components/PlaceActions", () => ({
  SaveButton: ({ target }: { target: Record<string, string> }) => createElement("button", { "data-save": Object.values(target).join(":") }, "Save"),
  ReportProblem: () => createElement("button", { "data-report": "1" }, "Report a problem"),
}));

// apps/web's own vitest config turns .tsx into the classic JSX form (it has no `jsx: automatic`, and this
// part may not change it), which needs `React` in scope. Next uses the automatic form, so the page itself
// does not import React. Setting it here keeps these page tests inside `pnpm --filter @tonightly/web test`.
(globalThis as { React?: unknown }).React = React;

const { default: AskPage } = await import("../app/(consumer)/ask/page");
const { AskAnswerView } = await import("../app/(consumer)/ask/AskAnswer");

let net: ReturnType<typeof tillyFetch>;
let fetchSpy: ReturnType<typeof vi.fn>;

function install(reply: (call: Call) => Response) {
  net = tillyFetch(reply);
  fetchSpy = vi.fn(net.fn);
  vi.stubGlobal("fetch", fetchSpy);
}
const answering = (answer: unknown) => install(() => ndjson(streamLines(answer)));

async function ask(q: string | undefined) {
  vi.setSystemTime(NOW);
  const page = renderToStaticMarkup(await AskPage({ searchParams: Promise.resolve(q === undefined ? {} : { q }) }));
  if (!page.includes('id="ask-again"')) return page; // too short: the page asks nothing
  const result = await askTilly(q!, { baseUrl: API_URL, fetch: (input, init) => fetch(input, init), conversationId: "conv-1", deviceId: "web-made-up" });
  return page + renderToStaticMarkup(createElement(AskAnswerView, { result, now: NOW, who: "visitor" }));
}
/** The markup of each card, split at the card's own opening tag. */
const cardsOf = (html: string) => html.split("<article").slice(1).map((c) => "<article" + c.split("</article>")[0] + "</article>");
const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the page shows Tilly's cards, each with its source", () => {
  it("draws every card of the answer, best first, and each card lists its sources", async () => {
    answering(answerOf([ROOFTOP, GRILL, GIG]));
    const html = await ask("rooftop for 6 tonight in Westlands");
    const cards = cardsOf(html);
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => /data-card="([^"]+)"/.exec(c)![1])).toEqual([PLACE_ID, PLACE2_ID, EVENT_ID]);
    // Tilly's pick is the first card; the rest sit under "Also worth a look".
    // Straight apostrophe: the F-2 spec looks the heading up as "Tilly's pick".
    expect(html).toContain("Tilly&#x27;s pick");
    expect(html.indexOf("Tilly&#x27;s pick")).toBeLessThan(html.indexOf("Test Rooftop"));
    expect(html.indexOf("Test Rooftop")).toBeLessThan(html.indexOf("Also worth a look"));
    expect(html).toContain("I found 3 options in our listings.");
    for (const c of cards) {
      expect(c).toContain('data-testid="card-sources"');
      expect(c).toMatch(/Checked \S+ (days )?ago · the [a-z]+ page/);
      expect(c.match(/ago/g)).toHaveLength(1);
    }
    // The first card has two sources: the first with a link stands there, once, with its own check time.
    expect(cards[0]).toContain("Checked 2h ago · the venue page");
    expect(hrefs(cards[0]!)).toContain("https://example.test/test-rooftop");
  });

  it("every card says when it was checked, or that it was not (F-2 spec)", async () => {
    answering(answerOf([ROOFTOP, GRILL, GIG]));
    const cards = cardsOf(await ask("rooftop tonight"));
    expect(cards).toHaveLength(3);
    for (const c of cards) expect(c).toMatch(/Checked \d+ ?[a-z]+ ago|Not checked/);
    expect(cards[0]).toContain("Checked 2h ago");
  });

  it("the quiet lines stand once under the whole list, also a long one, and are never cut", async () => {
    const lines = ["18 and over. If you've been drinking, get a ride home. Use a made-up ride app, a taxi, or a lift.", "Allergic to something? Tell the place before you order."];
    const many = Array.from({ length: 12 }, (_, i) => ({ ...GRILL, refId: `22222222-2222-4222-8222-${String(i).padStart(12, "0")}` }));
    answering({ ...answerOf([ROOFTOP, ...many]), goodToKnow: lines });
    const html = await ask("rooftop tonight");
    const under = html.slice(html.lastIndexOf("</article>"));
    expect(cardsOf(html)).toHaveLength(8); // the page draws at most eight
    for (const l of lines) {
      const drawn = l.replaceAll("'", "&#x27;");
      expect(html.split(drawn)).toHaveLength(2);
      expect(under).toContain(drawn);
    }
    const block = under.slice(under.indexOf("good-to-know"), under.indexOf("</div>", under.indexOf("good-to-know")));
    expect(block).not.toMatch(/truncate|clamp|ellipsis|nowrap|overflow|height|<details|hidden/i);
    answering(answerOf([ROOFTOP]));
    expect(await ask("rooftop tonight")).not.toContain("good-to-know");
  });

  it("with no place to show, the line about the ride still stands, once", async () => {
    const ride = "If you have been drinking, get a ride home. Use a made-up ride app, a taxi, or a lift.";
    answering({ runId: "33333333-3333-4333-8333-333333333333", kind: "no_results", levelReached: 1, cached: false, message: "Nothing on our list yet.", closest: [], notes: [], goodToKnow: [ride], feedback: "", followUps: [] });
    const html = await ask("late drinks in Karen");
    expect(cardsOf(html)).toHaveLength(0);
    expect(html.split(ride)).toHaveLength(2);
    expect(html.indexOf(ride)).toBeGreaterThan(html.indexOf("Nothing on our list yet."));
  });

  it("a card with no check time says Not checked", async () => {
    answering(answerOf([{ ...ROOFTOP, freshness: undefined }]));
    const [c] = cardsOf(await ask("rooftop tonight"));
    expect(c).toContain("Not checked");
  });

  it("shows trust, price, cautions and the event's time from the card's own data", async () => {
    answering(answerOf([ROOFTOP, GRILL, GIG]));
    const [rooftop, grill, gig] = cardsOf(await ask("rooftop tonight"));
    // Our own are told from a web find by the line about the source, not by a tag.
    expect(rooftop).not.toMatch(/Verified|Found/);
    expect(rooftop!.match(/Westlands/g)).toHaveLength(2); // the facts, and the whole sentence that says why
    expect(rooftop!.match(/1,500/g)).toHaveLength(1);
    expect(rooftop).toContain("about KSh 1,500 a head"); // U46: a place's figure is not its lowest price
    expect(grill).not.toContain("Unconfirmed");
    expect(grill).toContain("Opening hours not confirmed.");
    expect(gig).toContain("Tonight");
    expect(gig).toContain("Free");
    expect(gig).toContain("Test Rooftop");
  });

  it("links our own places and events to Plan, Save and their page, and tickets out", async () => {
    answering(answerOf([ROOFTOP, GIG]));
    const [rooftop, gig] = cardsOf(await ask("what's on tonight"));
    expect(hrefs(rooftop!)).toEqual(expect.arrayContaining([`/plans/new?placeId=${PLACE_ID}`, `/places/${PLACE_ID}/test-rooftop`]));
    // The way there is on the place's own page.
    expect(rooftop).not.toContain("Directions");
    expect(rooftop).toContain(`data-save="place:${PLACE_ID}"`);
    expect(hrefs(gig!)).toEqual(expect.arrayContaining([`/plans/new?eventId=${EVENT_ID}`, `/events/${EVENT_ID}/test-jazz-night`, "https://example.test/tickets/jazz"]));
    expect(gig).toContain("Get tickets");
  });

  it("gives a find from the web its source and caution, but no Plan, Save or page of ours", async () => {
    answering(answerOf([LIVE_FIND]));
    const [card] = cardsOf(await ask("pop up market this weekend"));
    expect(card).toContain("Test Pop-up Market");
    expect(card).toContain("Found on the organiser page, 3h ago");
    expect(card!.match(/Unconfirmed/g)).toHaveLength(1);
    expect(card).not.toMatch(/checked/i);
    expect(card).toContain("Unconfirmed: check the link before you go.");
    expect(card).not.toContain("/plans/new");
    expect(card).not.toContain("data-save");
    expect(card).not.toMatch(/href="\/(places|events)\//);
  });

  it("never shows a card with no source, and says so when none is left", async () => {
    answering(answerOf([{ ...ROOFTOP, sources: [] }, GRILL]));
    const html = await ask("rooftop");
    expect(cardsOf(html).map((c) => /data-card="([^"]+)"/.exec(c)![1])).toEqual([PLACE2_ID]);
    expect(html).not.toContain("Test Rooftop");

    answering(answerOf([{ ...ROOFTOP, sources: [] }, { ...GRILL, sources: [] }]));
    const none = await ask("rooftop");
    expect(cardsOf(none)).toHaveLength(0);
    expect(none).toContain("I couldn&#x27;t find a source for any of these, so I&#x27;m not showing them.");
    expect(none).not.toContain("I found 2 options");
  });

  it("links a source only when its address is a plain web address", async () => {
    const odd = { ...ROOFTOP, sources: [{ url: "javascript:alert(1)", label: "Venue page", seenAt: NOW.toISOString() }, { url: "https://example.test/ok", label: "Map listing", seenAt: NOW.toISOString() }], actions: [{ kind: "plan_this" as const }, { kind: "tickets" as const, url: "intent://x" }] };
    answering(answerOf([odd]));
    const [card] = cardsOf(await ask("rooftop"));
    expect(card).toContain("the map listing");
    expect(card).not.toContain("javascript:");
    expect(card).not.toContain("intent:");
    expect(hrefs(card!)).toContain("https://example.test/ok");
    expect(card).not.toContain("Get tickets");
  });

  it("shows Tilly's notes and what she searched, and offers the report link", async () => {
    answering(answerOf([ROOFTOP], { notes: ["These come from what we already know."], leftOut: "Left out 2 places that don't fit." }));
    const html = await ask("rooftop");
    expect(html).toContain("These come from what we already know.");
    expect(html).toContain("Searched our places and events");
    expect(html).toContain("Left out 2 places that don&#x27;t fit.");
    expect(html).toContain('data-report="1"');
  });

  it("shows the closest cards when nothing matches, and each still has its source", async () => {
    answering({ runId: RUN_ID, kind: "no_results", message: "Nothing matches all of that, but these are close.", closest: [GRILL], notes: [], offerAlert: true, feedback: "", followUps: [] });
    const html = await ask("rooftop for 40 in Karen");
    expect(html).toContain("Nothing matches all of that, but these are close.");
    expect(html).toContain("Closest we have");
    const cards = cardsOf(html);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toContain("the venue page");
  });

  it.each([
    ["clarify", { runId: RUN_ID, kind: "clarify", question: "Which night do you mean?", buttons: ["Tonight", "Saturday"] }, "Which night do you mean?"],
    ["off_topic", { runId: RUN_ID, kind: "off_topic", message: "I help with plans for the night." }, "I help with plans for the night."],
    ["refused", { runId: RUN_ID, kind: "refused", message: "I can't help with that." }, "I can&#x27;t help with that."],
    ["rate_limited", { runId: RUN_ID, kind: "rate_limited", message: "That's enough Asks for today." }, "That&#x27;s enough Asks for today."],
  ])("says what Tilly said for a %s answer", async (_kind, answer, words) => {
    answering(answer);
    const html = await ask("anything");
    expect(html).toContain(words);
    expect(cardsOf(html)).toHaveLength(0);
  });
});

describe("the empty page", () => {
  it("says what to ask for, and has four questions to start from, as the phone app has", async () => {
    const html = await ask(undefined);
    expect(html).toContain("Food, events, days out. I say how sure I am.");
    expect(html.match(/href="\/ask\?eg=\d"/g)).toHaveLength(4);
    expect(html).toContain('placeholder="Brunch for 6"');
  });

  it("hides the Ask field of the bar at the top: the page's own is the one", async () => {
    expect(await ask(undefined)).toContain("c-ask");
    expect(await ask("rooftop")).toContain('class="c-wrap c-ask"');
    const css = readFileSync(new URL("../app/(consumer)/ask/ask.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.c-page:has\(\.c-ask\) \.c-top-ask \{ display: none; \}/);
    expect(readFileSync(new URL("../app/(consumer)/ask/page.tsx", import.meta.url), "utf8")).toContain("c-tilly-mark");
  });
});

describe("the page runs no search of its own", () => {
  it("sends the words to Tilly's call and makes no other call", async () => {
    answering(answerOf([ROOFTOP]));
    await ask("rooftop for 6 tonight in Westlands");
    expect(net.calls).toHaveLength(1);
    const [call] = net.calls;
    expect(call!.url).toBe(`${API_URL.replace(/\/$/, "")}/ask`);
    expect(call!.method).toBe("POST");
    expect(call!.body).toMatchObject({ text: "rooftop for 6 tonight in Westlands", mode: "text", channel: "web" });
    expect(typeof call!.body.conversationId).toBe("string");
    // No place search, event list or any other route of the API.
    expect(net.calls.some((c) => /\/(places|events|explore)/.test(c.url))).toBe(false);
  });

  it("asks nothing for a request that is too short", async () => {
    answering(answerOf([ROOFTOP]));
    for (const q of [undefined, "", " ", "a"]) {
      const html = await ask(q);
      expect(html).toContain("Ask Tilly");
      expect(cardsOf(html)).toHaveLength(0);
    }
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("holds none of the old search code", () => {
    const page = readFileSync(new URL("../app/(consumer)/ask/page.tsx", import.meta.url), "utf8");
    for (const gone of ["searchPlaces", "listEvents", "serverApi", "orUnavailable", "parseAsk", "eventWheres"]) expect(page).not.toContain(gone);
  });
});

describe("no model call and no other network use", () => {
  it("calls only Tilly's address, whatever the answer holds", async () => {
    // An answer that carries addresses of every kind must not make the page fetch any of them.
    const rich = { ...ROOFTOP, actions: [{ kind: "tickets" as const, url: "https://model.example.test/v1/chat/completions" }], sources: [{ url: "https://search.example.test/q", label: "Venue page", seenAt: NOW.toISOString() }] };
    answering(answerOf([rich, GRILL, GIG, LIVE_FIND]));
    await ask("rooftop tonight");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(new URL(net.calls[0]!.url).origin).toBe(new URL(API_URL).origin);
  });

  it("holds no model key or model host in the page's files", () => {
    for (const f of ["../app/(consumer)/ask/page.tsx", "../app/(consumer)/ask/AskHeld.tsx", "../app/(consumer)/ask/AskAnswer.tsx", "../app/(consumer)/ask/TillyCard.tsx", "../app/(consumer)/ask/AskCard.tsx", "../app/(consumer)/ask/model.ts", "../src/consumer/lib/ask.ts"]) {
      const text = readFileSync(new URL(f, import.meta.url), "utf8");
      expect(text, f).not.toMatch(/TILLY_MODEL|API_KEY|chat\/completions|api\.openai|api\.anthropic/i);
    }
  });
});

describe("when Tilly cannot answer", () => {
  it.each([
    ["the call fails", () => install(() => { throw new Error("connection refused"); })],
    ["the API errors", () => install(() => new Response("nope", { status: 500 }))],
    ["the stream says error", () => install(() => ndjson([JSON.stringify({ type: "error", message: "I can't answer right now. You can still search our places and events." })]))],
    ["the stream ends with no answer", () => install(() => ndjson(streamLines(answerOf([ROOFTOP])).slice(0, 3)))],
  ])("shows a plain notice and no cards when %s", async (_why, setup) => {
    setup();
    const html = await ask("rooftop");
    expect(cardsOf(html)).toHaveLength(0);
    expect(html).toMatch(/can(&#x27;|')t answer right now/);
    expect(html).not.toContain("Tilly&#x27;s pick");
    expect(html).not.toContain("Try fewer words"); // the empty state is for answers, not for failures
  });

  it("says when the daily cap is used up", async () => {
    install(() => new Response("{}", { status: 429 }));
    expect(await ask("rooftop")).toContain("You have asked a lot today.");
  });
});
