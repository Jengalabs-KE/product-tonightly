/**
 * Submission clean-up jobs, each queued for its time when the draft or upload is made.
 * - `submissions.expire_draft`: a draft nobody sent is deleted after 7 days (its poster with it,
 *   through B08's storage_deletions queue).
 * - `submissions.orphan_poster`: a poster uploaded but never sent with a submission is deleted the
 *   next day.
 */
import type { JobHandler } from "../../worker/handlers";
import { POSTER_BUCKET } from "./posters";

export const submissionJobHandlers: Record<string, JobHandler> = {
  "submissions.expire_draft": (deps, job) =>
    deps.db.service(null, async (tx) => {
      const id = String(job.payload.submissionId ?? "");
      const rows = job.payload.kind === "place"
        ? await tx`delete from public.place_submissions where id = ${id}::uuid and status = 'received'
                     and created_at < now() - interval '7 days' + interval '1 minute' returning id`
        : await tx`delete from public.event_submissions where id = ${id}::uuid and status = 'received' and channel in ('app', 'web')
                     and created_at < now() - interval '7 days' + interval '1 minute' returning id`;
      return { deleted: rows.length };
    }),

  "submissions.orphan_poster": async (deps, job) => {
    const path = String(job.payload.path ?? "");
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path)) return { skipped: "bad path" };
    const used = await deps.db.service(null, (tx) => tx`select 1 from public.event_submissions where poster_path = ${path}`);
    if (used.length) return { kept: true };
    const ok = await deps.storage.remove(POSTER_BUCKET, path, false);
    if (!ok) throw new Error("storage refused the deletion");
    return { deleted: true };
  },
};
