// A tiny stand-in for the API's real guest routes (`/guest/plans/:linkCode`), for browser checks of
// the guest page in "staging" mode, where the local mock is off. It keeps the contract's rules and
// records every call, so a test can prove the page talked to these routes (and with which header).
// Made-up plans and names only. Run: node fake-api.mjs <port>
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.argv[2] ?? 5187);
const ID = (n) => `00000000-0000-4000-8000-00000000000${n}`;
const FIRST = { pitchId: ID(1), name: "Test Kitchen One", meta: "Grill · KSh 2,000" };
const SECOND = { pitchId: ID(2), name: "Test Garden Two", meta: "Garden bar · KSh 1,200" };
const WIN = { start: "2026-12-04T17:00:00.000Z", end: "2026-12-04T20:00:00.000Z" };

const seedPlans = () => ({
  REALROUTE1: { status: "voting", mode: "simple", places: [FIRST, SECOND], seeded: 2 },
  REALLOCKED: { status: "locked", mode: "simple", places: [FIRST, SECOND], seeded: 3, winner: FIRST },
  REALFULL01: { status: "voting", mode: "simple", places: [FIRST, SECOND], seeded: 2, full: true },
  REALRSVP01: { status: "locked", mode: "simple", shape: "rsvp", places: [FIRST], seeded: 2, winner: FIRST },
  REALDONE01: { status: "happened", mode: "simple", places: [FIRST, SECOND], seeded: 3, winner: FIRST },
  // REALOFF001 and any other code: no such link (404 link_gone), like a link switched off.
});

let PLANS = seedPlans();
let calls = [];
let guests = new Map(); // `${code}:${tokenHash}` -> { name, state, pick }
const hash = (t) => createHash("sha256").update(t).digest("hex");

const cardOf = (code, plan, g) => ({
  planId: `plan-${code.toLowerCase()}`, status: plan.status, mode: plan.mode, shape: plan.shape ?? "pick_place", title: "Dinner", area: "Westlands",
  date: "2026-12-04", window: WIN, cutoff: null, organiser: "Nia",
  inCount: plan.seeded + [...guests.entries()].filter(([k, v]) => k.startsWith(`${code}:`) && v.state === "in").length,
  options: plan.places.map((p) => ({
    pitchId: p.pitchId, name: p.name, meta: p.meta, photoUrl: null,
    counts: { in: p === FIRST ? plan.seeded : 0, maybe: 0, pass: 0 }, mine: g?.pick === p.pitchId && g.state !== "out" ? "in" : null, picked: g?.pick === p.pitchId && g.state !== "out",
  })),
  winner: plan.winner ? { pitchId: plan.winner.pitchId, name: plan.winner.name, meta: plan.winner.meta, photoUrl: null, why: null } : null,
  you: g ? { firstName: g.name, state: g.state } : null,
  names: g && g.state === "in" ? ["Wanjiru", "Kamau", ...(g.name === "Guest" ? [] : [g.name])] : null,
  plusGuests: 0,
});

const send = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
};
const error = (res, status, code) => send(res, status, { error: { code, message: code } });

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (url.pathname === "/__ping") return send(res, 200, { ok: true });
  if (url.pathname === "/__calls") return send(res, 200, calls);
  if (url.pathname === "/__reset") { calls = []; guests = new Map(); PLANS = seedPlans(); return send(res, 200, { ok: true }); }
  // The organiser locks a plan after guests joined (tests only): /__lock?code=REALROUTE1
  if (url.pathname === "/__lock") {
    const p = PLANS[url.searchParams.get("code") ?? ""];
    if (!p) return error(res, 404, "not_found");
    p.status = "locked";
    p.winner = FIRST;
    return send(res, 200, { ok: true });
  }
  const m = /^\/guest\/plans\/([A-Za-z0-9_-]{6,16})(?:\/(join|vote|answer|name))?$/.exec(url.pathname);
  if (!m) return error(res, 404, "not_found");
  const [, code, action] = m;
  let body = null;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (chunks.length) body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const token = req.headers["x-guest-token"] ?? null;
  calls.push({ method: req.method, path: url.pathname, token, body });

  const plan = PLANS[code];
  if (!plan) return error(res, 404, "link_gone");
  const g = token ? guests.get(`${code}:${hash(token)}`) : null;
  if (token && !g) return error(res, 401, "guest_token_invalid");
  const open = plan.status === "voting" || plan.status === "gathering";
  // As the API: join, in or out and a name stay open after the lock; only the vote closes.
  const takesPeople = plan.status !== "happened";

  if (!action && req.method === "GET") return send(res, 200, cardOf(code, plan, g));
  if (action === "join" && req.method === "POST") {
    if (!takesPeople) return error(res, 409, "plan_closed");
    if (plan.full) return error(res, 409, "plan_full");
    const t = `gst_${randomBytes(18).toString("base64url")}`;
    const guest = { name: body?.firstName ?? "Guest", state: "in", pick: null };
    guests.set(`${code}:${hash(t)}`, guest);
    return send(res, 201, { token: t, card: cardOf(code, plan, guest) });
  }
  if (!g) return error(res, 401, "guest_token_invalid");
  if (!takesPeople) return error(res, 409, "plan_closed");
  if (action === "vote" && req.method === "PUT") {
    if (plan.shape === "rsvp") return error(res, 409, "conflict"); // "just say you're in"
    if (!open) return error(res, 409, "plan_closed");
    if (!plan.places.some((p) => p.pitchId === body?.pitchId)) return error(res, 400, "bad_request");
    g.pick = body.value === "in" ? body.pitchId : null;
    if (body.value === "in") g.state = "in";
    return send(res, 200, cardOf(code, plan, g));
  }
  if (action === "answer" && req.method === "PUT") {
    if (body?.state === "out") g.pick = null; // out clears the pick, also after the lock
    g.state = body.state;
    return send(res, 200, cardOf(code, plan, g));
  }
  if (action === "name" && req.method === "PUT") {
    g.name = body.firstName;
    return send(res, 200, cardOf(code, plan, g));
  }
  return error(res, 405, "not_found");
}).listen(PORT, "127.0.0.1");
