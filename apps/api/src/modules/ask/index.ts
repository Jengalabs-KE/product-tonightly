import type { RouteDef } from "@tonightly/contracts";
import type { Hono } from "hono";
import { z } from "zod";
import type { Deps } from "../../deps";
import { mountAskRoutes } from "./binder";
import { AskBody, askRoutes } from "./contract";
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

/**
 * The streamed `POST /ask`, as a route table of one, so the route table (src/app.ts, B42) can list it:
 * its answer is newline-delimited JSON events (contract.ts `AskStreamEvent`), not one JSON body.
 */
export const askStreamRoutes = {
  askStream: {
    method: "POST", path: "/ask", access: "public", limit: "chat", body: AskBody, response: z.unknown(), status: 200,
    summary: "Ask Tilly: the answer as a stream of newline-delimited JSON events.",
  },
} as const satisfies Record<string, RouteDef>;
