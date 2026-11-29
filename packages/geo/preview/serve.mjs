// Tiny static server for the style preview. Port 5180 (repo rule: 5180–5189).
// Run from packages/geo: node preview/serve.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { syntheticTile } from "./synthetic.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.argv[2] ?? 5180);
if (port < 5180 || port > 5189) throw new Error("Use a port from 5180 to 5189");

const routes = {
  "/": "preview/index.html",
  "/vendor/maplibre-gl.js": "node_modules/maplibre-gl/dist/maplibre-gl.js",
  "/vendor/maplibre-gl.css": "node_modules/maplibre-gl/dist/maplibre-gl.css",
  "/vendor/pmtiles.js": "node_modules/pmtiles/dist/pmtiles.js",
  "/style/light.json": "style/light.json",
  "/style/dark.json": "style/dark.json",
  "/data/areas.geojson": "data/areas.geojson",
};
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".geojson": "application/geo+json" };

createServer(async (req, res) => {
  const pathname = new URL(req.url ?? "/", "http://x").pathname;
  const tile = pathname.match(/^\/synthetic\/(\d+)\/(\d+)\/(\d+)\.pbf$/);
  if (tile) {
    const [z, x, y] = tile.slice(1).map(Number);
    return res.writeHead(200, { "content-type": "application/x-protobuf" }).end(syntheticTile(z, x, y));
  }
  const path = routes[pathname];
  if (!path) return res.writeHead(404).end("not found");
  try {
    const body = await readFile(normalize(join(root, path)));
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`Map preview on http://127.0.0.1:${port}/`));
