import type { ErrorCode } from "@tonightly/contracts";

/** An error the caller may see. Messages are plain English and never carry personal data. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
    readonly issues?: { path: string; message: string }[],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/**
 * The answer for a link code that is real but shows nothing any more (ended, called off, switched off).
 * The caller sees exactly what a wrong code gets; only the count of wrong codes tells them apart
 * (lib/link-misses.ts).
 */
export class EndedLink extends ApiError {}

export const bad = (message: string, issues?: { path: string; message: string }[]) =>
  new ApiError(400, "bad_request", message, undefined, issues);
export const unauthorised = (message = "Sign in first.") => new ApiError(401, "unauthorised", message);
export const forbidden = (message = "You can't do that.") => new ApiError(403, "forbidden", message);
export const notFound = (message = "We couldn't find that.") => new ApiError(404, "not_found", message);
export const conflict = (code: ErrorCode, message: string) => new ApiError(409, code, message);
export const rateLimited = (retryAfterSeconds: number) =>
  new ApiError(429, "rate_limited", "Too many tries. Wait a little and try again.", retryAfterSeconds);
export const unavailable = (message: string) => new ApiError(503, "unavailable", message);

/** Postgres errors the API turns into caller errors; anything else is a 500. */
export function fromPostgres(e: unknown): ApiError | null {
  const code = (e as { code?: string } | null)?.code;
  switch (code) {
    case "23505":
      return new ApiError(409, "conflict", "That already exists.");
    case "23503":
      return new ApiError(400, "bad_request", "Something this refers to does not exist.");
    case "23514":
    case "22P02":
    case "22023":
    case "22007":
    case "22008":
      return new ApiError(400, "bad_request", "That value is not allowed.");
    case "55000":
      return new ApiError(409, "conflict", "That is switched off right now.");
    case "PT036":
      // pt36: the seat guard. The plan has its most people going.
      return new ApiError(409, "seats_full", "The plan has its most people going. Say you're in to wait in line for a seat.");
    case "40001":
    case "40P01":
      return new ApiError(503, "unavailable", "Busy. Try again.");
    default:
      return null;
  }
}
