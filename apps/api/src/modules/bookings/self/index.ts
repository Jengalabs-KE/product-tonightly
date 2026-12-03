import type { Hono } from "hono";
import type { Deps } from "../../../deps";
import { standingApprovalHandlers } from "../../approvals/standing";
import { mountSelfBookingRoutes, type SelfHandlers } from "./binder";
import { deskHandlers } from "./desk";
import { selfBookingHandlers } from "./routes";

/** Every G4 handler, keyed by route name (packages/contracts/src/bookings.ts). */
export const g4Handlers: SelfHandlers = {
  ...selfBookingHandlers,
  ...standingApprovalHandlers,
  ...deskHandlers,
};

/** The one line `src/app.ts` needs until the routes move into packages/contracts (README). */
export function mountSelfBookings(app: Hono, deps: Deps): void {
  mountSelfBookingRoutes(app, deps, g4Handlers);
}

export { selfBookingRoutes } from "./contract";
