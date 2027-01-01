import { isoReq } from "../../lib/db";
import type { Tx } from "../../lib/db";
import { approvalDetailsFor, type AgentRow } from "../bookings/agent/store";
import { approvalHash, mayApprove } from "./gate";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

/** Which actions fit which target, and how long a tap lasts (plan/01 6.4: 10 min to pay, 30 to book). */
const ALLOWED: Record<string, { targets: string[]; minutes: number }> = {
  booking_send: { targets: ["bookings"], minutes: 30 },
  booking_change: { targets: ["bookings"], minutes: 30 },
  booking_cancel: { targets: ["bookings"], minutes: 30 },
  counter_accept: { targets: ["bookings"], minutes: 30 },
  venue_message: { targets: ["bookings", "plans"], minutes: 30 },
  payment_start: { targets: ["payment_intents"], minutes: 10 },
};

/**
 * pxL2: a tap for the booking agent is stored only when it is for the booking as it is now. A sheet opened before the
 * name or the note was taken away can not be sent any more, and would only keep those words. The booking stays as it is
 * until the tap is saved. Other bookings have no sheet of the API's to compare with; the gate checks them when they are used.
 */
async function asItIsNow(tx: Tx, bookingId: string, action: string, details: Record<string, unknown>): Promise<boolean> {
  const [b] = await tx<Pick<AgentRow, "agentMemory">[]>`
    select agent_memory from public.bookings where id = ${bookingId} and agent_memory is not null for share`;
  if (!b || !["booking_send", "counter_accept", "booking_cancel"].includes(action)) return true;
  const now = approvalDetailsFor(b.agentMemory)[action as "booking_send"];
  return now !== null && (await approvalHash(tx, { ...now })) === (await approvalHash(tx, details));
}

export const approvalHandlers: Handlers = {
  createApproval: handler("createApproval", async ({ deps, user, body }) => {
    const rule = ALLOWED[body.action]!;
    if (!rule.targets.includes(body.targetTable))
      throw new ApiError(400, "bad_request", `A ${body.action} tap must be for ${rule.targets.join(" or ")}.`);
    const row = await deps.db.service(user.userId, async (tx) => {
      if (!(await mayApprove(tx, user.userId, body.targetTable, body.targetId))) throw notFound("Nothing to approve there.");
      if (body.targetTable === "bookings" && !(await asItIsNow(tx, body.targetId, body.action, body.details)))
        throw new ApiError(409, "conflict", "The details changed since you opened this. Check them and tap again.");
      const [r] = await tx<{ id: string; detailsHash: string; expiresAt: Date }[]>`
        insert into public.user_approvals (user_id, action, target_table, target_id, details, details_hash, expires_at)
        values (${user.userId}, ${body.action}, ${body.targetTable}, ${body.targetId}, ${tx.json(body.details as never)}, '',
                now() + make_interval(mins => ${rule.minutes}))
        returning id, details_hash, expires_at`;
      return r!;
    });
    return {
      approval: {
        id: row.id,
        action: body.action,
        targetTable: body.targetTable,
        targetId: body.targetId,
        detailsHash: row.detailsHash,
        expiresAt: isoReq(row.expiresAt),
      },
    };
  }),
};
