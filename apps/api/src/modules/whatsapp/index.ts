import type { Hono } from "hono";
import type { Config } from "../../config";
import type { Deps } from "../../deps";
import { conflict } from "../../lib/errors";
import { loadWhatsappConfig, type WhatsappConfig } from "./config";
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

/** What server-main mounts: all of WhatsApp with WA_WITH_API=1, and without it what the venue pages need. */
export function mountWhatsappFor(app: Hono, deps: Deps, config: Config, env: NodeJS.ProcessEnv = process.env): void {
  if (env.WA_WITH_API === "1") mountWhatsapp(app, deps, loadWhatsappConfig(config, env));
  else mountWhatsappOff(app, deps, config);
}

/**
 * WhatsApp not mounted: the venue pages are told so, and show nothing about claims or WhatsApp. A venue still reads
 * its claims (its pages open by them) and its booking setting, and can withdraw or turn off.
 * Starting anything that needs WhatsApp is refused in words. No webhook, and nothing is sent.
 */
function mountWhatsappOff(app: Hono, deps: Deps, config: Config): void {
  const on = whatsappHandlers(loadWhatsappConfig(config, { WA_ENABLED: "0" }));
  const soon = (words: string) => async (): Promise<never> => {
    throw conflict("conflict", words);
  };
  const r = whatsappRoutes;
  mountExtraRoutes(
    app,
    deps,
    {
      venueClaimsOpen: r.venueClaimsOpen,
      listMyVenueClaims: r.listMyVenueClaims,
      withdrawVenueClaim: r.withdrawVenueClaim,
      getVenueWhatsapp: r.getVenueWhatsapp,
      deleteVenueWhatsapp: r.deleteVenueWhatsapp,
      startVenueClaim: r.startVenueClaim,
      newVenueClaimCode: r.newVenueClaimCode,
      putVenueWhatsapp: r.putVenueWhatsapp,
    },
    {
      venueClaimsOpen: async () => ({ open: false }),
      listMyVenueClaims: on.listMyVenueClaims,
      withdrawVenueClaim: on.withdrawVenueClaim,
      getVenueWhatsapp: on.getVenueWhatsapp,
      deleteVenueWhatsapp: on.deleteVenueWhatsapp,
      startVenueClaim: soon("Claims open soon."),
      newVenueClaimCode: soon("Claims open soon."),
      putVenueWhatsapp: soon("Booking requests by WhatsApp open soon."),
    },
  );
}
