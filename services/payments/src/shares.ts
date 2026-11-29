/**
 * Square up shares at MVP: "pay the organiser".
 *
 * The app shows each person their amount and the organiser's number to copy.
 * The payer sends it from their own M-Pesa, outside Tonightly, and taps
 * "I've paid". The organiser confirms. No payment API is called here.
 *
 * States (data model `square_up_shares.state`): owed, marked_paid, confirmed, waived.
 */

export type ShareState = "owed" | "marked_paid" | "confirmed" | "waived";

export const MAX_REMINDERS = 2;

export interface Share {
  memberId: string;
  amount: number;
  state: ShareState;
  remindersSent: number;
}

export type ShareActor = { kind: "payer"; memberId: string } | { kind: "organiser"; memberId: string };

export class ShareError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShareError";
  }
}

export function newShare(memberId: string, amount: number): Share {
  if (!Number.isSafeInteger(amount)) throw new ShareError(`a share must be a whole number of shillings (got ${amount})`);
  // A person whose share is nothing (or covered by their own deposit) owes nothing.
  return { memberId, amount, state: amount > 0 ? "owed" : "confirmed", remindersSent: 0 };
}

/** The payer taps "I've paid". */
export function markPaid(share: Share, actor: ShareActor): Share {
  if (actor.kind !== "payer" || actor.memberId !== share.memberId) {
    throw new ShareError("only the person who owes a share can mark it paid");
  }
  if (share.state !== "owed") throw new ShareError(`cannot mark a ${share.state} share as paid`);
  return { ...share, state: "marked_paid" };
}

/** The organiser confirms the money arrived. */
export function confirmReceived(share: Share, actor: ShareActor): Share {
  if (actor.kind !== "organiser") throw new ShareError("only the organiser confirms a share");
  if (share.state !== "marked_paid" && share.state !== "owed") {
    throw new ShareError(`cannot confirm a ${share.state} share`);
  }
  return { ...share, state: "confirmed" };
}

/** The organiser says the money has not arrived. The share goes back to owed. */
export function notReceived(share: Share, actor: ShareActor): Share {
  if (actor.kind !== "organiser") throw new ShareError("only the organiser can say a share was not received");
  if (share.state !== "marked_paid") throw new ShareError(`cannot reject a ${share.state} share`);
  return { ...share, state: "owed" };
}

/** The organiser lets someone off. */
export function waive(share: Share, actor: ShareActor): Share {
  if (actor.kind !== "organiser") throw new ShareError("only the organiser can waive a share");
  if (share.state === "confirmed") throw new ShareError("a confirmed share cannot be waived");
  return { ...share, state: "waived" };
}

/** True when a reminder may go out: the share is still owed and fewer than two were sent. */
export function canRemind(share: Share): boolean {
  return share.state === "owed" && share.remindersSent < MAX_REMINDERS;
}

export function recordReminder(share: Share): Share {
  if (!canRemind(share)) throw new ShareError("no more reminders for this share");
  return { ...share, remindersSent: share.remindersSent + 1 };
}
