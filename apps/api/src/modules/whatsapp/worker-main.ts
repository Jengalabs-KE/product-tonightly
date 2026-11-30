/**
 * The WhatsApp worker: its own process beside B09's worker, running only the WhatsApp jobs (inbox,
 * commands, the minute tick, the hourly sweep). One holds the gateway at a time (the lease); start a
 * second for a quick take-over if the first stops. Run: tsx src/modules/whatsapp/worker-main.ts
 */
import { loadConfig } from "../../config";
import { runtimeDeps } from "../../runtime";
import { Worker } from "../../worker/worker";
import { loadWhatsappConfig } from "./config";
import { queueTimers, whatsappJobHandlers } from "./jobs";
import { WhatsappRuntime } from "./runtime";

const config = loadConfig();
const deps = runtimeDeps(config, "whatsapp-worker");
const wa = loadWhatsappConfig(config);
if (!wa.enabled) {
  deps.log.info("whatsapp off (WA_ENABLED=0): nothing to do", {});
  process.exit(0);
}
const rt = new WhatsappRuntime(deps, wa);
const worker = new Worker(deps, whatsappJobHandlers(rt), {});
let lastSweep = 0;
const timers = setInterval(() => {
  const sweep = Date.now() - lastSweep >= 3600_000;
  if (sweep) lastSweep = Date.now();
  void queueTimers(deps, { sweep }).catch((e) => deps.log.error("whatsapp timers", { error: e instanceof Error ? e.message.slice(0, 200) : "unknown" }));
}, 60_000);
worker.start();
deps.log.info("whatsapp worker started", { workerId: config.workerId, pid: process.pid, live: wa.liveTransport, twoNumbers: Boolean(wa.gateway.venuePhoneNumberId) });

function shutdown() {
  clearInterval(timers);
  worker.stop();
  void rt.stop().finally(() => deps.db.close().then(() => process.exit(0)));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
