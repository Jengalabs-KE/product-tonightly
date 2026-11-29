import type { FakeVenueScript, VenueReply } from "@tonightly/fixtures";
import type { FakeClock } from "./clock.js";
import { assertFakePhone } from "./guard.js";

/**
 * Fake WhatsApp gateway. It stands in for the WhatsApp Business platform
 * on both numbers: the consumer number (users) and the booking number
 * (venues). It keeps the two rules tests care about:
 *
 * - Free text only inside 24 hours of the other side's last message;
 *   outside that window only an approved template may be sent.
 * - Someone who writes STOP (or similar) gets nothing more.
 *
 * Status updates (sent, delivered, read) and inbound messages arrive as
 * events, like webhooks. Scripted fake venues answer booking requests on
 * the test clock.
 */

export type WaStatus = "sent" | "delivered" | "read" | "failed";

export type WaEvent =
  | { kind: "status"; id: string; to: string; status: WaStatus; at: string; reason?: string }
  | { kind: "message"; id: string; from: string; to: string; text: string; at: string; buttonId?: string };

export interface WaOutbound {
  id: string;
  to: string;
  from: string;
  template: string | null;
  category: "utility" | "marketing" | "authentication" | "service";
  text: string;
  params: Record<string, string>;
  at: string;
  status: WaStatus;
}

export class OutsideWindowError extends Error {
  constructor(to: string) {
    super(`No message from ${to} in the last 24 hours: free text is not allowed, use a template.`);
    this.name = "OutsideWindowError";
  }
}

export class OptedOutError extends Error {
  constructor(to: string) {
    super(`${to} opted out. Nothing more may be sent.`);
    this.name = "OptedOutError";
  }
}

export class UnknownTemplateError extends Error {
  constructor(name: string) {
    super(`Template "${name}" is not approved in the fake gateway.`);
    this.name = "UnknownTemplateError";
  }
}

const STOP = /^\s*(stop|unsubscribe|acha|acheni)\b|don'?t send us|acheni kututumia/i;
const WINDOW_MS = 24 * 60 * 60 * 1000;

export interface TemplateDef {
  name: string;
  category: WaOutbound["category"];
  body: string;
}

/** Templates the fakes accept. The real list is set when B22 submits templates. */
export const DEFAULT_TEMPLATES: readonly TemplateDef[] = [
  { name: "booking_request_v1", category: "utility", body: "Hello {{venue}}, Tonightly booking request: {{party_size}} people on {{date}} at {{time}}, name {{name}}. Reply YES, NO or another time." },
  { name: "booking_followup_v1", category: "utility", body: "Hello again {{venue}}, can you confirm the table for {{party_size}} at {{time}}? Reply YES or NO." },
  { name: "booking_confirmed_v1", category: "utility", body: "You're booked at {{venue}}, {{date}} {{time}}. Code {{code}}." },
  { name: "plan_reminder_v1", category: "utility", body: "{{plan}} is tonight at {{time}}. Tap to see the plan." },
  { name: "plan_invite_v1", category: "utility", body: "{{organiser}} invited you to {{plan}}. Tap to say if you're in." },
  { name: "sign_in_code_v1", category: "authentication", body: "Your Tonightly code is {{code}}." },
];

export class FakeWhatsApp {
  readonly outbound: WaOutbound[] = [];
  readonly inbound: Extract<WaEvent, { kind: "message" }>[] = [];
  private listeners: ((e: WaEvent) => void)[] = [];
  private lastInbound = new Map<string, number>();
  private optedOut = new Set<string>();
  private unreachable = new Set<string>();
  private templates = new Map<string, TemplateDef>();
  private scripts = new Map<string, FakeVenueScript>();
  private replies = new Map<string, VenueReply>();
  private n = 0;

  constructor(
    private readonly clock: FakeClock,
    /** The Tonightly number that sends and receives. */
    readonly number = "+254000900001",
    templates: readonly TemplateDef[] = DEFAULT_TEMPLATES,
  ) {
    for (const t of templates) this.templates.set(t.name, t);
  }

  onEvent(fn: (e: WaEvent) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  /** Scripted venues reply to booking requests on the clock. */
  useVenueScripts(scripts: readonly FakeVenueScript[], replies: readonly VenueReply[]): void {
    for (const s of scripts) this.scripts.set(s.whatsapp_number, s);
    for (const r of replies) this.replies.set(r.id, r);
  }

  /** Make a number fail delivery (phone off, number wrong). */
  setUnreachable(phone: string, on = true): void {
    if (on) this.unreachable.add(phone);
    else this.unreachable.delete(phone);
  }

  isOptedOut(phone: string): boolean {
    return this.optedOut.has(phone);
  }

  inWindow(phone: string): boolean {
    const t = this.lastInbound.get(phone);
    return t !== undefined && this.clock.now().getTime() - t < WINDOW_MS;
  }

  async sendTemplate(input: { to: string; template: string; params?: Record<string, string> }): Promise<{ id: string }> {
    const def = this.templates.get(input.template);
    if (!def) throw new UnknownTemplateError(input.template);
    const params = input.params ?? {};
    const text = def.body.replace(/\{\{(\w+)\}\}/g, (_, k: string) => params[k] ?? `{{${k}}}`);
    const out = this.push(input.to, input.template, def.category, text, params);
    if (input.template.startsWith("booking_request")) this.runScript(input.to);
    return { id: out.id };
  }

  async sendText(input: { to: string; text: string }): Promise<{ id: string }> {
    if (!this.inWindow(input.to)) throw new OutsideWindowError(input.to);
    const out = this.push(input.to, null, "service", input.text, {});
    return { id: out.id };
  }

  /** A message arrives from a user or a venue. */
  receive(input: { from: string; text: string; buttonId?: string }): void {
    assertFakePhone(input.from);
    const at = this.clock.iso();
    this.lastInbound.set(input.from, this.clock.now().getTime());
    if (STOP.test(input.text)) this.optedOut.add(input.from);
    const e: Extract<WaEvent, { kind: "message" }> = { kind: "message", id: `wamid.FAKE.in.${++this.n}`, from: input.from, to: this.number, text: input.text, at, ...(input.buttonId ? { buttonId: input.buttonId } : {}) };
    this.inbound.push(e);
    this.emit(e);
  }

  /** Every message with one number, oldest first. */
  conversation(phone: string): { direction: "out" | "in"; text: string; at: string }[] {
    return [
      ...this.outbound.filter((m) => m.to === phone).map((m) => ({ direction: "out" as const, text: m.text, at: m.at })),
      ...this.inbound.filter((m) => m.from === phone).map((m) => ({ direction: "in" as const, text: m.text, at: m.at })),
    ].sort((a, b) => a.at.localeCompare(b.at));
  }

  /** Business-started conversations by category, for cost tests. */
  conversationCounts(): Record<WaOutbound["category"], number> {
    const counts = { utility: 0, marketing: 0, authentication: 0, service: 0 };
    for (const m of this.outbound) counts[m.category]++;
    return counts;
  }

  private push(to: string, template: string | null, category: WaOutbound["category"], text: string, params: Record<string, string>): WaOutbound {
    assertFakePhone(to);
    if (this.optedOut.has(to)) throw new OptedOutError(to);
    const out: WaOutbound = { id: `wamid.FAKE.out.${++this.n}`, to, from: this.number, template, category, text, params, at: this.clock.iso(), status: "sent" };
    this.outbound.push(out);
    const status = (s: WaStatus, reason?: string) => {
      out.status = s;
      this.emit({ kind: "status", id: out.id, to, status: s, at: this.clock.iso(), ...(reason ? { reason } : {}) });
    };
    if (this.unreachable.has(to)) {
      this.clock.after(2_000, () => status("failed", "unreachable"));
    } else {
      this.clock.after(0, () => status("sent"));
      this.clock.after(5_000, () => status("delivered"));
      this.clock.after(60_000, () => status("read"));
    }
    return out;
  }

  private runScript(venueNumber: string): void {
    const script = this.scripts.get(venueNumber);
    if (!script) return;
    for (const step of script.steps) {
      const r = this.replies.get(step.reply_id);
      if (!r) throw new Error(`fake venue ${script.name}: no reply ${step.reply_id}`);
      this.clock.after(step.after_min * 60_000, () => {
        if (!this.optedOut.has(venueNumber)) this.receive({ from: venueNumber, text: r.text });
      });
    }
  }

  private emit(e: WaEvent): void {
    for (const l of this.listeners) l(e);
  }
}
