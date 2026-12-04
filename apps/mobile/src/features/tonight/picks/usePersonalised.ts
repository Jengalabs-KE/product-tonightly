/**
 * Is personalisation on for this person? It is off unless a recorded yes to the personalisation consent
 * says otherwise (C-PER, pex31 and pex32). Signed out, never answered, withdrawn, or the answer could not be
 * read: all off. While the answer loads the state is "loading", so the shelf never flashes "Not personalised".
 */
import { latestConsents } from "@/src/features/settings/consents";
import { useApi, useSession } from "@/src/shell/Shell";
import { useAsync, useWho } from "../../explore/hub/useHub";

export type Personalisation = "loading" | "on" | "off";

export function usePersonalisation(): Personalisation {
  const api = useApi();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const who = useWho();
  const answer = useAsync<boolean>(session.status === "loading" ? null : `personalisation:${who}`, async () => {
    if (!signedIn) return false;
    const r = await api.call("listConsents");
    return latestConsents(r.consents).get("personalisation")?.granted === true;
  });
  if (answer.status === "loading") return "loading";
  if (answer.status === "error") return "off";
  return answer.data ? "on" : "off";
}
