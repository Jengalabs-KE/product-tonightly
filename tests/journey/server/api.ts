/**
 * The journey test's API: the real app, the real job worker and the real notify drain in one process,
 * with test senders only. Sign-in codes go to a file (JOURNEY_SMS_FILE) that the browser test reads,
 * pushes go to a mock, and nothing is sent to anyone.
 *
 * Run from apps/api (the runner does this): tsx ../../tests/journey/server/api.ts
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { buildApp } from "../../../apps/api/src/app";
import { loadConfig } from "../../../apps/api/src/config";
import { makeDeps } from "../../../apps/api/src/deps";
import { connect } from "../../../apps/api/src/lib/db";
import { JoseIdTokenVerifier, jsonLogger, MemoryStorage, MockSmsProvider } from "../../../apps/api/src/lib/providers";
import { notifyJobHandlers } from "../../../apps/api/src/modules/system/notify";
import { MockPush } from "../../../apps/api/src/modules/whatsapp/notify-lib";
import { Worker } from "../../../apps/api/src/worker/worker";

const smsFile = process.env.JOURNEY_SMS_FILE;
if (!smsFile) throw new Error("JOURNEY_SMS_FILE is not set");
const config = loadConfig();
if (config.env !== "local") throw new Error("the journey API runs with TONIGHTLY_ENV=local only");

if (process.env.JOURNEY_PID_FILE) writeFileSync(process.env.JOURNEY_PID_FILE, String(process.pid));

const log = jsonLogger("journey-api");
const sms = new MockSmsProvider((m) => {
  const code = /\b(\d{6})\b/.exec(m.body)?.[1];
  appendFileSync(smsFile, `${JSON.stringify({ to: m.to, code })}\n`);
});
const deps = makeDeps({
  config,
  db: connect(config.databaseUrl),
  sms,
  idTokens: JoseIdTokenVerifier.fromConfig(config),
  storage: new MemoryStorage(),
  log,
});

const require = createRequire(new URL("../../../apps/api/package.json", import.meta.url));
const { serve } = require("@hono/node-server") as typeof import("../../../apps/api/node_modules/@hono/node-server");
const app = buildApp(deps);
const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  log.info("api listening", { port: info.port, pid: process.pid });
});

const worker = new Worker(deps);
const notifyWorker = new Worker({ ...deps, config: { ...config, workerId: `${config.workerId}-notify` } }, notifyJobHandlers(deps, new MockPush()), {});
worker.start();
notifyWorker.start();

function shutdown() {
  worker.stop();
  notifyWorker.stop();
  server.close();
  void deps.db.close().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
