/**
 * The API with the notify drain (B42 step 2).
 *
 * Starts the API (`buildApp`, every module but WhatsApp, which `modules/whatsapp/server-main.ts`
 * mounts) and, in the same process, a worker for the notify jobs only: `notify.drain` (every minute,
 * and at once whenever a notification is queued), receipts, reminders, the review nudge, alerts and
 * Thursday ideas. The worker claims only the kinds it has handlers for, so it runs safely beside
 * `src/worker.ts`, which keeps every other job. One process on one free host is enough for the beta
 * (zero spend). Set NOTIFY_WORKER=0 to run the API alone.
 *
 * The build ships this file as dist/server.js (scripts/entries.mjs), so `npm start` has the drain.
 * WhatsApp: set WA_WITH_API=1 to mount it here, once, in the same process (it is not mounted by
 * buildApp). It then needs WA_PHONE_HASH_PEPPER and WA_CONTACT_VAULT_KEY: settings are required, no
 * defaults, and the API does not start without them. Do not also run modules/whatsapp/server-main.ts on the same port.
 * With WA_WITH_API not set, none of those settings is needed: the venue pages work and show nothing about claims or
 * WhatsApp (GET /venue-claims/open says false).
 *
 * Run: tsx src/server-main.ts  (port from API_PORT; locally 5180-5189 only)
 */
import { serve } from "@hono/node-server";
import { buildApp } from "./app";
import { loadConfig } from "./config";
import { notifyJobHandlers } from "./modules/system/notify";
import { mountWhatsappFor, restWhileOff } from "./modules/whatsapp";
import { endOpenDoorSessions } from "./modules/auth/testers";
import { runtimeDeps } from "./runtime";
import { Worker } from "./worker/worker";

const config = loadConfig();
const deps = runtimeDeps(config, "api");
const app = buildApp(deps);
mountWhatsappFor(app, deps, config);
// Tester codes on: older sign-ins end before the first call is answered. If this fails, the API does not start.
await endOpenDoorSessions(deps);
const server = serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  deps.log.info("api listening", { host: info.address, port: info.port, env: config.env, pid: process.pid });
});

const notifyWorker = process.env.NOTIFY_WORKER === "0" ? null : new Worker({ ...deps, config: { ...config, workerId: `${config.workerId}-notify` } }, notifyJobHandlers(deps), {});
notifyWorker?.start();
if (notifyWorker) deps.log.info("notify worker started", { workerId: `${config.workerId}-notify` });

// WhatsApp off (WA_ENABLED not 1): jobs left for its worker rest until it is on again. On: they are woken.
const stopRest = restWhileOff(deps, config);

function shutdown() {
  stopRest();
  notifyWorker?.stop();
  server.close();
  void deps.db.close().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
