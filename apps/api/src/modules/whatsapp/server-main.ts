/**
 * The API with B22's routes, until app.ts mounts them (one line, requested in STATUS.md).
 * Run: tsx src/modules/whatsapp/server-main.ts  (port from API_PORT; locally 5180-5189 only)
 */
import { serve } from "@hono/node-server";
import { buildApp } from "../../app";
import { loadConfig } from "../../config";
import { runtimeDeps } from "../../runtime";
import { loadWhatsappConfig } from "./config";
import { mountWhatsapp } from "./index";

const config = loadConfig();
const deps = runtimeDeps(config, "api");
const app = buildApp(deps);
mountWhatsapp(app, deps, loadWhatsappConfig(config));
const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  deps.log.info("api listening (with whatsapp)", { host: info.address, port: info.port, env: config.env, pid: process.pid });
});
function shutdown() {
  server.close();
  void deps.db.close().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
