// Its own module, with no schema library behind it, so a web first screen can name the error
// without downloading every schema (the first-screen budget, apps/web/scripts).
import type { ErrorCode } from "./common";

export class ApiCallError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | "network",
    message: string,
    readonly retryAfterSeconds?: number,
    /** Field-level detail, when the API sends it (for example `livePlanId` on a repeat 409). */
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = "ApiCallError";
  }
}
