import type { GuestErrorCode } from "./contract";

/** What a guest call came to. Never throws: the page decides what each case looks like. */
export type Reason = "gone" | "bad_token" | "closed" | "full" | "bad_request" | "unsupported" | "unavailable" | "limit" | "refused";
export type Outcome<T> = { ok: true; value: T } | { ok: false; reason: Reason; message: string };

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value });
export const fail = (reason: Reason, message?: string): Outcome<never> => ({ ok: false, reason, message: message ?? MESSAGES[reason] });

/** Brand copy for errors (brand: own it, say what happens next). */
export const MESSAGES: Record<Reason, string> = {
  gone: "This link has expired. Ask whoever sent it for a new one.",
  bad_token: "Your spot on this plan has ended. The organiser may have reset the link or removed you.",
  closed: "This plan is locked, so votes are closed.",
  full: "This plan is full, so no one else can join. Ask the organiser to make room.",
  bad_request: "That didn't go through. Check it and try again.",
  unsupported: "This link can't be opened here yet.",
  unavailable: "That didn't work on our side. Try again in a moment.",
  limit: "That's enough for now. Try again later.",
  refused: "That can't be done on this plan.",
};

export const CODE_OF: Record<Reason, GuestErrorCode> = {
  gone: "link_gone",
  bad_token: "guest_token_invalid",
  closed: "plan_closed",
  full: "plan_full",
  bad_request: "bad_request",
  unsupported: "unavailable",
  unavailable: "unavailable",
  limit: "rate_limited",
  refused: "conflict",
};

export const STATUS_OF: Record<Reason, number> = { gone: 404, bad_token: 401, closed: 409, full: 409, bad_request: 400, unsupported: 503, unavailable: 503, limit: 429, refused: 409 };

export const REASON_OF: Partial<Record<GuestErrorCode, Reason>> = {
  link_gone: "gone",
  guest_token_invalid: "bad_token",
  plan_closed: "closed",
  plan_full: "full",
  bad_request: "bad_request",
};
