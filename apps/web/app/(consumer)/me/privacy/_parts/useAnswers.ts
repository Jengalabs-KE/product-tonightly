"use client";
// The person's consent answers, loaded once for the whole privacy page. No switch is drawn unless the status is
// "ready": until then nobody knows the answer, and a switch that shows "off" would be made up.
import { useCallback, useEffect, useRef, useState } from "react";
import type { RequestOf } from "@tonightly/contracts";
import { useSession } from "@/src/consumer/session/SessionProvider";
import type { ConsentRow } from "@/src/consumer/me/consentFlow";
import { recordTilly } from "@/src/consumer/me/tillyAnswer";

export type Answers = {
  status: "loading" | "failed" | "ready";
  rows: ConsentRow[];
  /** Asks the server again. The switches stay as they are meanwhile; if it fails, they go. */
  reload: () => Promise<void>;
  /** After a failed load: shows loading, then asks again. */
  retry: () => void;
  /** Records one answer. It shows at once here, so a failed reload cannot lose it. */
  record: (body: RequestOf<"recordConsent">["body"]) => Promise<void>;
};

export function useAnswers(): Answers {
  const { api, state } = useSession();
  const [status, setStatus] = useState<Answers["status"]>("loading");
  const [rows, setRows] = useState<ConsentRow[]>([]);
  // Only the newest load counts, and none that started before an answer was recorded.
  const turn = useRef(0);

  const reload = useCallback(() => {
    const mine = ++turn.current;
    return api.call("listConsents").then(
      (r) => {
        if (mine !== turn.current) return;
        setRows(r.consents);
        setStatus("ready");
      },
      () => {
        if (mine === turn.current) setStatus("failed");
      },
    );
  }, [api]);
  useEffect(() => {
    void reload();
    const t = turn;
    return () => { t.current++; };
  }, [reload]);

  const retry = () => {
    setStatus("loading");
    void reload();
  };
  const record: Answers["record"] = async (body) => {
    // Tilly's counts from the tap, in every open tab.
    if (body.type === "ai_assistant" && state.me) await recordTilly(api, state.me.id, body);
    else await api.call("recordConsent", { body });
    // A load still on its way started before this answer, so it must not win.
    turn.current++;
    setRows((old) => [...old.filter((r) => r.type !== body.type), { type: body.type, granted: body.granted, wordingVersion: body.wordingVersion, at: new Date().toISOString() }]);
    if (status !== "ready") void reload();
  };
  return { status, rows, reload, retry, record };
}
