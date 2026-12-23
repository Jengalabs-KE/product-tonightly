import { isoReq } from "../../lib/db";
import { ApiError, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { lockPlanRow } from "../plans/engine";
import { requireMember } from "../plans/read";

interface Row {
  id: string;
  authorId: string | null;
  authorKind: "user" | "tilly" | "system";
  kind: string;
  body: string | null;
  createdAt: Date;
}
const toMessage = (r: Row) => ({ ...r, createdAt: isoReq(r.createdAt) });

export const chatHandlers: Handlers = {
  /** Read as the member, under the Plan's member-only policy. */
  listMessages: handler("listMessages", async ({ deps, user, params, query }) => {
    const rows = await deps.db.asUser(user.userId, async (tx) => {
      const [p] = await tx<{ id: string }[]>`select id from public.plans where id = ${params.planId}`;
      if (!p) throw notFound("No such Plan.");
      return tx<Row[]>`
        select id, author_id, author_kind, kind, body, created_at from public.plan_messages
         where plan_id = ${params.planId}
           ${query.before ? tx`and (created_at, id) < (select m.created_at, m.id from public.plan_messages m
                                                         where m.id = ${query.before} and m.plan_id = ${params.planId})` : tx``}
         order by created_at desc, id desc limit ${query.limit}`;
    });
    return { messages: rows.map(toMessage) };
  }),

  postMessage: handler("postMessage", async ({ deps, user, params, body }) => {
    const row = await deps.db.service(user.userId, async (tx) => {
      const plan = await lockPlanRow(tx, params.planId, false);
      await requireMember(tx, plan.id, user.userId);
      // The same message sent again (its answer was lost): the line already there, also once the Plan is closed.
      // The Plan's row is not locked, so two sends together are settled by the unique index below.
      const sent = async () => body.clientId === undefined ? undefined : (await tx<Row[]>`
        select id, author_id, author_kind, kind, body, created_at from public.plan_messages
         where plan_id = ${plan.id} and author_id = ${user.userId} and client_id = ${body.clientId}`)[0];
      const before = await sent();
      if (before) return before;
      if (["cancelled", "expired"].includes(plan.status)) throw new ApiError(409, "plan_closed", "This Plan is closed.");
      const [r] = await tx<Row[]>`
        insert into public.plan_messages (plan_id, author_id, author_kind, kind, body, client_id)
        values (${plan.id}, ${user.userId}, 'user', 'text', ${body.body}, ${body.clientId ?? null})
        on conflict (plan_id, author_id, client_id) where client_id is not null do nothing
        returning id, author_id, author_kind, kind, body, created_at`;
      return r ?? (await sent())!;
    });
    return { message: toMessage(row) };
  }),
};
