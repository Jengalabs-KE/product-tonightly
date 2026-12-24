/**
 * The WhatsApp worker: its own process beside B09's worker, running only the WhatsApp jobs (inbox,
 * commands, the minute tick, the hourly sweep). Only the process holding the lease takes jobs; a
 * second one waits and takes over if the first stops. Run: tsx src/modules/whatsapp/worker-main.ts
 */
import { loadConfig } from "../../config";
import { runtimeDeps } from "../../runtime";
import { Worker } from "../../worker/worker";
import { loadWhatsappConfig, whatsappEnabled } from "./config";
import { startWhatsappWorker, whatsappJobHandlers } from "./jobs";
import { WhatsappRuntime } from "./runtime";

const config = loadConfig();
const deps = runtimeDeps(config, "whatsapp-worker");
if (!whatsappEnabled(config)) {
  deps.log.info("whatsapp off (WA_ENABLED=0): nothing to do", {});
  process.exit(0);
}
const wa = loadWhatsappConfig(config);
const rt = new WhatsappRuntime(deps, wa);
const stop = startWhatsappWorker(deps, rt, new Worker(deps, whatsappJobHandlers(rt), {}));
deps.log.info("whatsapp worker started", { workerId: config.workerId, pid: process.pid, live: wa.liveTransport, twoNumbers: Boolean(wa.gateway.venuePhoneNumberId) });

function shutdown() {
  void stop().finally(() => deps.db.close().then(() => process.exit(0)));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
