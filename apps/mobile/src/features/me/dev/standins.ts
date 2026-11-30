/**
 * Dev stand-in for B37's proposed `POST /me/delete` (routes.ts), shared by the preview server and
 * the integration test so both show the same path to the end: a `delete` data request with the
 * Takes choice, `users.deleted_at` at most 13 days ahead (B08's clock trigger), every session ended
 * at once. B08's nightly `private.delete_due_accounts()` does the rest. B37 builds the real route.
 */
import type { Db, Tx } from "../../../../../api/src/lib/db";

/** B09's `endSessions` (apps/api/src/modules/auth/sessions.ts), passed in by the caller. */
export type EndSessions = (tx: Tx, where: { userId: string }, reason: "account") => Promise<unknown>;

export async function requestDeletion(db: Db, endSessions: EndSessions, userId: string, keepTakes: boolean): Promise<{ id: string; type: "delete"; status: string; createdAt: Date; dueDate: Date }> {
  return db.service(userId, async (tx) => {
    const [r] = await tx<{ id: string; type: "delete"; status: string; createdAt: Date; dueDate: Date }[]>`
      insert into public.data_requests (user_id, type, detail, due_date) values (${userId}, 'delete', ${tx.json({ keep_takes: keepTakes })}, current_date + 13)
      returning id, type, status, created_at, due_date`;
    await tx`update public.users set deleted_at = now() + interval '13 days' where id = ${userId}`;
    await endSessions(tx, { userId }, "account");
    return r!;
  });
}
