"use client";
// The person's consent answers, loaded once for the whole privacy page. No switch is drawn unless the status is
// "ready": until then nobody knows the answer, and a switch that shows "off" would be made up.
import { useCallback, useEffect, useRef, useState } from "react";
import type { RequestOf } from "@tonightly/contracts";
import { useSession } from "@/src/consumer/session/SessionProvider";
import { latestConsents, type ConsentRow } from "@/src/consumer/me/consentFlow";
import { noUnsaved, noWaits, readAnswers, recordTilly, saveNoAgain, watchNo, yesSince, yesUnsure, type GaveUp } from "@/src/consumer/me/tillyAnswer";

export type Answers = {
  status: "loading" | "failed" | "ready";
  rows: ConsentRow[];
  /** The no to Tilly that holds in this browser, whatever the rows say. `unsaved`: the account does not have it yet.
   * `since`: the same, and the account holds a yes from another device that was not known here. */
  no: "unsaved" | "since" | "saved" | null;
  /** A yes to Tilly went out from here, and nobody knows yet whether it was saved. */
  unsure: boolean;
  /** Asks the server again. The switches stay as they are meanwhile; if it fails, they go. */
  reload: () => Promise<void>;
  /** After a failed load: shows loading, then asks again. */
  retry: () => void;
  /** Records one answer. It shows at once here, so a failed reload cannot lose it. One that got no reply in time throws
   * `GaveUp`; how it ends after all is shown too, and `later` is over then. */
  record: (body: RequestOf<"recordConsent">["body"]) => Promise<void>;
};

export function useAnswers(): Answers {
  const { api, state, accountId } = useSession();
  const me = state.me?.id;
  const [status, setStatus] = useState<Answers["status"]>("loading");
  const [rows, setRows] = useState<ConsentRow[]>([]);
  const [{ no, unsure }, setHere] = useState<Pick<Answers, "no" | "unsure">>({ no: null, unsure: false });
  /** What this browser itself knows. */
  const look = useCallback(() => {
    if (me) setHere({ no: noUnsaved(me) ? "unsaved" : noWaits(me) ? "saved" : null, unsure: yesUnsure(me) });
  }, [me]);
  // Only the newest load counts, and none that started before an answer was recorded.
  const turn = useRef(0);
  /** How many answers are being saved here now: each shows itself when it is done. */
  const recording = useRef(0);

  const reload = useCallback((): Promise<void> => {
    const mine = ++turn.current;
    const waited = !!me && noWaits(me);
    // Saved while this was read: the rows may be older than that, so they are read once more.
    const read = async () => {
      const ask = async () => me ? readAnswers(api, me) : (await api.call("listConsents")).consents;
      const first = await ask();
      return waited && !noWaits(me) && mine === turn.current ? ask() : first;
    };
    return read().then(
      (r) => {
        if (mine !== turn.current) return;
        look();
        setRows(r);
        setStatus("ready");
        // The account has the no after all, and only the reply was lost: its note is settled too.
        if (me && noUnsaved(me) && latestConsents(r).get("ai_assistant")?.granted === false) void saveNoAgain(api, me, () => accountId() === me);
      },
      () => {
        if (mine !== turn.current) return;
        look();
        setStatus("failed");
      },
    );
  }, [api, me, accountId, look]);
  // A no that waited is saved (also by another page's part, or in another tab), or one came to wait: shown as it stands.
  useEffect(() => me ? watchNo(me, () => {
    if (recording.current) return;
    look();
    void reload();
  }) : undefined, [me, reload, look]);
  /** Loads the answers. A no that waits here is tried again. */
  const load = useCallback(() => {
    void reload();
    if (me) void saveNoAgain(api, me, () => accountId() === me);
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
    recording.current++;
    try {
      // Tilly's counts from the tap, in every open tab.
      if (body.type === "ai_assistant" && me) await recordTilly(api, me, body, () => accountId() === me);
      else await api.call("recordConsent", { body });
    } catch (e) {
      look();
      const late = e as GaveUp;
      if (late.later) late.later = late.later.finally(reload);
      throw e;
    } finally {
      recording.current--;
    }
    // A load still on its way started before this answer, so it must not win.
    turn.current++;
    // Said no in another tab meanwhile: that stands.
    look();
    setRows((old) => [...old.filter((r) => r.type !== body.type), { type: body.type, granted: body.granted, wordingVersion: body.wordingVersion, at: new Date().toISOString() }]);
    if (status !== "ready") void reload();
  };
  return { status, rows, no: me && no === "unsaved" && yesSince(me, latestConsents(rows).get("ai_assistant")) ? "since" : no, unsure, reload, retry, record };
}
