import { isoReq, type Tx } from "../../lib/db";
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

/** Only the person the action is for may tap: the organiser for bookings and Plans, the payer for a payment. */
async function mayApprove(tx: Tx, userId: string, table: string, targetId: string): Promise<boolean> {
  if (table === "bookings") {
    const [r] = await tx<{ ok: boolean }[]>`
      select exists (select 1 from public.bookings b join public.plans p on p.id = b.plan_id
                      where b.id = ${targetId} and p.organiser_id = ${userId}) as ok`;
    return !!r?.ok;
  }
  if (table === "plans") {
    const [r] = await tx<{ ok: boolean }[]>`select exists (select 1 from public.plans where id = ${targetId} and organiser_id = ${userId}) as ok`;
    return !!r?.ok;
  }
  const [r] = await tx<{ ok: boolean }[]>`
    select exists (select 1 from public.payment_intents where id = ${targetId} and payer_id = ${userId}) as ok`;
  return !!r?.ok;
}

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
