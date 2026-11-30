/**
 * STK Push screens' port (V1, behind a flag; plan/03 section 9). At launch Square up is a calculator
 * and no payment API runs in production (founder decision 3). These screens exist so V1 can switch
 * on without a redesign, and they run only against a sandbox stand-in here.
 *
 * The rules (plan/03 9.3), kept by the screens and by this port:
 * - D1 the payee is a venue's till through a licensed partner, never a person and never Plansy;
 * - D2 before the tap: amount, the payee's registered name and till, what it is for, the refund
 *   rule, any fee, and which phone gets the PIN prompt; the button says "Pay KSh 2,920";
 * - D3 the tap creates a single-use approval for exactly that sheet; nothing starts without it;
 * - D5 one prompt at a time; a new prompt needs a new tap;
 * - D6 "Check your phone" for 90 seconds, then "We're checking with M-Pesa. Please don't pay again
 *   yet." while the result is unknown;
 * - D7 a failure says why in plain words and offers "Try again" (a new tap).
 *
 * The live port will call B23's payment routes (not in packages/contracts yet; request to B09).
 */

export const STK_FLAG = process.env.EXPO_PUBLIC_STK_PUSH === "1";

/** Seconds the screen says "Check your phone" before switching to "We're checking" (D6). */
export const CHECK_PHONE_SECONDS = 90;

export interface PaySheet {
  /** Which share this pays: the plan, the split and the payer. Part of what the tap approves. */
  planId: string;
  /** The Square up this share belongs to. After "Start over" a payment for the old split never settles the new one. */
  squareUpId: string;
  memberId: string;
  amount: number;
  payeeName: string;
  till: string;
  /** "Your share of dinner at Saffron Yard, Fri 5 Dec, 8:00pm, table for 5". */
  forWhat: string;
  refundRule: string;
  fee: number;
  /** The payer's M-Pesa number for the PIN prompt (E.164). Part of what the tap approves. */
  phone: string;
  /** Masked for the screen: "+254 7•• ••• 678". */
  phoneMasked: string;
}

export type StkState = "prompt_sent" | "checking" | "succeeded" | "failed" | "unknown";

export interface StkStatus {
  intentId: string;
  planId: string;
  /** The split and the amount the payer approved: a success settles only that share, at that amount. */
  squareUpId: string;
  amount: number;
  memberId: string;
  state: StkState;
  /** Plain reason on failure (D7). */
  reason: string | null;
  /** Shown on success: the M-Pesa receipt code. */
  receipt: string | null;
  startedAt: number;
}

export interface StkPort {
  /** Always false here: no live payment API until V1. */
  readonly live: boolean;
  /** The payer's tap on this exact sheet: returns a single-use approval (D3). */
  approve(sheet: PaySheet): Promise<{ approvalId: string }>;
  /** Sends the PIN prompt. Refused without an unused approval for the same sheet. */
  start(sheet: PaySheet, approvalId: string): Promise<StkStatus>;
  status(intentId: string): Promise<StkStatus>;
  /**
   * The latest payment by this payer in this plan, whatever its state, so a screen that opens later
   * still sees a payment in progress (no second "Pay") or a success that arrived while it was closed.
   * It may belong to an earlier split (before "Start over"): the screen settles a share only when the
   * payment's `squareUpId` and `amount` match it.
   */
  latest(planId: string, memberId: string): Promise<StkStatus | null>;
}

export type SandboxOutcome = "succeeded" | "cancelled" | "wrong_pin" | "no_money" | "unreachable" | "unknown";

const REASONS: Record<Exclude<SandboxOutcome, "succeeded" | "unknown">, string> = {
  cancelled: "You cancelled the M-Pesa prompt.",
  wrong_pin: "The PIN was wrong.",
  no_money: "There wasn't enough in M-Pesa.",
  unreachable: "M-Pesa couldn't reach your phone.",
};

function sheetKey(s: PaySheet): string {
  return JSON.stringify([s.planId, s.squareUpId, s.memberId, s.amount, s.payeeName, s.till, s.forWhat, s.refundRule, s.fee, s.phone]);
}

/**
 * The sandbox stand-in: no network, no money. `outcome` decides how the next prompt ends;
 * `answerAfterMs` is how long "M-Pesa" takes.
 */
export function sandboxStk(opts: { outcome?: SandboxOutcome; answerAfterMs?: number; now?: () => number } = {}): StkPort & { outcome: SandboxOutcome; prompts: number } {
  const now = opts.now ?? Date.now;
  const approvals = new Map<string, { key: string; at: number; used: boolean }>();
  const intents = new Map<string, StkStatus & { decideAt: number; outcome: SandboxOutcome }>();
  let n = 0;
  const port = {
    live: false,
    outcome: opts.outcome ?? ("succeeded" as SandboxOutcome),
    prompts: 0,
    async approve(sheet: PaySheet) {
      const approvalId = `ap-${++n}`;
      approvals.set(approvalId, { key: sheetKey(sheet), at: now(), used: false });
      return { approvalId };
    },
    async start(sheet: PaySheet, approvalId: string) {
      const a = approvals.get(approvalId);
      if (!a || a.used || a.key !== sheetKey(sheet) || now() - a.at > 10 * 60_000) throw new Error("This payment needs your tap on the pay screen first.");
      if ([...intents.values()].some((i) => i.state === "prompt_sent" || i.state === "checking" || i.state === "unknown")) {
        throw new Error("There's already a payment waiting. Check your phone first.");
      }
      a.used = true;
      port.prompts += 1;
      const intentId = `pi-${++n}`;
      const st = { intentId, planId: sheet.planId, squareUpId: sheet.squareUpId, amount: sheet.amount, memberId: sheet.memberId, state: "prompt_sent" as StkState, reason: null, receipt: null, startedAt: now(), decideAt: now() + (opts.answerAfterMs ?? 1500), outcome: port.outcome };
      intents.set(intentId, st);
      return strip(st);
    },
    async status(intentId: string) {
      const i = intents.get(intentId);
      if (!i) throw new Error("No such payment.");
      if ((i.state === "prompt_sent" || i.state === "checking") && now() >= i.decideAt) {
        if (i.outcome === "succeeded") Object.assign(i, { state: "succeeded", receipt: `SBX${intentId.toUpperCase().replace(/[^A-Z0-9]/g, "")}` });
        else if (i.outcome === "unknown") Object.assign(i, { state: now() - i.startedAt > CHECK_PHONE_SECONDS * 1000 ? "unknown" : "checking" });
        else Object.assign(i, { state: "failed", reason: REASONS[i.outcome] });
      }
      return strip(i);
    },
    async latest(planId: string, memberId: string) {
      const mine = [...intents.values()].filter((i) => i.planId === planId && i.memberId === memberId);
      const last = mine.at(-1);
      return last ? port.status(last.intentId) : null;
    },
  };
  return port;
}

function strip(i: StkStatus): StkStatus {
  return { intentId: i.intentId, planId: i.planId, squareUpId: i.squareUpId, amount: i.amount, memberId: i.memberId, state: i.state, reason: i.reason, receipt: i.receipt, startedAt: i.startedAt };
}

/** What the waiting screen says (D6). */
export function waitingWords(st: StkStatus, now: number): { title: string; body: string } {
  if (st.state === "unknown" || now - st.startedAt > CHECK_PHONE_SECONDS * 1000) {
    return { title: "We're checking with M-Pesa.", body: "Please don't pay again yet. We'll tell you as soon as we know." };
  }
  return { title: "Check your phone.", body: "M-Pesa is asking for your PIN. Plansy never sees it." };
}
