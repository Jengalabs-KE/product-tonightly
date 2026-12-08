/**
 * Download my data on the phone: the API's `GET /me/data-export` (privacy module, B37r) answers with a
 * zip, which the typed clients cannot read. The file is fetched with the session's token into the
 * phone's cache and handed to the share sheet, so the person can save it or send it to themselves.
 */
import type { SessionStore } from "@/src/shell/session";

type FileSystem = {
  cacheDirectory: string | null;
  downloadAsync(url: string, fileUri: string, o?: { headers?: Record<string, string> }): Promise<{ status: number; uri: string }>;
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

export type DownloadOutcome = { kind: "shared"; fileName: string } | { kind: "saved"; fileName: string } | { kind: "error"; message: string };

export function exportFileName(now = new Date()): string {
  return `plansy-data-${now.toISOString().slice(0, 10)}.zip`;
}

export async function downloadMyData(a: { session: SessionStore; deviceId: string; baseUrl: string; device?: RightsDevice }): Promise<DownloadOutcome> {
  const device = a.device ?? loadDevice();
  if (!device.fs?.cacheDirectory) return { kind: "error", message: "This phone can't save files from Plansy yet. Use Download my data on the website." };
  const token = await a.session.getAccessToken();
  if (!token) return { kind: "error", message: "Sign in again to download your data." };
  const fileName = exportFileName();
  let res: { status: number; uri: string };
  try {
    res = await device.fs.downloadAsync(`${a.baseUrl.replace(/\/$/, "")}/me/data-export`, device.fs.cacheDirectory + fileName, {
      headers: { authorization: `Bearer ${token}`, "x-device-id": a.deviceId },
    });
  } catch {
    return { kind: "error", message: "We can't reach Plansy right now. Check your connection and try again." };
  }
  if (res.status === 429) return { kind: "error", message: "You've asked for your data a few times already. Try again in an hour." };
  if (res.status !== 200) return { kind: "error", message: "That didn't work on our side. Try again in a moment." };
  if (device.sharing && (await device.sharing.isAvailableAsync().catch(() => false))) {
    await device.sharing.shareAsync(res.uri, { mimeType: "application/zip", UTI: "public.zip-archive", dialogTitle: "Your Plansy data" });
    return { kind: "shared", fileName };
  }
  return { kind: "saved", fileName };
}
