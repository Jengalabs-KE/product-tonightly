import { CONTRACT_VERSION } from "@tonightly/contracts";
import { iso } from "../../lib/db";
import { handler, type Handlers } from "../../lib/http";
import { ENGINE_VERSION } from "../plans/engine";

export const systemHandlers: Handlers = {
  health: handler("health", async ({ deps }) => {
    try {
      const [r] = await deps.db.service(null, (tx) => tx<{ seen: Date | null; now: Date }[]>`
        select (select max(seen_at) from public.worker_heartbeats) as seen, now() as now`);
      return { ok: true, database: "ok" as const, workerSeenAt: iso(r!.seen), time: r!.now.toISOString() };
    } catch {
      return { ok: false, database: "down" as const, workerSeenAt: null, time: new Date().toISOString() };
    }
  }),

  version: handler("version", async ({ deps }) => ({
    name: "tonightly-api" as const,
    version: deps.config.version,
    commit: deps.config.commit,
    contract: CONTRACT_VERSION,
    engine: ENGINE_VERSION,
  })),
};

// B42 step 2: notifications (B24) and upload links, each in its own file.
export { notifyHandlers } from "./notify";
export { uploadHandlers } from "./uploads";
