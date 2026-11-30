import { loadConfig } from "./config";
import { runtimeDeps } from "./runtime";
import { Worker } from "./worker/worker";

const config = loadConfig();
const deps = runtimeDeps(config, "worker");
const worker = new Worker(deps);
worker.start();
deps.log.info("worker started", { workerId: config.workerId, pid: process.pid });

function shutdown() {
  worker.stop();
  void deps.db.close().then(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
