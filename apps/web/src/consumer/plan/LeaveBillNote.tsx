"use client";
// pf37a: leaving a plan closes the bill you are being paid back for. Said in the leave sheet, before the tap.
import { useEffect, useState } from "react";
import type { SquareUpView } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web/v2";
import { useSession } from "../session/SessionProvider";

/** True when this person paid a bill the others are still paying them back for. */
export const leavingClosesBill = (su: SquareUpView | null, meId: string): boolean => !!su && su.status === "open" && !su.payerGone && su.collectorId === meId;

export function LeaveBillNote({ planId, meId, initial = false }: { planId: string; meId: string; initial?: boolean }) {
  const { api } = useSession();
  const [closes, setCloses] = useState(initial);
  useEffect(() => {
    let gone = false;
    api.call("getSquareUp", { params: { planId } }).then((r) => !gone && setCloses(leavingClosesBill(r.squareUp, meId)), () => undefined);
    return () => { gone = true; };
  }, [api, planId, meId]);
  return closes ? <Text variant="body" color="2" as="p" data-testid="leave-closes-bill">You paid a bill here that isn&apos;t settled. If you leave, its Square up closes: your number is removed and nobody can mark it paid.</Text> : null;
}
