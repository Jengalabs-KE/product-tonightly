import type { PushMessage, PushProvider, PushReceipt, PushTicket, WhatsAppChannel, WhatsAppMessage, WhatsAppResult } from "./types";
import { RetryableError } from "./types";

/**
 * A push service that records what it was asked to send. Tokens can be told to fail, to test
 * DeviceNotRegistered and outages. The dry run uses it so nothing leaves the machine.
 */
export class MockPush implements PushProvider {
  readonly sent: PushMessage[] = [];
  /** Token → error on send. */
  readonly failTokens = new Map<string, "DeviceNotRegistered" | "MessageRateExceeded">();
  /** Ticket ID → receipt to answer with (default ok). */
  readonly receiptAnswers = new Map<string, PushReceipt>();
  /** Throw a RetryableError on the next N send calls. */
  outage = 0;
  private n = 0;

  async send(messages: PushMessage[]): Promise<PushTicket[]> {
    if (this.outage > 0) {
      this.outage--;
      throw new RetryableError("mock outage");
    }
    return messages.map((m) => {
      this.sent.push(m);
      const fail = this.failTokens.get(m.to);
      if (fail) return { status: "error", error: fail, message: "mock" };
      return { status: "ok", id: `mock-ticket-${++this.n}` };
    });
  }

  async receipts(ids: string[]): Promise<Record<string, PushReceipt>> {
    const out: Record<string, PushReceipt> = {};
    for (const id of ids) out[id] = this.receiptAnswers.get(id) ?? { status: "ok" };
    return out;
  }
}

/** WhatsApp stand-in until B22 wires services/whatsapp. Records each message. */
export class MockWhatsApp implements WhatsAppChannel {
  readonly sent: WhatsAppMessage[] = [];
  readonly answer = new Map<string, WhatsAppResult>();
  private readonly keys = new Set<string>();
  private n = 0;

  async send(m: WhatsAppMessage): Promise<WhatsAppResult> {
    if (this.keys.has(m.idempotencyKey)) return { ok: false, reason: "duplicate", retryable: false };
    const fixed = this.answer.get(m.userId);
    if (fixed) return fixed;
    this.keys.add(m.idempotencyKey);
    this.sent.push(m);
    // About KES 0.52 for a utility message outside the free window (services/whatsapp README).
    return { ok: true, messageId: `mock-wa-${++this.n}`, costMinor: 52 };
  }
}
