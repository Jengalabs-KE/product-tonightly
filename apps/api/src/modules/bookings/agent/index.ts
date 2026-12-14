import type { Hono } from "hono";
import type { Deps } from "../../../deps";
import { mountTillyBookingRoutes } from "./binder";
import { tillyBookingHandlers } from "./routes";

/** The one line `src/app.ts` needs until the routes move into packages/contracts (README). */
export function mountTillyBookings(app: Hono, deps: Deps): void {
  mountTillyBookingRoutes(app, deps, tillyBookingHandlers);
}

export { tillyBookingRoutes } from "./contract";
export { agentJobHandlers } from "./jobs";
