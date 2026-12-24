/**
 * iOS keeps the keychain when the app is deleted, so a new install would open signed in as whoever was there
 * before. The app's own files are deleted with it: no mark there means a new install, and what the keychain still
 * holds is cleared. Android deletes the keys with the app, and the web build has no keychain.
 */
import { Platform } from "react-native";
import { LEAVING_KEY, type LeavingKv } from "./leaving";
import { phoneKeys } from "./phoneKeys";
import { SESSION_KEY } from "./session";

/**
 * Runs before the session is restored. The account that was signed in is noted as leaving, so the restore tells the
 * API and clears everything of theirs. Nothing is cleared unless the mark can be written, or it would happen at every
 * start.
 */
export async function forgetPreviousInstall(kv: LeavingKv): Promise<void> {
  if (Platform.OS !== "ios") return;
  try {
    const fs = await import("expo-file-system/legacy");
    if (!fs.documentDirectory) return;
    const mark = `${fs.documentDirectory}installed`;
    if ((await fs.getInfoAsync(mark)).exists) return;
    await fs.writeAsStringAsync(`${mark}.trying`, "1");
    await kv.load();
    const userId = accountIn(await kv.get(SESSION_KEY));
    if (userId) await kv.begin(userId);
    // What is about the phone and not a person goes too. The account's own keys go with the account.
    const rest = phoneKeys()
      .filter((k) => k.scope !== "account" && k.scope !== "plan" && !(userId && k.scope === "owner"))
      .map((k) => k.key("", ""))
      .filter((key) => key !== LEAVING_KEY);
    await Promise.all(rest.map((key) => kv.remove(key)));
    await fs.writeAsStringAsync(mark, "1");
  } catch {
    // The files or the keychain did not answer: try again at the next start.
  }
}

function accountIn(saved: string | null): string | null {
  try {
    const id = (JSON.parse(saved ?? "null") as { user?: { id?: unknown } } | null)?.user?.id;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
