import type { Hono } from "hono";
import type { Config } from "../../config";
import type { Deps } from "../../deps";
import { conflict } from "../../lib/errors";
import { loadWhatsappConfig, type WhatsappConfig } from "./config";
import { whatsappRoutes } from "./contract";
import { mountExtraRoutes } from "./mount";
import { knowNumbers } from "./held";
import { PhoneHasher } from "./lib";
import { venueOwnHandlers, whatsappHandlers } from "./routes";
import { mountWhatsappWebhook } from "./webhook";

export { loadWhatsappConfig, type WhatsappConfig } from "./config";
export { whatsappRoutes } from "./contract";
export { enqueueWhatsapp, type WhatsappCommand, whatsappJobHandlers, whatsappNotifyOutbox, queueTimers } from "./jobs";
export { restWhileOff } from "./rest";
export { WhatsappRuntime } from "./runtime";

/**
 * Everything B22 adds to the API: the Meta webhook and the routes in contract.ts. One line in
 * apps/api/src/app.ts (B09's route table, requested in STATUS.md): `mountWhatsapp(app, deps, waConfig)`
 * before `app.notFound`.
 */
export function mountWhatsapp(app: Hono, deps: Deps, cfg: WhatsappConfig): void {
  knowNumbers(deps, new PhoneHasher(cfg.gateway.phoneHashPepper));
  mountWhatsappWebhook(app, deps, cfg);
  mountExtraRoutes(app, deps, whatsappRoutes, whatsappHandlers(cfg));
}

/** What server-main mounts: all of WhatsApp with WA_WITH_API=1, and without it what the venue pages need. */
export function mountWhatsappFor(app: Hono, deps: Deps, config: Config, env: NodeJS.ProcessEnv = process.env): void {
  if (env.WA_WITH_API === "1") mountWhatsapp(app, deps, loadWhatsappConfig(config, env));
  else mountWhatsappOff(app, deps);
}

/**
 * WhatsApp not mounted: the venue pages are told so, and show nothing about claims or WhatsApp. A venue still reads
 * its claims (its pages open by them) and its booking setting, and can withdraw or turn off.
 * Starting anything that needs WhatsApp is refused in words. No webhook, and nothing is sent.
 * It reads no WhatsApp setting: with none of them present the API must still start.
 */
function mountWhatsappOff(app: Hono, deps: Deps): void {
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
      ...venueOwnHandlers,
      venueClaimsOpen: async () => ({ open: false }),
      startVenueClaim: soon("Claims open soon."),
      newVenueClaimCode: soon("Claims open soon."),
      putVenueWhatsapp: soon("Booking requests by WhatsApp open soon."),
    },
  );
}
