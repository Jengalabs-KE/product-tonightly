import type { Hono } from "hono";
import type { Deps } from "../../deps";
import type { WhatsappConfig } from "./config";
import { whatsappRoutes } from "./contract";
import { mountExtraRoutes } from "./mount";
import { whatsappHandlers } from "./routes";
import { mountWhatsappWebhook } from "./webhook";

export { loadWhatsappConfig, type WhatsappConfig } from "./config";
export { whatsappRoutes } from "./contract";
export { enqueueWhatsapp, type WhatsappCommand, whatsappJobHandlers, whatsappNotifyOutbox, queueTimers } from "./jobs";
export { WhatsappRuntime } from "./runtime";

/**
 * Everything B22 adds to the API: the Meta webhook and the routes in contract.ts. One line in
 * apps/api/src/app.ts (B09's route table, requested in STATUS.md): `mountWhatsapp(app, deps, waConfig)`
 * before `app.notFound`.
 */
export function mountWhatsapp(app: Hono, deps: Deps, cfg: WhatsappConfig): void {
  mountWhatsappWebhook(app, deps, cfg);
  mountExtraRoutes(app, deps, whatsappRoutes, whatsappHandlers(cfg));
}
