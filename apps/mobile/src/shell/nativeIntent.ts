import { linkHandler, noteLink } from "./arrival";
import { safeSystemPath } from "./links";

/**
 * expo-router hook: every link that opens the app passes the allow-list in links.ts first, then arrival.ts decides
 * where the person lands. A link that starts the app goes by the start screen; for a running app the router waits
 * for the answer, and null means stay.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | Promise<string | null> {
  try {
    const safe = safeSystemPath(path);
    if (safe === "/") return safe;
    if (initial) {
      noteLink(safe);
      return "/";
    }
    return linkHandler()?.(safe).catch(() => safe) ?? safe;
  } catch {
    return "/tonight";
  }
}
