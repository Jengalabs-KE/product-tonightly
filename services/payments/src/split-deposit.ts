/**
 * Split deposits (rule D4, later phase; off at V1).
 *
 * If the shares paid fall short at the deadline, the organiser is asked to top
 * up within 15 minutes; if they do not, every paid share is refunded in full
 * and the table is released. This function only decides; it moves no money
 * and sends no prompt (the top-up is a new pay sheet and a new tap).
 */

export interface SplitDepositState {
  requiredShillings: number;
  paidShillings: number;
  deadline: Date;
  /** Set when the organiser was asked to top up. */
  topUpAskedAt?: Date;
}

export type SplitDepositAction =
  | { action: "complete" }
  | { action: "wait" }
  | { action: "ask_top_up"; shortBy: number; topUpBy: Date }
  | { action: "waiting_for_top_up"; shortBy: number; topUpBy: Date }
  | { action: "refund_all_and_release" };

export const TOP_UP_WINDOW_MS = 15 * 60 * 1000;

export function evaluateSplitDeposit(state: SplitDepositState, now: Date, topUpWindowMs = TOP_UP_WINDOW_MS): SplitDepositAction {
  const shortBy = state.requiredShillings - state.paidShillings;
  if (shortBy <= 0) return { action: "complete" };
  if (now.getTime() < state.deadline.getTime()) return { action: "wait" };
  if (!state.topUpAskedAt) {
    return { action: "ask_top_up", shortBy, topUpBy: new Date(now.getTime() + topUpWindowMs) };
  }
  const topUpBy = new Date(state.topUpAskedAt.getTime() + topUpWindowMs);
  if (now.getTime() < topUpBy.getTime()) return { action: "waiting_for_top_up", shortBy, topUpBy };
  return { action: "refund_all_and_release" };
}
