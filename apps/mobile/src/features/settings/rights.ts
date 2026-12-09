/**
 * Download my data on the phone: the API's `GET /me/data-export` (privacy module, B37r) answers with a
 * zip, which the typed clients cannot read. The file is fetched with the session's token into the
 * phone's cache and handed to the share sheet, so the person can save it or send it to themselves.
 */
import type { SessionStore } from "@/src/shell/session";

type FileSystem = {
  cacheDirectory: string | null;
  downloadAsync(url: string, fileUri: string, o?: { headers?: Record<string, string> }): Promise<{ status: number; uri: string }>;
  deleteAsync(fileUri: string, o?: { idempotent?: boolean }): Promise<void>;
  readDirectoryAsync(dirUri: string): Promise<string[]>;
};
type Sharing = { isAvailableAsync(): Promise<boolean>; shareAsync(uri: string, o?: { mimeType?: string; UTI?: string; dialogTitle?: string }): Promise<void> };

export interface RightsDevice {
  fs: FileSystem | null;
  sharing: Sharing | null;
}

// Literal names: the bundler resolves each require at build time and lets a missing one throw at run time.
function loadDevice(): RightsDevice {
  let fs: FileSystem | null = null;
  let sharing: Sharing | null = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- optional native module, as night/data/device.ts
    fs = require("expo-file-system/legacy") as FileSystem;
  } catch {
    fs = null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- optional native module, as night/data/device.ts
    sharing = require("expo-sharing") as Sharing;
  } catch {
    sharing = null;
  }
  return { fs, sharing };
}

export type DownloadOutcome = { kind: "shared"; fileName: string } | { kind: "error"; message: string };

const WEB_HINT = "Use Download my data on the Plansy website instead.";
const EXPORT_FILE = /^plansy-data-.*\.zip$/;

export function exportFileName(now = new Date()): string {
  return `plansy-data-${now.toISOString().slice(0, 10)}.zip`;
}

/** Deletes every downloaded export from the phone's cache. Best effort; never throws. Runs on every sign-out. */
export async function removeExportFiles(device: RightsDevice = loadDevice()): Promise<void> {
  const fs = device.fs;
  if (!fs?.cacheDirectory) return;
  try {
    for (const name of await fs.readDirectoryAsync(fs.cacheDirectory)) {
      if (EXPORT_FILE.test(name)) await fs.deleteAsync(fs.cacheDirectory + name, { idempotent: true }).catch(() => undefined);
    }
  } catch {
    // Nothing to clean, or the folder can't be read.
  }
}

export async function downloadMyData(a: { session: SessionStore; deviceId: string; baseUrl: string; device?: RightsDevice }): Promise<DownloadOutcome> {
  const device = a.device ?? loadDevice();
  const fs = device.fs;
  if (!fs?.cacheDirectory) return { kind: "error", message: `This phone can't save files from Plansy yet. ${WEB_HINT}` };
  // The file can only reach the person through the share sheet, so check it opens before fetching anything.
  const canShare = device.sharing ? await device.sharing.isAvailableAsync().catch(() => false) : false;
  if (!device.sharing || !canShare) return { kind: "error", message: `This phone can't open the share sheet for your file. ${WEB_HINT}` };
  const token = await a.session.getAccessToken();
  if (!token) return { kind: "error", message: "Sign in again to download your data." };
  const fileName = exportFileName();
  const target = fs.cacheDirectory + fileName;
  let res: { status: number; uri: string };
  try {
    res = await fs.downloadAsync(`${a.baseUrl.replace(/\/$/, "")}/me/data-export`, target, {
      headers: { authorization: `Bearer ${token}`, "x-device-id": a.deviceId },
    });
  } catch {
    await removeExportFiles(device);
    return { kind: "error", message: "We can't reach Plansy right now. Check your connection and try again." };
  }
  if (res.status !== 200) {
    await removeExportFiles(device);
    if (res.status === 429) return { kind: "error", message: "You've asked for your data a few times already. Try again in an hour." };
    return { kind: "error", message: "That didn't work on our side. Try again in a moment." };
  }
  try {
    await device.sharing.shareAsync(res.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: "Your Plansy data" });
  } catch {
    return { kind: "error", message: `We couldn't open the share sheet. ${WEB_HINT}` };
  } finally {
    // The whole account export must not stay on the phone once the share sheet is closed.
    await removeExportFiles(device);
  }
  return { kind: "shared", fileName };
}
