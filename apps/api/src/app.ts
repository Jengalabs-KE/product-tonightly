import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import type { Deps } from "./deps";
import { ApiError } from "./lib/errors";
import { errorResponse, mountRoutes, type Handlers } from "./lib/http";
import { approvalHandlers } from "./modules/approvals/routes";
import { authHandlers } from "./modules/auth/routes";
import { chatHandlers } from "./modules/chat/routes";
import { consentHandlers } from "./modules/consents/routes";
import { crewHandlers } from "./modules/crews/routes";
import { followHandlers } from "./modules/follows/routes";
import { guestHandlers } from "./modules/guests/routes";
import { partyHandlers } from "./modules/parties/routes";
import { pitchHandlers } from "./modules/pitches/routes";
import { placeHandlers } from "./modules/places/routes";
import { planHandlers } from "./modules/plans/routes";
import { saveHandlers } from "./modules/saves/routes";
import { submissionHandlers } from "./modules/submissions/routes";
import { systemHandlers } from "./modules/system/routes";
import { userHandlers } from "./modules/users/routes";
import { voteHandlers } from "./modules/votes/routes";

/**
 * The route table. One line per module. Modules owned by other workstreams (whatsapp B22,
 * ask B28, bookings B29, takes B30, parties and submissions B31, privacy B37) add their
 * handlers here with a one-line change through B09's owner.
 */
export const allHandlers: Handlers = {
  ...systemHandlers,
  ...authHandlers,
  ...userHandlers,
  ...consentHandlers,
  ...crewHandlers,
  ...planHandlers,
  ...pitchHandlers,
  ...voteHandlers,
  ...chatHandlers,
  ...saveHandlers,
  ...followHandlers,
  ...placeHandlers,
  ...approvalHandlers,
  ...guestHandlers, // guest page v2
  ...partyHandlers, // B31
  ...submissionHandlers, // B31
};

export interface AppOptions {
  corsOrigins?: string[];
}

export function buildApp(deps: Deps, opts: AppOptions = {}): Hono {
  const app = new Hono();
  app.use("*", async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
    c.header("x-content-type-options", "nosniff");
    c.header("referrer-policy", "no-referrer");
  });
  app.use(
    "*",
    cors({
      origin: opts.corsOrigins ?? Array.from({ length: 10 }, (_, i) => `http://127.0.0.1:${5180 + i}`),
      allowHeaders: ["authorization", "content-type", "x-device-id"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      maxAge: 600,
    }),
  );
  app.use("*", bodyLimit({ maxSize: 64 * 1024, onError: (c) => errorResponse(deps, c, new ApiError(413 as 400, "bad_request", "That request is too big.")) }));
  mountRoutes(app, deps, allHandlers);
  app.notFound((c) => errorResponse(deps, c, new ApiError(404, "not_found", "No such endpoint.")));
  app.onError((e, c) => errorResponse(deps, c, e));
  return app;
}
