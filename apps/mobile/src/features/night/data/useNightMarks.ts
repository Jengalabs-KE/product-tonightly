/**
 * Who is here and who got home safe, from the night routes (`getNight`, `nightHere`). Words and times
 * only: no location is sent or kept.
 *
 * - `view` is `undefined` while loading, `null` when the plan isn't decided yet (the route says so with
 *   a conflict) or there is nothing to show, and the answer otherwise.
 * - `imHere()` sends the route call once per tap: a second tap while one is on its way does nothing.
 *   If the call fails, `hereError` says so and the same button tries again.
 */
import { ApiCallError, type NightAskResult, type NightView } from "@tonightly/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";

export interface UseNightMarks {
  view: NightView | null | undefined;
  /** Reading the marks failed (offline, or Plansy can't be reached). */
  error: boolean;
  hereBusy: boolean;
  hereError: string | null;
  /** True when the server has it, false when it failed (see `hereError`), null when one is already on its way. */
  imHere(): Promise<boolean | null>;
  /** "Home safe?" to the crew (T42). Null when it failed (see `askError`) or one is already on its way. */
  askCrew(): Promise<NightAskResult | null>;
  askBusy: boolean;
  askError: string | null;
  reload(): void;
}

export function useNightMarks(planId: string, enabled: boolean): UseNightMarks {
  const api = useApi();
  const [view, setView] = useState<NightView | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const [hereBusy, setHereBusy] = useState(false);
  const [hereError, setHereError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const sending = useRef(false);
  const [askBusy, setAskBusy] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api
      .call("getNight", { params: { planId } })
      .then((v) => {
        if (!live) return;
        setView(v);
        setError(false);
      })
      .catch((e: unknown) => {
        if (!live) return;
        // "Not decided yet" is an answer, not a failure.
        if (e instanceof ApiCallError && e.status === 409) {
          setView(null);
          setError(false);
        } else setError(true);
      });
    return () => {
      live = false;
    };
  }, [api, planId, enabled, n]);

  const imHere = useCallback(async () => {
    if (sending.current) return null;
    sending.current = true;
    setHereBusy(true);
    setHereError(null);
    try {
      setView(await api.call("nightHere", { params: { planId } }));
      return true;
    } catch (e) {
      setHereError(messageFor(e));
      return false;
    } finally {
      sending.current = false;
      setHereBusy(false);
    }
  }, [api, planId]);

  /** "Home safe?" to the crew (T42): one route call per tap; the server keeps the 30-minute limit. */
  const askCrew = useCallback(async (): Promise<NightAskResult | null> => {
    if (asking.current) return null;
    asking.current = true;
    setAskBusy(true);
    setAskError(null);
    try {
      const r = await api.call("nightAskHomeSafe", { params: { planId } });
      setView(r.night);
      return r;
    } catch (e) {
      setAskError(messageFor(e));
      return null;
    } finally {
      asking.current = false;
      setAskBusy(false);
    }
  }, [api, planId]);

  return { view, error, hereBusy, hereError, imHere, askBusy, askError, askCrew, reload: () => setN((x) => x + 1) };
}
