import type { Hono } from "hono";
import type { Deps } from "../../deps";
import { mountAskRoutes } from "./binder";
import { askRoutes } from "./contract";
import { askHandlers } from "./routes";
import { mountAskStream } from "./stream";

/**
 * Tilly in the API (B28): `POST /ask` (streamed), the quota, feedback, voice upload and Take helper
 * routes, and Tilly's picks for a Plan. The one line `src/app.ts` needs (STATUS request to B09):
 *
 *   mountAsk(app, deps);   // after mountRoutes, before app.notFound
 */
export function mountAsk(app: Hono, deps: Deps): void {
  mountAskStream(app, deps);
  mountAskRoutes(app, deps, askRoutes, askHandlers);
}

export { askRoutes, type AskStreamEvent } from "./contract";
export { askRuntime, setAskRuntime } from "./runtime";
export { TillySubmissionReader } from "./reader";
export { sweepVoiceNotes } from "./voice";
