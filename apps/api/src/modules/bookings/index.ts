import type { Hono } from "hono";
import type { Deps } from "../../deps";
import { mountAgentBookingRoutes, type AgentHandlers } from "./binder";
import { agentDeskHandlers } from "./desk";
import { agentOrganiserHandlers } from "./routes";

/** Every booking agent handler, keyed by route name (`contract.ts`). */
export const agentBookingHandlers: AgentHandlers = {
  ...agentOrganiserHandlers,
  ...agentDeskHandlers,
};

/** The one line `src/app.ts` needs until the routes move into packages/contracts (README). */
export function mountAgentBookings(app: Hono, deps: Deps): void {
  mountAgentBookingRoutes(app, deps, agentBookingHandlers);
}

export { agentBookingRoutes } from "./contract";
export { configureBookingAgent, handleGatewayEvent } from "./store";
