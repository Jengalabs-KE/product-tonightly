import { useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { messageFor } from "@/src/shell/api";
import type { UsePlan } from "../data/usePlan";

/** One call at a time from the flow panel: busy name, the API's own words on a refusal, then a refresh. */
export function usePlanActions(q: UsePlan) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = useCallback(async (name: string, call: () => Promise<unknown>, thenGo?: string) => {
    setBusy(name);
    setErr(null);
    try {
      await call();
      await q.refresh();
      if (thenGo) router.replace(thenGo as never);
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setBusy(null);
    }
  }, [q, router]);
  return { busy, err, run };
}
