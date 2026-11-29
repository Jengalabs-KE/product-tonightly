/**
 * Nightly reconciliation (rule D12).
 *
 * Every non-final intent is checked against the provider. Every refund still
 * on its way is checked too. Anything that does not add up goes to ops.
 * Reconciliation reads and settles; it never sends a PIN prompt.
 */

import type { PaymentService } from "./intents.js";
import type { RefundService } from "./refunds.js";
import type { MemoryPaymentStore, TransactionRefVault } from "./store.js";

export interface ReconcileReport {
  checked: number;
  resolved: number;
  stillUnknown: number;
  mismatches: number;
  refundsChecked: number;
  refundsOverdue: number;
  refundsPastLimit: number;
  refundsConfirmed: number;
  untappedExpired: number;
  vaultPurged: number;
}

export async function reconcileNightly(deps: {
  payments: PaymentService;
  refunds: RefundService;
  store: MemoryPaymentStore;
  vault: TransactionRefVault;
  clock: () => Date;
}): Promise<ReconcileReport> {
  const { payments, refunds, store, vault, clock } = deps;
  const report: ReconcileReport = {
    checked: 0,
    resolved: 0,
    stillUnknown: 0,
    mismatches: 0,
    refundsChecked: 0,
    refundsOverdue: 0,
    refundsPastLimit: 0,
    refundsConfirmed: 0,
    untappedExpired: 0,
    vaultPurged: 0,
  };

  report.untappedExpired = payments.expireUntapped();

  for (const intent of store.listOpenIntents()) {
    const result = await payments.reconcileOne(intent.id);
    if (result === "skipped") continue;
    report.checked++;
    if (result === "resolved") report.resolved++;
    if (result === "still_unknown") report.stillUnknown++;
    if (result === "mismatch") report.mismatches++;
  }

  // Final payments where a late result said the opposite of what we show.
  for (const intent of store.listIntents((i) => i.opsFlag === "paid_after_final" || i.opsFlag === "not_paid_after_final")) {
    store.pushOutbox({
      type: "ops_alert",
      intentId: intent.id,
      issue: `a late M-Pesa result contradicts this ${intent.state} payment; check the statement, then clear the flag`,
    });
    report.mismatches++;
  }

  // The refund record on each payment must add up.
  for (const intent of store.listIntents((i) => i.refundedShillings !== 0 || i.state === "refund_requested" || i.state === "refunded")) {
    const mine = store.listRefunds((r) => r.intentId === intent.id);
    const confirmed = mine.filter((r) => r.state === "confirmed").reduce((a, r) => a + r.amount, 0);
    const all = mine.reduce((a, r) => a + r.amount, 0);
    const wrong =
      confirmed !== intent.refundedShillings ||
      all > intent.amount ||
      (intent.state === "refunded" && confirmed !== intent.amount) ||
      (intent.state === "refund_requested" && mine.every((r) => r.state === "confirmed"));
    if (wrong) {
      store.pushOutbox({ type: "ops_alert", intentId: intent.id, issue: "refund records do not add up to this payment; check before any more is sent back" });
      report.mismatches++;
    }
  }

  // Successes without a receipt code (confirmed by a status query only).
  for (const intent of store.listIntents((i) => i.state === "succeeded" && i.opsFlag === "receipt_missing")) {
    store.pushOutbox({ type: "ops_alert", intentId: intent.id, issue: "paid, but no M-Pesa receipt code came back; match it on the statement" });
    report.mismatches++;
  }

  for (const r of store.listRefunds((x) => x.state === "sent")) {
    report.refundsChecked++;
    const after = await refunds.check(r.id);
    if (after.state === "confirmed") report.refundsConfirmed++;
  }

  const now = clock();
  for (const r of store.listRefunds((x) => x.state !== "confirmed")) {
    if (now.getTime() > r.limitBy.getTime()) {
      report.refundsPastLimit++;
      store.pushOutbox({
        type: "ops_alert",
        intentId: r.intentId,
        refundId: r.id,
        issue: "refund past the 72-hour limit; the venue loses WhatsApp booking and its Claimed badge until it is paid",
      });
    } else if (now.getTime() > r.dueBy.getTime()) {
      report.refundsOverdue++;
      store.pushOutbox({ type: "ops_alert", intentId: r.intentId, refundId: r.id, issue: "refund past 24 hours" });
    }
  }

  report.vaultPurged = vault.purge(now);
  return report;
}
