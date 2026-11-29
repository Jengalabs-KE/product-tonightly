// Serves gallery/dist on http://127.0.0.1:5183 (preview ports are 5180-5189).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../gallery/dist");
const port = Number(process.env.PORT ?? 5183);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = resolve(root, path || "index.html");
  if (!file.startsWith(root)) return res.writeHead(403).end();
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`Gallery on http://127.0.0.1:${port} (pid ${process.pid})`));
