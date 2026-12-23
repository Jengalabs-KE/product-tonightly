import { serve } from "@hono/node-server";
import { buildApp } from "./app";
import { loadConfig } from "./config";
import { endOpenDoorSessions } from "./modules/auth/testers";
import { runtimeDeps } from "./runtime";

const config = loadConfig();
const deps = runtimeDeps(config, "api");
const app = buildApp(deps);
// Tester codes on: older sign-ins end before the first call is answered. If this fails, the API does not start.
await endOpenDoorSessions(deps);
const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  deps.log.info("api listening", { host: info.address, port: info.port, env: config.env, pid: process.pid });
});

function shutdown() {
  server.close();
  void deps.db.close().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
