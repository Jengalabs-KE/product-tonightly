/**
 * "Download my data" in the web build: the browser's own download of the zip. The in-memory link is
 * revoked straight after, so no copy stays in the page. Only a whole zip reaches here (caller.ts).
 */
import type { DataExportFile } from "./types";

export type SaveResult = "shared" | "unavailable";

export async function saveExport(file: DataExportFile): Promise<SaveResult> {
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return "unavailable";
  const href = URL.createObjectURL(new Blob([file.bytes as BlobPart], { type: "application/zip" }));
  try {
    const a = document.createElement("a");
    a.href = href;
    a.download = file.fileName;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    return "shared";
  } finally {
    // Give the browser a moment to start the download before the link goes.
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }
}
