/** For tests of the screens that send: say yes to the rules for the signed-in account. */
import type { Kv } from "@/src/shell/kv";
import type { SessionStore } from "@/src/shell/session";
import { writeAccepted } from "./rules";

export async function acceptRulesFor(deps: { kv: Kv; session: Pick<SessionStore, "getState"> }): Promise<void> {
  const s = deps.session.getState();
  if (s.status === "signedIn") await writeAccepted(deps.kv, s.user.id);
}
