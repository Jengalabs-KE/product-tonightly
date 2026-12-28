/**
 * Is personalisation on for this person? It is off unless a recorded yes to the personalisation consent
 * says otherwise (C-PER, pex31 and pex32). Signed out, never answered, withdrawn, or the answer could not be
 * read: all off. While the answer loads the state is "loading", so the shelf never flashes "Not personalised".
 *
 * docs/legal/07 rule 7: a withdrawal (in Settings) takes effect at once. Today is a tab and stays mounted, so
 * the answer is read again whenever the screen comes back into view and whenever the app comes to the front
 * (the same as `explore/hub/location.ts`). The old answer stays until the new one arrives.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { takenBack, useKept, useWanted } from "@/src/features/me/data/choices";
import { latestConsents } from "@/src/features/settings/consents";
import { useApi, useSession } from "@/src/shell/Shell";
import { useWho } from "../../explore/hub/useHub";

export type Personalisation = "loading" | "on" | "off";

export function usePersonalisation(): Personalisation {
  const api = useApi();
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const ready = session.status !== "loading";
  const who = useWho();
  // The answer belongs to the person it was read for: a different person never sees it.
  const [held, setHeld] = useState<{ who: string; on: boolean } | null>(null);
  const gen = useRef(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const read = useCallback(async () => {
    const mine = ++gen.current;
    let on = false;
    const back = takenBack("consent", "personalisation");
    if (signedIn) {
      try {
        const r = await api.call("listConsents");
        on = latestConsents(r.consents).get("personalisation")?.granted === true;
      } catch {
        on = false; // could not be read: off
      }
    }
    if (live.current && mine === gen.current) setHeld({ who, on: on && !back() });
  }, [api, signedIn, who]);

  useFocusEffect(useCallback(() => {
    if (ready) void read();
  }, [read, ready]));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active" && ready) void read();
    });
    return () => sub.remove();
  }, [read, ready]);

  // Turned off while the tab stays in view: off from the tap, and still off when the server has it.
  const off = useWanted("consent")("personalisation") === false;
  useKept("consent", (row) => {
    if (row.type !== "personalisation" || row.granted) return;
    gen.current++;
    setHeld({ who, on: false });
  }, read);

  if (!held || held.who !== who) return "loading";
  return held.on && !off ? "on" : "off";
}
