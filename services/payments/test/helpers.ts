import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ApprovalStore, type Actor } from "../src/approvals.js";
import { AuditLog } from "../src/audit.js";
import type { HttpClient, HttpRequest, HttpResponse } from "../src/daraja/adapter.js";
import { PaymentService, type PrepareInput } from "../src/intents.js";
import { MockProvider } from "../src/mock-provider.js";
import type { PaymentProvider } from "../src/provider.js";
import { DEFAULT_RULE } from "../src/refund-policy.js";
import { RefundService } from "../src/refunds.js";
import { reconcileNightly } from "../src/reconcile.js";
import type { PaymentRules } from "../src/rules.js";
import { MemoryPaymentStore, TransactionRefVault } from "../src/store.js";

const here = dirname(fileURLToPath(import.meta.url));

export function fixture<T = unknown>(name: string): T {
  return JSON.parse(readFileSync(join(here, "..", "fixtures", "daraja", `${name}.json`), "utf8")) as T;
}

/** An HTTP client that answers from fixture files and records every request. */
export function fixtureHttp(routes: Record<string, string | string[]>): HttpClient & { calls: HttpRequest[] } {
  const queues = new Map<string, string[]>(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]));
  const calls: HttpRequest[] = [];
  const client = (async (req: HttpRequest): Promise<HttpResponse> => {
    calls.push(structuredClone(req));
    const path = new URL(req.url).pathname;
    const q = queues.get(path);
    if (!q || q.length === 0) throw new Error(`no fixture for ${path}`);
    const name = q.length > 1 ? (q.shift() as string) : (q[0] as string);
    return fixture<HttpResponse>(name);
  }) as HttpClient & { calls: HttpRequest[] };
  client.calls = calls;
  return client;
}

/** Fake people. No real names or numbers (repo rule 2). */
export const ORGANISER = "user-organiser";
export const FRIEND = "user-friend";
export const PHONES: Record<string, string> = {
  "phone-organiser": "254700000001",
  "phone-friend": "254700000002",
  "phone-other": "254700000003",
};

export class Clock {
  constructor(public t: number = Date.parse("2026-12-04T15:00:00Z")) {}
  now = (): Date => new Date(this.t);
  advance(ms: number): void {
    this.t += ms;
  }
}

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface Harness {
  clock: Clock;
  provider: MockProvider;
  approvals: ApprovalStore;
  store: MemoryPaymentStore;
  vault: TransactionRefVault;
  audit: AuditLog;
  payments: PaymentService;
  refunds: RefundService;
  accountCreated: Map<string, Date>;
  tap(userId: string, intentId: string, sheet: unknown): string;
  depositInput(over?: Partial<PrepareInput>): PrepareInput;
}

export function harness(opts: { rules?: Partial<PaymentRules>; provider?: PaymentProvider } = {}): Harness {
  const clock = new Clock();
  const provider = new MockProvider();
  const approvals = new ApprovalStore();
  const store = new MemoryPaymentStore();
  const vault = new TransactionRefVault();
  const audit = new AuditLog();
  const accountCreated = new Map<string, Date>();
  const payments = new PaymentService({
    provider: opts.provider ?? provider,
    approvals,
    store,
    vault,
    audit,
    phones: {
      async msisdnFor(ref) {
        const n = PHONES[ref];
        if (!n) throw new Error("no such phone");
        return n;
      },
    },
    accounts: {
      async createdAt(userId) {
        return accountCreated.get(userId) ?? new Date(Date.parse("2026-01-01T00:00:00Z"));
      },
    },
    receiptHashKey: "test-receipt-key",
    clock: clock.now,
    ...(opts.rules ? { rules: opts.rules } : {}),
  });
  const refunds = new RefundService({ provider: opts.provider ?? provider, payments, store, audit, clock: clock.now });
  const bookedTime = new Date(clock.t + 3 * DAY);
  return {
    clock,
    provider,
    approvals,
    store,
    vault,
    audit,
    payments,
    refunds,
    accountCreated,
    tap(userId, intentId, sheet) {
      const actor: Actor = { kind: "user", userId };
      return approvals.recordTap(actor, { action: "payment_start", target: intentId, detailsShown: sheet }, clock.now()).id;
    },
    depositInput(over = {}) {
      return {
        purpose: "deposit",
        payerUserId: ORGANISER,
        payerPhoneRef: "phone-organiser",
        organiserUserId: ORGANISER,
        targetKind: "booking",
        targetId: "booking-1",
        payee: { type: "partner_sub_merchant", partner: "partner-sandbox", merchantRef: "600100", ownerId: "venue-1", registeredName: "Test Grill Ltd" },
        amount: 3000,
        booking: { venueName: "Test Grill", bookedTime, partySize: 6 },
        refundRule: { ...DEFAULT_RULE, perHeadShillings: 500 },
        ...over,
      };
    },
  };
}

export const user = (userId: string): Actor => ({ kind: "user", userId });

/** Prepares, taps and starts a deposit. Returns the started intent and its checkout ID. */
export async function paidPrompt(h: Harness, over: Partial<PrepareInput> = {}) {
  const prepared = await h.payments.prepare(h.depositInput(over));
  const approvalId = h.tap(prepared.intent.payerUserId, prepared.intent.id, prepared.sheet);
  const started = await h.payments.startPayment({ intentId: prepared.intent.id, approvalId, actor: user(prepared.intent.payerUserId) });
  if (!started.ok) throw new Error(`start failed: ${started.message}`);
  return { prepared, started, intent: started.intent, checkout: started.intent.checkoutRequestId as string };
}

/** Takes a deposit all the way to succeeded via the callback. */
export async function paidDeposit(h: Harness, over: Partial<PrepareInput> = {}, receipt = "SBX7RT61SV") {
  const p = await paidPrompt(h, over);
  const res = h.payments.handleCallback(
    h.provider.callbackFor(p.checkout, { status: "succeeded", resultCode: "0", amount: p.intent.amount, receiptCode: receipt }),
  );
  if (res.httpStatus !== 200) throw new Error("callback refused");
  return { ...p, intent: h.store.getIntent(p.intent.id)! };
}

export function reconcile(h: Harness) {
  return reconcileNightly({ payments: h.payments, refunds: h.refunds, store: h.store, vault: h.vault, clock: h.clock.now });
}
