/**
 * An in-memory stand-in for apps/api's party routes (B31), for screen tests. Answers follow
 * packages/contracts (the test client validates every answer). It keeps the API's two visibility
 * rules the screens rely on: the preview never carries the address, and a party is readable only by
 * its host, a guest who answered it, or someone holding its own link code.
 */
import { fakeApi } from "@/src/shell/__tests__/fakeApi";

export const ME = "7d4e79da-7d92-406c-b496-ccbc7378f047";
export const STRANGER = "9c1e2f3a-4b5c-4d6e-8f70-8192a3b4c5d6";

export interface Rsvp {
  answer: "going" | "maybe" | "cant"; accepted: boolean; plusOnes: number; at: string;
  declined?: boolean; name?: string; kind?: "member" | "guest"; answers?: Record<string, string>;
}

interface Row {
  planId: string; linkCode: string; hostId: string; title: string; type: string; planDate: string; window: { start: string; end: string };
  address: string | null; plusOnesAllowed: number; adultsOnly: boolean; approvalNeeded: boolean; showGuestList: boolean; questions: string[];
  status: "open" | "over" | "cancelled"; rsvps: Map<string, Rsvp>;
}

let seq = 0;
const uuid = () => `bbbbbbbb-cccc-4ddd-8eee-${(++seq).toString(16).padStart(12, "0")}`;
const code = () => `PTY${(++seq).toString(36).toUpperCase().padStart(5, "0")}`;

export function fakePartyApi() {
  const auth = fakeApi({ newAccount: false });
  const parties = new Map<string, Row>();
  const calls: Array<{ method: string; path: string; body: unknown; query: string }> = [];
  /** Set to hold the next writes until `release` is called; `lose` takes the write and loses the answer. */
  let gate: Promise<void> | null = null;
  let gateFor = "";
  let lose = false;
  let noList = false;
  let failWith: { status: number; code: string; message: string } | "offline" | null = null;

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const err = (status: number, c: string, message: string) => json(status, { error: { code: c, message } });

  const counts = (p: Row) => {
    const c = { going: 0, maybe: 0, cant: 0, waiting: 0, plusOnes: 0 };
    for (const r of p.rsvps.values()) {
      if (r.declined) continue;
      if (r.answer !== "cant" && !r.accepted) c.waiting++;
      else c[r.answer]++;
      if (r.answer === "going" && r.accepted) c.plusOnes += r.plusOnes;
    }
    return c;
  };
  const preview = (p: Row) => ({
    planId: p.planId, title: p.title, type: p.type, hostFirstName: "Amani", planDate: p.planDate, window: p.window, areaName: null, cover: null,
    adultsOnly: p.adultsOnly, plusOnesAllowed: p.plusOnesAllowed, rsvpDeadline: null, questions: p.questions, approvalNeeded: p.approvalNeeded,
    joinable: p.status === "open", rsvpOpen: p.status === "open", goingCount: counts(p).going + counts(p).plusOnes, status: p.status,
  });
  const view = (p: Row, me: string) => {
    const host = p.hostId === me;
    const r = p.rsvps.get(me) ?? null;
    const accepted = !!r && r.accepted && r.answer !== "cant";
    return {
      party: preview(p),
      role: host ? "host" : "guest",
      rsvp: r ? { answer: r.answer, accepted: r.accepted, declined: !!r.declined, answers: r.answers ?? {}, plusOnes: r.plusOnes, updatedAt: r.at } : null,
      address: host || (accepted && p.status !== "cancelled") ? p.address : null,
      venue: null,
      whoIsGoing: null,
      host: host ? { linkCode: p.linkCode, linkOn: true, maxGuests: null, showGuestList: p.showGuestList, counts: counts(p) } : null,
    };
  };

  function handle(method: string, path: string, body: Record<string, unknown> | undefined, me: string, q: URLSearchParams): Response {
    const seg = path.split("/").filter(Boolean);
    if (path === "/parties" && method === "POST") {
      const p: Row = {
        planId: uuid(), linkCode: code(), hostId: me, title: String(body!.title), type: String(body!.type), planDate: String(body!.planDate),
        window: body!.window as Row["window"], address: (body!.address as string | undefined) ?? null, plusOnesAllowed: Number(body!.plusOnesAllowed ?? 0),
        adultsOnly: !!body!.adultsOnly, approvalNeeded: !!body!.approvalNeeded, showGuestList: !!body!.showGuestList, questions: (body!.questions as string[]) ?? [],
        status: "open", rsvps: new Map(),
      };
      parties.set(p.planId, p);
      return json(201, view(p, me));
    }
    if (path === "/parties" && method === "GET") {
      const mine = [...parties.values()].filter((p) => p.hostId === me || p.rsvps.has(me)).sort((a, b) => a.planDate.localeCompare(b.planDate));
      return json(200, { parties: mine.map((p) => ({ planId: p.planId, title: p.title, planDate: p.planDate, window: p.window, status: p.status, role: p.hostId === me ? "host" : "guest", answer: p.rsvps.get(me)?.answer ?? null })) });
    }
    if (seg[0] === "parties" && seg[1] === "link" && seg[2]) {
      const p = [...parties.values()].find((x) => x.linkCode === seg[2]);
      return p ? json(200, preview(p)) : err(404, "not_found", "This link has expired.");
    }
    if (seg[0] === "parties" && seg[1] && seg.length === 2 && method === "GET") {
      const p = parties.get(seg[1]);
      // The API's rule: the host, a guest who answered, or someone holding this party's own link code.
      if (!p || !(p.hostId === me || p.rsvps.has(me) || q.get("linkCode") === p.linkCode)) return err(404, "not_found", "No such party.");
      return json(200, view(p, me));
    }
    // The host's list and decisions, and calling it off: the API's rules (apps/api/src/modules/parties/routes.ts).
    const hosted = seg[0] === "parties" && seg[1] ? parties.get(seg[1]) : undefined;
    if (hosted && seg.length > 2) {
      if (hosted.hostId !== me) return err(404, "not_found", "No such party.");
      const row = (userId: string, r: Rsvp) => ({
        userId, firstName: r.name ?? null, kind: r.kind ?? "member", answer: r.answer, accepted: r.accepted, declined: !!r.declined, plusOnes: r.plusOnes,
        answers: r.answers ?? {}, confirmed18Plus: false, answeredAt: r.at,
      });
      if (seg[2] === "guests" && method === "GET") return json(200, { guests: [...hosted.rsvps].map(([k, r]) => row(k, r)), counts: counts(hosted) });
      if (seg[2] === "guests" && seg[4] === "decision" && method === "POST") {
        const r = hosted.rsvps.get(seg[3]!);
        if (!r) return err(404, "not_found", "That person isn't on the guest list any more.");
        const standing = r.accepted ? "let_in" : r.declined ? "refused" : "waiting";
        if (standing === (body!.accept ? "let_in" : "refused")) return json(200, row(seg[3]!, r));
        if (body!.was && body!.was !== standing) return err(409, "conflict", standing === "let_in" ? "They were already let in from another phone." : "Not this time was already chosen on another phone.");
        if (body!.accept && r.answer === "cant") return err(409, "conflict", "They can't come any more, so there is nobody to let in.");
        r.accepted = !!body!.accept;
        r.declined = !body!.accept;
        return json(200, row(seg[3]!, r));
      }
      if (seg[2] === "cancel" && method === "POST") {
        hosted.status = "cancelled";
        return json(200, view(hosted, me));
      }
    }
    return err(404, "not_found", `No route ${method} ${path} in the party fake.`);
  }

  const fetchImpl = (async (url: string, init?: RequestInit) => {
    const u = new URL(url, "http://api.test");
    const path = u.pathname.replace(/^\/api/, "");
    if (path.startsWith("/auth") || path.startsWith("/me")) return auth.fetch(url, init);
    if (noList && path.endsWith("/guests")) throw new TypeError("Network request failed");
    if (failWith === "offline") throw new TypeError("Network request failed");
    if (failWith) return err(failWith.status, failWith.code, failWith.message);
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body, query: u.search });
    const held = method === "POST" && path.includes(gateFor);
    if (gate && held) await gate;
    if (lose && method === "POST" && !(gateFor && held)) {
      lose = false;
      handle(method, path, body, ME, u.searchParams);
      throw new TypeError("Network request failed");
    }
    return handle(method, path, body, ME, u.searchParams);
  }) as typeof fetch;

  return {
    auth,
    fetch: fetchImpl,
    calls,
    parties,
    /** Holds every write (or only those about this guest) until the function it returns is called. */
    hold(only = "") {
      gateFor = only;
      let go = () => {};
      gate = new Promise((r) => { go = () => { gate = null; gateFor = ""; r(); }; });
      return go;
    },
    /** The guest list alone can't be read. */
    listFails(on: boolean) {
      noList = on;
    },
    /** The next write is taken by the server, and its answer never arrives. */
    loseNextAnswer() {
      lose = true;
    },
    /** Every party call fails this way until cleared (null). */
    fail(f: typeof failWith) {
      failWith = f;
    },
    /** Someone else's party, which this account never answered. */
    seedOthers(title = "Someone else's party") {
      const p: Row = {
        planId: uuid(), linkCode: code(), hostId: STRANGER, title, type: "house_party", planDate: "2030-01-05",
        window: { start: "2030-01-05T19:00:00+03:00", end: "2030-01-05T23:00:00+03:00" }, address: "Hidden Court, Kilimani", plusOnesAllowed: 0,
        adultsOnly: false, approvalNeeded: true, showGuestList: false, questions: [], status: "open", rsvps: new Map(),
      };
      parties.set(p.planId, p);
      return p;
    },
  };
}
