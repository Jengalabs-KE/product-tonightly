// Made-up venues and a made-up Tilly stream for the Ask tests. No real people, places or phone numbers.
// `tillyFetch` stands in for the network: it answers `POST /ask` the way the API does (newline-delimited
// JSON, in the API's order), and records every call so a test can check what was sent and where.
import type { AskAnswer, AskOption } from "../src/consumer/lib/ask";

export const NOW = new Date("2026-12-05T15:00:00Z"); // Saturday, 18:00 in Nairobi
export const PLACE_ID = "11111111-1111-4111-8111-111111111111";
export const PLACE2_ID = "22222222-2222-4222-8222-222222222222";
export const EVENT_ID = "33333333-3333-4333-8333-333333333333";
export const RUN_ID = "99999999-9999-4999-8999-999999999999";

const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();

export const ROOFTOP: AskOption = {
  refId: PLACE_ID,
  origin: "database",
  kind: "place",
  title: "Test Rooftop",
  category: "drinks",
  subtitle: "Rooftop bar",
  area: "Westlands",
  priceFromKes: 1500,
  why: "Rooftop in Westlands · from KSh 1,500 · open tonight",
  trust: "verified",
  freshness: { checkedAt: hoursAgo(2), label: "checked 2h ago" },
  sources: [
    { url: "https://example.test/test-rooftop", label: "Venue page", seenAt: hoursAgo(2) },
    { url: "https://example.test/maps/test-rooftop", label: "Map listing", seenAt: hoursAgo(30) },
  ],
  cautions: [],
  actions: [{ kind: "plan_this" }, { kind: "directions", url: "https://example.test/directions/test-rooftop" }, { kind: "save" }],
};

export const GRILL: AskOption = {
  refId: PLACE2_ID,
  origin: "database",
  kind: "place",
  title: "Test Grill",
  category: "food",
  subtitle: "Nyama choma",
  area: "Kilimani",
  why: "Grill in Kilimani",
  trust: "found",
  freshness: { checkedAt: hoursAgo(50), label: "checked 2 days ago" },
  sources: [{ url: "https://example.test/test-grill", label: "Venue page", seenAt: hoursAgo(50) }],
  cautions: ["Opening hours not confirmed."],
  actions: [{ kind: "plan_this" }, { kind: "request_table", route: "whatsapp_request" }, { kind: "save" }],
};

export const GIG: AskOption = {
  refId: EVENT_ID,
  origin: "database",
  kind: "event",
  title: "Test Jazz Night",
  category: "nightlife",
  subtitle: "Live music",
  venueName: "Test Rooftop",
  area: "Westlands",
  startsAt: "2026-12-05T17:00:00Z", // 20:00 in Nairobi
  priceFromKes: 0,
  why: "Live music tonight at Test Rooftop",
  trust: "found",
  freshness: { checkedAt: hoursAgo(1), label: "checked 1h ago" },
  sources: [{ url: "https://example.test/tickets/jazz", label: "Ticket page", seenAt: hoursAgo(1) }],
  cautions: [],
  actions: [{ kind: "plan_this" }, { kind: "tickets", url: "https://example.test/tickets/jazz" }, { kind: "save" }],
};

/** A find from the web that is not in our records: no id of ours, so no Plan, Save or detail page. */
export const LIVE_FIND: AskOption = {
  refId: "live:test-pop-up",
  origin: "live",
  kind: "event",
  title: "Test Pop-up Market",
  venueName: "Test Garden",
  area: "Karen",
  startsAt: "2026-12-06T07:00:00Z",
  why: "Karen · seen on organiser page",
  trust: "unconfirmed",
  freshness: { checkedAt: hoursAgo(3), label: "checked 3h ago" },
  sources: [{ url: "https://example.test/pop-up", label: "Organiser page", seenAt: hoursAgo(3) }],
  cautions: ["Unconfirmed: check the link before you go."],
  actions: [{ kind: "plan_this" }, { kind: "save" }],
};

export const answerOf = (options: AskOption[], patch: Partial<Extract<AskAnswer, { kind: "options" }>> = {}): AskAnswer => ({
  runId: RUN_ID,
  kind: "options",
  intro: `I found ${options.length} options in our listings.`,
  options,
  notes: [],
  searched: "Searched our places and events",
  leftOut: undefined,
  followUps: ["Cheaper"],
  ...patch,
});

/** The lines the API streams for an answer, in its order. */
export function streamLines(answer: unknown): string[] {
  const quota = { asksLeft: 9, asksPerDay: 10, liveLeft: 0, livePerDay: 0 };
  return [
    { type: "run", runId: RUN_ID, quota },
    { type: "understood", summary: ["Rooftop", "Tonight"] },
    { type: "searching", step: "ours" },
    { type: "options", level: 1, options: [] },
    { type: "answer", answer, quota },
  ].map((l) => JSON.stringify(l));
}

export interface Call {
  url: string;
  method: string | undefined;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** A body that arrives in awkward pieces, as a real stream can: each chunk is cut at `size` bytes. */
export function chunked(text: string, size: number): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return new ReadableStream({
    pull(controller) {
      if (at >= bytes.length) return controller.close();
      controller.enqueue(bytes.slice(at, at + size));
      at += size;
    },
  });
}

/** The network, as a fixture. `reply` makes the Response for one call. */
export function tillyFetch(reply: (call: Call) => Response) {
  const calls: Call[] = [];
  const fn = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const call: Call = {
      url: String(input),
      method: init?.method,
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {},
    };
    calls.push(call);
    return reply(call);
  };
  return { fn, calls };
}

export const ndjson = (lines: string[], size = 64) =>
  new Response(chunked(lines.join("\n") + "\n", size), { status: 200, headers: { "content-type": "application/x-ndjson; charset=utf-8" } });
