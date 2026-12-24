/**
 * pxeight: a photo on a Take that stays after its author's account went. The database gives it a new, random
 * name at once (`private.photos_of_left_takes`); here the file follows. `move_from` is set until it did, and
 * so long the old file is not handed out for deletion and the photo has no link.
 */
import type { Deps } from "../../deps";
import { UPLOAD_BUCKETS } from "../system/uploads";

const { bucket, maxBytes } = UPLOAD_BUCKETS.take_photo;
const TYPES: Record<string, string> = { png: "image/png", webp: "image/webp" };
const BATCH = 200;

/** Can run again at any point: the copy overwrites itself, and the old file is there until `move_from` is cleared. */
export async function moveKeptPhotos(deps: Deps): Promise<{ photosMoved: number; photosWaiting: number }> {
  const rows = await deps.db.service(null, (tx) => tx<{ id: string; moveFrom: string; storagePath: string }[]>`
    select id, move_from, storage_path from public.take_media where move_from is not null order by updated_at, id limit ${BATCH}`);
  let moved = 0;
  for (const m of rows) {
    try {
      const bytes = await deps.storage.download?.(bucket, m.moveFrom, maxBytes);
      if (bytes === undefined || bytes === "too_big") continue;
      // Null: the file never came. There is nothing to move, and the old name goes all the same.
      if (bytes) {
        const type = TYPES[m.storagePath.split(".").pop()!.toLowerCase()] ?? "image/jpeg";
        if (!(await deps.storage.upload?.(bucket, m.storagePath, bytes, type))) continue;
      }
    } catch {
      continue; // Storage is down: the next run tries again.
    }
    await deps.db.service(null, async (tx) => {
      const [row] = await tx`update public.take_media set move_from = null where id = ${m.id} and storage_path = ${m.storagePath} returning id`;
      // Taken away meanwhile: the copy just made goes too.
      if (!row) await tx`insert into public.storage_deletions (path, from_table, reason) values (${m.storagePath}, 'take_media', 'row deleted')`;
    });
    moved++;
  }
  if (moved < rows.length) deps.log.warn("photos of kept Takes not moved yet", { count: rows.length - moved });
  return { photosMoved: moved, photosWaiting: rows.length - moved };
}
