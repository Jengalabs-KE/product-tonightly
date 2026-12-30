"use client";
// The person's consent answers, loaded once for the whole privacy page. No switch is drawn unless the status is
// "ready": until then nobody knows the answer, and a switch that shows "off" would be made up.
import { useCallback, useEffect, useRef, useState } from "react";
import type { RequestOf } from "@tonightly/contracts";
import { useSession } from "@/src/consumer/session/SessionProvider";
import type { ConsentRow } from "@/src/consumer/me/consentFlow";
import { noWaits, recordTilly, saveNoAgain } from "@/src/consumer/me/tillyAnswer";

export type Answers = {
  status: "loading" | "failed" | "ready";
  rows: ConsentRow[];
  /** A no to Tilly that this browser could not save yet. It holds here, whatever the rows say. */
  unsaved: boolean;
  /** Asks the server again. The switches stay as they are meanwhile; if it fails, they go. */
  reload: () => Promise<void>;
  /** After a failed load: shows loading, then asks again. */
  retry: () => void;
  /** Records one answer. It shows at once here, so a failed reload cannot lose it. */
  record: (body: RequestOf<"recordConsent">["body"]) => Promise<void>;
};

export function useAnswers(): Answers {
  const { api, state, accountId } = useSession();
  const me = state.me?.id;
  const [status, setStatus] = useState<Answers["status"]>("loading");
  const [rows, setRows] = useState<ConsentRow[]>([]);
  const [unsaved, setUnsaved] = useState(false);
  // Only the newest load counts, and none that started before an answer was recorded.
  const turn = useRef(0);

  const reload = useCallback(() => {
    const mine = ++turn.current;
    return api.call("listConsents").then(
      (r) => {
        if (mine !== turn.current) return;
        setUnsaved(!!me && noWaits(me));
        setRows(r.consents);
        setStatus("ready");
      },
      () => {
        if (mine !== turn.current) return;
        setUnsaved(!!me && noWaits(me));
        setStatus("failed");
      },
    );
  }, [api, me]);
  /** Loads the answers. A no that waits here is tried again, and then shown as it stands. */
  const load = useCallback(() => {
    void reload();
    if (!me || !noWaits(me)) return;
    void saveNoAgain(api, me, () => accountId() === me).then(() => { if (!noWaits(me)) void reload(); });
  }, [api, me, accountId, reload]);
  useEffect(() => {
    load();
    const t = turn;
    return () => { t.current++; };
  }, [load]);

  const retry = () => {
    setStatus("loading");
    load();
  };
  const record: Answers["record"] = async (body) => {
    // Tilly's counts from the tap, in every open tab.
    if (body.type === "ai_assistant" && state.me) await recordTilly(api, state.me.id, body);
    else await api.call("recordConsent", { body });
    // A load still on its way started before this answer, so it must not win.
    turn.current++;
    if (body.type === "ai_assistant") setUnsaved(false);
    setRows((old) => [...old.filter((r) => r.type !== body.type), { type: body.type, granted: body.granted, wordingVersion: body.wordingVersion, at: new Date().toISOString() }]);
    if (status !== "ready") void reload();
  };
  return { status, rows, unsaved, reload, retry, record };
}
