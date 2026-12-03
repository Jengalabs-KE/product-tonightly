import type { Hono } from "hono";
import type { Deps } from "../../deps";
import { blockHandlers } from "../blocks/routes";
import { mountTakeRoutes, type TakeHandlers } from "./binder";
import { takeDidYouGoHandlers } from "./didyougo";
import { takeModerationHandlers } from "./moderation";
import { takeSocialHandlers } from "./social";
import { takeCoreHandlers } from "./takes";

/** Every handler of the Takes module, keyed by route name (see contract.ts). */
export const takeHandlers: TakeHandlers = {
  ...takeCoreHandlers,
  ...takeSocialHandlers,
  ...takeModerationHandlers,
  ...takeDidYouGoHandlers,
  ...blockHandlers, // modules/blocks: block, unblock, list (routes are in contract.ts)
};

/** The one line `src/app.ts` needs until the routes move into packages/contracts (README). */
export function mountTakes(app: Hono, deps: Deps): void {
  mountTakeRoutes(app, deps, takeHandlers);
}

export { takeRoutes } from "./contract";
export { refreshTrust, refreshWeights, runTakesNightly } from "./trust-sweep";
