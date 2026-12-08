/**
 * "Download my data" on a phone: the zip goes into the app's cache, the share sheet opens (Save to
 * Files, Drive, email…), and the cache copy is deleted as soon as the sheet closes, shared or not.
 * Only a whole zip reaches here (caller.ts checks it). Nothing about the file is logged.
 */
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { DataExportFile } from "./types";

/** "shared": the share sheet opened. "unavailable": this phone has no share sheet; nothing was kept. */
export type SaveResult = "shared" | "unavailable";

export async function saveExport(file: DataExportFile): Promise<SaveResult> {
  if (!(await Sharing.isAvailableAsync())) return "unavailable";
  const copy = new File(Paths.cache, file.fileName);
  try {
    copy.create({ overwrite: true });
    await copy.write(file.bytes);
    await Sharing.shareAsync(copy.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: "Save your Plansy data" });
    return "shared";
  } finally {
    try {
      if (copy.exists) copy.delete();
    } catch {
      // The phone clears its cache on its own; nothing else to do.
    }
  }
}
