/**
 * The channels services/notify sends through. Each is an interface with a mock, so the service runs
 * and is tested with no network and no keys.
 */

export interface PushMessage {
  /** The device's Expo push token. Never logged, never stored on the notification row. */
  to: string;
  title: string;
  body: string;
  /** Read by the app when the person taps: the notification ID and the deep link. */
  data: { notificationId: string; url: string; type: string };
  /** "plans" for anything about a Plan, "ideas" for alerts: Android notification channels. */
  channelId: "plans" | "ideas";
  priority: "high" | "normal";
  /** Seconds the push service keeps trying a phone that is off. */
  ttl: number;
}

/** What the push service said about one message. */
export type PushTicket =
  | { status: "ok"; id: string }
  | { status: "error"; error: PushError; message: string };

/** Errors from the push service (Expo's names) and our own pre-send checks. */
export type PushError =
  | "DeviceNotRegistered"
  | "MessageTooBig"
  | "MessageRateExceeded"
  | "MismatchSenderId"
  | "InvalidCredentials"
  | "InvalidToken"
  | "Unknown";

export type PushReceipt = { status: "ok" } | { status: "error"; error: PushError; message: string };

export interface PushProvider {
  /** One ticket per message, in the same order. Throws `RetryableError` when the service is down. */
  send(messages: PushMessage[]): Promise<PushTicket[]>;
  /** Receipts for tickets; an ID missing from the answer is not ready yet. */
  receipts(ticketIds: string[]): Promise<Record<string, PushReceipt>>;
}

export interface WhatsAppMessage {
  userId: string;
  type: string;
  planId: string | null;
  /**
   * tonight, plan, alert or account: B22's budget breaker never cuts "tonight" (plan/03 section 7).
   * The `url` is the app's deep link; for a web guest B22 uses the Plan's web link (/p/<code>).
   */
  class: string;
  /** The same words as the push, for the template's variables. */
  title: string;
  body: string;
  url: string;
  /** The gateway refuses a repeat of the same key (services/whatsapp: idempotency keys). */
  idempotencyKey: string;
}

export type WhatsAppResult =
  | { ok: true; messageId: string; costMinor: number }
  | { ok: false; reason: "not_on_whatsapp" | "opted_out" | "no_consent" | "outside_window" | "budget" | "duplicate" | "error"; retryable: boolean };

/**
 * B22 implements this on top of services/whatsapp (utility templates, STOP, the 24-hour window,
 * the cost meter). Until then the mock stands in.
 */
export interface WhatsAppChannel {
  send(m: WhatsAppMessage): Promise<WhatsAppResult>;
}

/** Only for sign-in codes. B09 sends codes itself today; this is here so the rule has one home. */
export interface SmsChannel {
  send(userId: string, text: string): Promise<{ ok: boolean }>;
}

/** The service is down or slow: try again later. */
export class RetryableError extends Error {
  constructor(message: string, readonly retryAfterSeconds: number | null = null) {
    super(message);
    this.name = "RetryableError";
  }
}
