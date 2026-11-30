import { serve } from "@hono/node-server";
import { buildApp } from "./app";
import { loadConfig } from "./config";
import { runtimeDeps } from "./runtime";

const config = loadConfig();
const deps = runtimeDeps(config, "api");
const app = buildApp(deps);
const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  deps.log.info("api listening", { host: info.address, port: info.port, env: config.env, pid: process.pid });
});

function shutdown() {
  server.close();
  void deps.db.close().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
