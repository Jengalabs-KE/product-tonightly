import type { FakeClock } from "./clock.js";
import { assertFakePhone } from "./guard.js";

export interface SmsMessage {
  id: string;
  to: string;
  from: string;
  body: string;
  at: string;
  status: "sent" | "failed";
}

export interface SmsProvider {
  send(input: { to: string; body: string }): Promise<{ id: string; status: "sent" | "failed" }>;
}

/**
 * Fake SMS for sign-in codes. Messages stay in memory; tests read the code
 * with `lastCode(phone)`. `failNext()` makes the next send fail, for the
 * "code didn't arrive, try WhatsApp" path.
 */
export class FakeSms implements SmsProvider {
  readonly sent: SmsMessage[] = [];
  private failures = 0;
  private n = 0;

  constructor(
    private readonly clock: FakeClock,
    private readonly sender = "+254000900002",
  ) {}

  async send(input: { to: string; body: string }): Promise<{ id: string; status: "sent" | "failed" }> {
    assertFakePhone(input.to);
    const status = this.failures > 0 ? "failed" : "sent";
    if (this.failures > 0) this.failures--;
    const msg: SmsMessage = { id: `fake-sms-${++this.n}`, to: input.to, from: this.sender, body: input.body, at: this.clock.iso(), status };
    this.sent.push(msg);
    return { id: msg.id, status };
  }

  failNext(times = 1): void {
    this.failures += times;
  }

  inbox(phone: string): SmsMessage[] {
    return this.sent.filter((m) => m.to === phone && m.status === "sent");
  }

  /** The last 4 to 8 digit code sent to this number. */
  lastCode(phone: string): string | undefined {
    const box = this.inbox(phone);
    for (let i = box.length - 1; i >= 0; i--) {
      const m = box[i]!.body.match(/\b(\d{4,8})\b/);
      if (m) return m[1];
    }
    return undefined;
  }

  reset(): void {
    this.sent.length = 0;
    this.failures = 0;
  }
}
