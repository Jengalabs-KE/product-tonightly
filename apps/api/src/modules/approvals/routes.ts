import { isoReq } from "../../lib/db";
import { mayApprove } from "./gate";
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

export const approvalHandlers: Handlers = {
  createApproval: handler("createApproval", async ({ deps, user, body }) => {
    const rule = ALLOWED[body.action]!;
    if (!rule.targets.includes(body.targetTable))
      throw new ApiError(400, "bad_request", `A ${body.action} tap must be for ${rule.targets.join(" or ")}.`);
    const row = await deps.db.service(user.userId, async (tx) => {
      if (!(await mayApprove(tx, user.userId, body.targetTable, body.targetId))) throw notFound("Nothing to approve there.");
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
