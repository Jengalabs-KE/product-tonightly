/**
 * B17's developer preview on ONE port: the app's web build plus the real API (apps/api) in this
 * process, on a PRIVATE database, with the routes B17 calls that are not in B09's route table yet:
 *
 * - B30 Takes: the real module, mounted with its own `mountTakes` (B09 request 1 in STATUS.md).
 * - B24 notification settings and Activity: the real `services/notify` functions behind B24's
 *   contract shapes.
 * - Proposed routes (Seen feed, uploads, voice drafts, data export, account deletion, blocks):
 *   DEV STAND-INS written here so the screens can be seen and checked. They are not the real
 *   thing; the owners in STATUS.md build those.
 *
 *   TEST_DB_NAME=tonightly_b17 bash apps/api/scripts/test-db.sh
 *   WEB_TEST_DB=tonightly_b17 npx tsx apps/web/src/consumer/e2e/setup/build-db.ts   (places and events)
 *   EXPO_PUBLIC_TAKES_PHOTO_BASE=/__dev/files pnpm --filter @tonightly/mobile build:web
 *   node --import ../api/node_modules/tsx/dist/esm/index.mjs src/features/me/dev/preview-b17.mjs
 *
 * Dev-only routes: GET /__dev/last-code?phone=…, POST /__dev/seed-user?id=<user id> (fills the
 * database for that account), PUT /__dev/upload/<token>, GET /__dev/files/<path>,
 * GET /__dev/exports/<token>.json. Never point it at the shared `postgres` database.
 */
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApp } from "../../../../../api/src/app.ts";
import { loadConfig } from "../../../../../api/src/config.ts";
import { connect } from "../../../../../api/src/lib/db.ts";
import { JoseIdTokenVerifier, MemoryStorage, MockSmsProvider, jsonLogger } from "../../../../../api/src/lib/providers.ts";
import { makeDeps } from "../../../../../api/src/deps.ts";
import { verifyAccessToken } from "../../../../../api/src/modules/auth/tokens.ts";
import { endSessions } from "../../../../../api/src/modules/auth/sessions.ts";
import { mountTakes } from "../../../../../api/src/modules/takes/index.ts";
import { connect as notifyConnect, getSettings, listActivity, markOpened, updateSetting } from "../../../../../../services/notify/src/index.ts";
import { seedDemo } from "./seed.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PREVIEW_PORT ?? 5186);
const DB = process.env.PREVIEW_DB ?? "tonightly_b17";
const DIST = resolve(process.env.PREVIEW_DIST ?? join(here, "../../../../dist"));

if (PORT < 5180 || PORT > 5189) throw new Error("preview port must be in 5180-5189");
if (!/^[a-z_][a-z0-9_]{2,40}$/.test(DB) || DB === "postgres") throw new Error("PREVIEW_DB must be a private database, never postgres");

const url = `postgresql://postgres:postgres@127.0.0.1:54422/${DB}`;
const config = loadConfig({ TONIGHTLY_ENV: "local", API_PORT: String(PORT), DATABASE_URL: url, TRUST_PROXY: "1" });
const sms = new MockSmsProvider();
const db = connect(config.databaseUrl, { max: 6 });
const ndb = notifyConnect(url, { max: 2 });
const deps = makeDeps({ config, db, sms, idTokens: JoseIdTokenVerifier.fromConfig(config), storage: new MemoryStorage(), log: jsonLogger("preview-b17") });
const api = buildApp(deps);
mountTakes(api, deps);

const files = new Map(); // path -> { type, bytes }
const uploads = new Map(); // token -> { path, type, userId }
const exportsByToken = new Map(); // token -> { userId, requestId }

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml" };

async function body(req) {
  const parts = [];
  for await (const p of req) parts.push(p);
  return Buffer.concat(parts);
}
function json(res, status, value) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
  return true;
}
const err = (res, status, code, message) => json(res, status, { error: { code, message } });
async function who(req) {
  const h = req.headers.authorization ?? "";
  const claims = h.startsWith("Bearer ") ? await verifyAccessToken(config, h.slice(7)) : null;
  if (!claims) return null;
  const [s] = await db.sql`select 1 from public.api_sessions where id = ${claims.sid} and revoked_at is null`;
  return s ? claims : null;
}
const dateOnly = (d) => new Date(d).toISOString().slice(0, 10);
const request = (r, extra = {}) => ({
  id: r.id, type: r.type, status: r.status, createdAt: new Date(r.createdAt).toISOString(), dueDate: dateOnly(r.dueDate),
  downloadUrl: null, downloadExpiresAt: null, ...extra,
});

/** Calls the in-process API as the same person (to reuse B30's Take view and privacy rules). */
async function inner(path, auth) {
  const r = await api.fetch(new Request(`http://api.local${path}`, { headers: { authorization: auth, "x-forwarded-for": "127.0.0.1", "x-device-id": "preview-b17" } }));
  return r.ok ? r.json() : null;
}

/** Stand-ins and B24's routes. Returns true when it answered. */
async function extra(req, res, path, search) {
  const m = req.method;
  const user = await who(req);
  const need = () => (user ? true : (err(res, 401, "unauthorised", "Sign in first."), false));

  // B32's batch route is not in B09's table yet: accept track() batches so the app stays quiet.
  if (path === "/v1/events" && m === "POST") {
    const b = JSON.parse((await body(req)).toString() || "{}");
    return json(res, 200, { accepted: Array.isArray(b.events) ? b.events.length : 0, duplicates: 0, rejected: 0, reasons: {} });
  }

  // B24 (real functions behind the contract) --------------------------------------------------
  if (path === "/me/notification-settings" && m === "GET") return need() && json(res, 200, await getSettings(ndb, user.sub));
  let mm = /^\/me\/notification-settings\/([a-z_]+)$/.exec(path);
  if (mm && m === "PUT") {
    if (!need()) return true;
    try {
      return json(res, 200, await updateSetting(ndb, user.sub, mm[1], JSON.parse((await body(req)).toString() || "{}")));
    } catch (e) {
      return err(res, 400, "bad_request", e.message);
    }
  }
  if (path === "/me/activity" && m === "GET") {
    if (!need()) return true;
    const page = await listActivity(ndb, user.sub, { before: search.get("before") ?? undefined, limit: Number(search.get("limit") ?? 30) });
    return json(res, 200, { items: page.items.map((i) => ({ ...i, at: new Date(i.at).toISOString() })), nextBefore: page.nextBefore });
  }
  mm = /^\/me\/notifications\/([0-9a-f-]{36})\/opened$/.exec(path);
  if (mm && m === "POST") return need() && (await markOpened(ndb, user.sub, mm[1]), json(res, 200, { ok: true }));

  // Stand-in: the Seen feed ----------------------------------------------------------------------
  if (path === "/me/seen" && m === "GET") {
    if (!need()) return true;
    const page = Number(search.get("page") ?? 0);
    const follows = await db.sql`select followed_id from public.follows where follower_id = ${user.sub}`;
    const cold = follows.length === 0;
    const rows = cold
      ? await db.sql`select 'take' as kind, k.id, k.created_at as at from public.takes k join public.users u on u.id = k.author_id
                     where k.status = 'live' and k.deleted_at is null and u.trust_score >= 0.6 order by k.created_at desc limit 10 offset ${page * 10}`
      : await db.sql`(select 'take' as kind, k.id, k.created_at as at from public.takes k join public.follows f on f.followed_id = k.author_id and f.follower_id = ${user.sub}
                      where k.status = 'live' and k.deleted_at is null and k.created_at > now() - interval '14 days')
                     union all
                     (select 'visit', v.id, (v.visit_date + time '20:00') at time zone 'Africa/Nairobi' from public.visits v join public.follows f on f.followed_id = v.user_id and f.follower_id = ${user.sub}
                      where v.shared and v.visit_date > current_date - 14)
                     order by at desc limit 10 offset ${page * 10}`;
    const items = [];
    for (const r of rows) {
      if (r.kind === "take") {
        const t = await inner(`/takes/${r.id}`, req.headers.authorization);
        if (!t) continue;
        const pid = t.take.target.placeId;
        const [p] = pid ? await db.sql`select name, category from public.places where id = ${pid}` : [];
        items.push({ kind: "take", id: r.id, at: new Date(r.at).toISOString(), take: t.take, name: p?.name ?? "A place", category: p?.category ?? null, why: null });
      } else {
        const [v] = await db.sql`select v.id, v.user_id, v.place_id, v.visit_date, u.first_name, u.handle, u.photo_path, p.name, p.category, p.subcategory, a.name as area
                                 from public.visits v join public.users u on u.id = v.user_id join public.places p on p.id = v.place_id left join public.areas a on a.id = p.area_id where v.id = ${r.id}`;
        if (!v) continue;
        items.push({ kind: "visit", id: v.id, at: new Date(r.at).toISOString(), who: { id: v.userId, handle: v.handle, firstName: v.firstName, photoPath: v.photoPath },
          target: { kind: "place", placeId: v.placeId }, name: v.name, category: v.category, meta: [v.subcategory, v.area].filter(Boolean).join(" · ") || null, withCount: 2, visitDate: dateOnly(v.visitDate) });
      }
    }
    return json(res, 200, { items, coldStart: cold, nextPage: rows.length === 10 ? page + 1 : null });
  }

  // Stand-in: uploads and voice drafts -----------------------------------------------------------
  if (path === "/me/uploads" && m === "POST") {
    if (!need()) return true;
    const b = JSON.parse((await body(req)).toString() || "{}");
    const token = randomUUID();
    const ext = b.contentType === "image/jpeg" ? "jpg" : "m4a";
    const p = `${user.sub}/${randomUUID()}.${ext}`;
    uploads.set(token, { path: p, type: b.contentType, userId: user.sub });
    return json(res, 200, { uploadUrl: `/__dev/upload/${token}`, method: "PUT", headers: {}, path: p, expiresAt: new Date(Date.now() + 600_000).toISOString() });
  }
  if (path === "/takes/drafts" && m === "POST") {
    if (!need()) return true;
    const b = JSON.parse((await body(req)).toString() || "{}");
    const transcript = "Eh, the nyama choma was really good, like proper soft. Service ilikuwa slow mwanzo but the band made the night.";
    const text = "The nyama choma was really good, properly tender. Service was slow at first, but the band made the night.";
    const [d] = await db.sql`insert into public.take_drafts (author_id, transcript, draft_text, suggested, audio_path)
                             values (${user.sub}, ${transcript}, ${text}, ${db.sql.json({ overall: 4.5, tags: ["live-band"] })}, ${b.audioPath}) returning id, created_at`;
    return json(res, 201, { draft: { id: d.id, transcript, text, language: "en", suggested: { overall: 4.5, criteria: { food: 5, service: 3 }, tags: ["live-band"] }, expiresAt: new Date(Date.now() + 7 * 86400_000).toISOString() } });
  }

  // Stand-in: data rights (B37's module) ---------------------------------------------------------
  if (path === "/me/data-requests" && m === "GET") {
    if (!need()) return true;
    const rows = await db.sql`select id, type, status, created_at, due_date from public.data_requests where user_id = ${user.sub} order by created_at desc`;
    return json(res, 200, { requests: rows.map((r) => {
      const tok = [...exportsByToken.entries()].find(([, v]) => v.requestId === r.id)?.[0];
      return request(r, r.status === "done" && tok ? { downloadUrl: `/__dev/exports/${tok}.json`, downloadExpiresAt: new Date(Date.now() + 86400_000).toISOString() } : {});
    }) });
  }
  if (path === "/me/data-requests/export" && m === "POST") {
    if (!need()) return true;
    const [r] = await db.sql`insert into public.data_requests (user_id, type, status, done_date) values (${user.sub}, 'export', 'done', current_date) returning id, type, status, created_at, due_date`;
    const tok = randomUUID();
    exportsByToken.set(tok, { userId: user.sub, requestId: r.id });
    return json(res, 201, { request: request(r, { downloadUrl: `/__dev/exports/${tok}.json`, downloadExpiresAt: new Date(Date.now() + 86400_000).toISOString() }) });
  }
  if (path === "/me/delete" && m === "POST") {
    if (!need()) return true;
    const b = JSON.parse((await body(req)).toString() || "{}");
    if (b.confirm !== "DELETE") return err(res, 400, "bad_request", "Type DELETE to confirm.");
    const out = await db.service(user.sub, async (tx) => {
      const [r] = await tx`insert into public.data_requests (user_id, type, detail, due_date) values (${user.sub}, 'delete', ${tx.json({ keep_takes: !!b.keepTakes })}, current_date + 13)
                           returning id, type, status, created_at, due_date`;
      await tx`update public.users set deleted_at = now() + interval '13 days' where id = ${user.sub}`;
      await endSessions(tx, { userId: user.sub }, "account");
      return r;
    });
    return json(res, 200, { request: request(out), deletesBy: dateOnly(out.dueDate) });
  }

  // Stand-in: blocks -------------------------------------------------------------------------------
  if (path === "/me/blocks" && m === "GET") {
    if (!need()) return true;
    const rows = await db.sql`select u.id, u.handle, u.first_name, u.photo_path, b.created_at from public.blocks b join public.users u on u.id = b.blocked_id where b.blocker_id = ${user.sub} order by b.created_at desc`;
    return json(res, 200, { blocked: rows.map((r) => ({ id: r.id, handle: r.handle, firstName: r.firstName, photoPath: r.photoPath, blockedAt: new Date(r.createdAt).toISOString() })) });
  }
  mm = /^\/users\/([0-9a-f-]{36})\/block$/.exec(path);
  if (mm && (m === "PUT" || m === "DELETE")) {
    if (!need()) return true;
    if (mm[1] === user.sub) return err(res, 400, "bad_request", "You can't block yourself.");
    if (m === "PUT") {
      await db.sql`insert into public.blocks (blocker_id, blocked_id) values (${user.sub}, ${mm[1]}) on conflict do nothing`;
      await db.sql`delete from public.follows where (follower_id = ${user.sub} and followed_id = ${mm[1]}) or (follower_id = ${mm[1]} and followed_id = ${user.sub})`;
    } else await db.sql`delete from public.blocks where blocker_id = ${user.sub} and blocked_id = ${mm[1]}`;
    return json(res, 200, { blocked: m === "PUT" });
  }
  return false;
}

const server = createServer(async (req, res) => {
  try {
    const u = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
    if (u.pathname === "/__dev/last-code") return json(res, 200, { code: sms.lastCode(u.searchParams.get("phone") ?? "") ?? null });
    // The walk reads the signed-in account from the browser and seeds it (local, private database only).
    if (u.pathname === "/__dev/seed-user" && req.method === "POST") {
      const id = u.searchParams.get("id") ?? "";
      if (!/^[0-9a-f-]{36}$/.test(id)) return err(res, 400, "bad_request", "id");
      return json(res, 200, await seedDemo(db.sql, id));
    }
    let mm = /^\/__dev\/upload\/([0-9a-f-]{36})$/.exec(u.pathname);
    if (mm && req.method === "PUT") {
      const up = uploads.get(mm[1]);
      if (!up) return err(res, 404, "not_found", "Unknown upload.");
      uploads.delete(mm[1]);
      files.set(up.path, { type: up.type, bytes: await body(req) });
      res.writeHead(200);
      return res.end();
    }
    if (u.pathname.startsWith("/__dev/files/")) {
      const f = files.get(decodeURIComponent(u.pathname.slice("/__dev/files/".length)));
      if (!f) return err(res, 404, "not_found", "No such file.");
      res.writeHead(200, { "content-type": f.type });
      return res.end(f.bytes);
    }
    mm = /^\/__dev\/exports\/([0-9a-f-]{36})\.json$/.exec(u.pathname);
    if (mm) {
      const e = exportsByToken.get(mm[1]);
      if (!e) return err(res, 404, "not_found", "This link has expired.");
      const [row] = await db.sql`select private.export_user_data(${e.userId}) as data`;
      res.writeHead(200, { "content-type": "application/json", "content-disposition": "attachment; filename=plansy-data.json" });
      return res.end(JSON.stringify(row.exportUserData ?? row.data, null, 2));
    }
    if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
      const path = u.pathname.slice(4) || "/";
      if (await extra(req, res, path, u.searchParams)) return;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
      headers.set("x-forwarded-for", "127.0.0.1");
      const hasBody = req.method !== "GET" && req.method !== "HEAD";
      const r = await api.fetch(new Request(`http://api.local${path}${u.search}`, { method: req.method, headers, body: hasBody ? await body(req) : undefined }));
      const out = Buffer.from(await r.arrayBuffer());
      const h = {};
      r.headers.forEach((v, k) => (h[k] = v));
      res.writeHead(r.status, h);
      return res.end(out);
    }
    let file = normalize(join(DIST, decodeURIComponent(u.pathname)));
    if (file !== DIST && !file.startsWith(DIST + sep)) return json(res, 400, { error: "bad path" });
    const s = await stat(file).catch(() => null);
    if (!s || s.isDirectory()) file = join(DIST, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(await readFile(file));
  } catch (e) {
    console.error(e);
    if (res.headersSent) res.end();
    else json(res, 500, { error: { code: "internal", message: e instanceof Error ? e.message : "error" } });
  }
});

server.listen(PORT, "127.0.0.1", () => console.log(`B17 preview on http://127.0.0.1:${PORT} (pid ${process.pid}, database ${DB}, build ${DIST})`));
const stop = () => server.close(() => void Promise.all([db.close(), ndb.sql.end()]).then(() => process.exit(0)));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
