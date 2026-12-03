import type { Hono } from "hono";
import type { Deps } from "../../deps";
import { mountPrivacyRoutes } from "./binder";
import { privacyHandlers } from "./routes";

/**
 * The one line `src/app.ts` needs: `mountPrivacy(app, deps)` in `buildApp`, and `privacy: privacyRoutes`
 * in `extraRouteTables` (the route-table test then counts these routes). README, "Hand-over".
 */
export function mountPrivacy(app: Hono, deps: Deps): void {
  mountPrivacyRoutes(app, deps, privacyHandlers);
}

export { privacyRoutes, DELETION_GRACE_DAYS } from "./contract";
export { privacyHandlers } from "./routes";
