// A no to Tilly that did not reach the API (../me/tillyAnswer.ts) is sent again when a page opens, when the connection is
// back and at a sign-out. It is rare and this is on every page, so its code is loaded only then.
import type { Client } from "@tonightly/contracts";

export async function sendUnsavedNo(api: Client, userId: string, still: () => boolean): Promise<void> {
  try {
    // The second: noted in this tab only, as the browser's storage was full.
    if (localStorage.getItem("tn.tilly-off") || sessionStorage.getItem("tn.tilly-off")) await (await import("../me/tillyAnswer")).saveNoAgain(api, userId, still);
  } catch {
    // Storage off, so nothing waits here; or the code did not load: the no goes on waiting.
  }
}
