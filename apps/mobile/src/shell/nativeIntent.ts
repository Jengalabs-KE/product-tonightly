import { safeSystemPath } from "./links";

/** expo-router hook: every link that opens the app passes the allow-list in links.ts first. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return safeSystemPath(path);
  } catch {
    return "/tonight";
  }
}
