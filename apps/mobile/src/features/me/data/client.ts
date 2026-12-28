import { useMemo } from "react";
import { API_URL } from "@/src/shell/config";
import { useShell } from "@/src/shell/Shell";
import { makeB17Client, type B17Client } from "./caller";
import { forgetLoads, forgetRemoved } from "./memory";
import { forgetTapped } from "./tapped";

export { isNotServed, makeB17Client, type B17Client } from "./caller";

/** After one of these, nothing remembered may be drawn again: it could still show what was just removed. */
const FORGETS = new Set<string>(["blockUser", "unblockUser", "deleteTake", "deleteTakeComment"]);
/** After one of these, the lists under the open page must not show the person or the Take on the way back either. */
const REMOVES = new Set<string>(["blockUser", "deleteTake"]);

export function useB17(): B17Client {
  const { session, deviceId } = useShell();
  return useMemo(() => {
    const plain = makeB17Client(session, deviceId, API_URL);
    return {
      async call(name, ...req) {
        const answer = await plain.call(name, ...req);
        if (FORGETS.has(name)) {
          if (REMOVES.has(name)) forgetRemoved();
          else forgetLoads();
          forgetTapped();
        }
        return answer;
      },
    } as B17Client;
  }, [session, deviceId]);
}
