/**
 * One local server for a screenshot run: the app's web build on one port, and /api answered by the
 * made-up world (world.mjs). It listens on 127.0.0.1 only. `close()` stops this server and nothing
 * else; the runner never kills a process by name.
 */
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".ttf": "font/ttf", ".svg": "image/svg+xml", ".map": "application/json",
};

async function readBody(req) {
  const parts = [];
  for await (const p of req) parts.push(p);
  return Buffer.concat(parts).toString("utf8");
}

function send(res, status, value) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(value));
}

/**
 * @param {{ port: number, dist: string, getWorld: () => import("./world.mjs").World }} o
 * @returns {Promise<{ origin: string, close: () => Promise<void> }>}
 */
export async function startServer({ port, dist, getWorld }) {
  const origin = `http://127.0.0.1:${port}`;
  const root = normalize(dist);
  const server = createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? "/", origin);
      const world = getWorld();
      if (u.pathname === "/api/v1/events" && req.method === "POST") {
        // Usage events: accepted and dropped, so the app stays quiet and nothing is kept.
        const b = JSON.parse((await readBody(req)) || "{}");
        return send(res, 200, { accepted: Array.isArray(b.events) ? b.events.length : 0, duplicates: 0, rejected: 0, reasons: {} });
      }
      if (u.pathname === "/api/ask" && req.method === "POST") {
        // The fixture Tilly, streamed one event per line, as the live route does.
        const b = JSON.parse((await readBody(req)) || "{}");
        res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        await world.ask(
          { text: b.text, mode: b.mode, conversationId: b.conversationId, followUpOf: b.followUpOf, channel: b.channel },
          (e) => res.write(JSON.stringify(e) + "\n"),
        );
        return res.end();
      }
      if (u.pathname === "/api/ask/quota" && req.method === "GET") return send(res, 200, await world.askQuota());
      if (u.pathname === "/api/ask" || u.pathname.startsWith("/api/ask/")) return send(res, 404, { error: { code: "not_found", message: "No such endpoint." } });
      if (u.pathname === "/api" || u.pathname.startsWith("/api/")) {
        const hasBody = req.method !== "GET" && req.method !== "HEAD";
        const text = hasBody ? await readBody(req) : "";
        const headers = {};
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers[k] = v;
        const r = await world.api(`http://api.test${u.pathname.slice(4) || "/"}${u.search}`, { method: req.method, headers, body: text || undefined });
        res.writeHead(r.status, { "content-type": r.headers.get("content-type") ?? "application/json", "cache-control": "no-store" });
        return res.end(Buffer.from(await r.arrayBuffer()));
      }
      // Static files from the web build; anything else is the single-page app.
      let file = normalize(join(root, decodeURIComponent(u.pathname)));
      if (file !== root && !file.startsWith(root + sep)) return send(res, 400, { error: "bad path" });
      const s = await stat(file).catch(() => null);
      if (!s || s.isDirectory()) file = join(root, "index.html");
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
      res.end(await readFile(file));
    } catch (e) {
      send(res, 500, { error: e instanceof Error ? e.message : "error" });
    }
  });
  await new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", ok);
  });
  return {
    origin,
    close: () => new Promise((done) => {
      server.close(() => done());
      server.closeAllConnections();
    }),
  };
}
