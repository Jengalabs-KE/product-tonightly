/**
 * "I'm home" for one plan: what this phone keeps, the one send to the crew, and what to say about it. The home safe
 * page and the night page both use it, so the button does and says the same wherever it stands.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { useHaptics } from "@/src/ui";
import type { NightCard } from "../logic/card";
import { HOME_SAFE_OFF, alertTimes, type HomeSafeSettings } from "../logic/homeSafe";
import { homeSafeRefusal, homeSafeWaiting, onHomeSafeSettled, onHomeSafeTold, refusalOf, refusedText, sayUnseen, signedInAs, tellCrewOutcome, type Refusal, type TellOutcome } from "./homeSafeTell";
import { keepLateTap } from "./notTold";
import { useNightPorts } from "./ports";
import { loadHomeSafe, saveHomeSafe } from "./store";

export type HomeNote = { text: string; tone: "success" | "error" | "plain" };

export function useHomeSafe(card: Pick<NightCard, "myId" | "planId">, now: number) {
  const api = useApi();
  const analytics = useAnalytics();
  const play = useHaptics();
  const { kv, session } = useShell();
  const { device } = useNightPorts();
  const { myId, planId } = card;
  const [s, setS] = useState<HomeSafeSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<HomeNote | null>(null);
  const [alertsOn, setAlertsOn] = useState<boolean | null>(null);
  // Set when the route said the plan isn't on right now or the person left it: no retry by itself, the
  // "done" card says so, and "Check again" asks once more.
  const [refusal, setRefusal] = useState<Refusal | null>(() => homeSafeRefusal(myId, planId));

  const reload = useCallback(() => {
    let live = true;
    void loadHomeSafe(kv, myId, planId).then((x) => {
      if (!live) return;
      setS(x);
      setRefusal(homeSafeRefusal(myId, planId));
    });
    return () => {
      live = false;
    };
  }, [kv, myId, planId]);

  const store = async (next: HomeSafeSettings) => {
    setS(next);
    await saveHomeSafe(kv, myId, planId, next).catch(() => undefined);
    const times = alertTimes(next);
    // Asked of the account, which is gone as soon as a sign-out starts.
    const here = () => session.accountId() === myId;
    const off = () => device.cancelAlerts(planId).catch(() => undefined);
    if (times.length && here()) {
      const on = await device.scheduleAlerts(planId, times, { title: "Home safe?", body: "Tap to let your crew know you got home.", url: `tonightly://plan/${planId}/home-safe` });
      setAlertsOn(on);
      // Signed out meanwhile: an alert must not come up for the next person.
      if (!here()) await off();
    } else await off();
  };

  // False once the person has left this screen.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => void (onScreen.current = false);
  }, []);
  /** What a try leaves to do, whether or not the person is still on this screen. `at`: when they tapped "I'm home". */
  const afterTry = async (outcome: TellOutcome, at: number | null) => {
    // The server ended the session around this tap, so it may not have been kept.
    if (outcome === "waiting" && at !== null && session.accountId() === null) await keepLateTap(kv, myId, planId, at);
    // Only "couldn't reach Plansy" retries; a refusal (not on, left) would get the same answer again.
    if (outcome === "waiting") homeSafeWaiting(api, kv, myId, signedInAs(session, myId));
    if (refusalOf(outcome) && !onScreen.current) await sayUnseen(kv, myId, planId);
  };

  /** One try, and what it says. `waiting`: the words when Plansy could not be reached. */
  const tell = async (at: () => number | null, waiting: string) => {
    const outcome = await tellCrewOutcome(api, kv, myId, planId, signedInAs(session, myId));
    setS(await loadHomeSafe(kv, myId, planId));
    await afterTry(outcome, at());
    // The success tap comes only once the server has it.
    if (outcome === "told") play("success");
    setRefusal(refusalOf(outcome));
    setNote(outcome === "told"
      ? { text: "Your crew knows you're home.", tone: "success" }
      : { text: refusedText(outcome) ?? waiting, tone: "error" });
  };

  const imHome = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    // Whatever goes wrong here, "Sending" must not stay on screen.
    try {
      const base = s ?? HOME_SAFE_OFF;
      // Saved first, so the checks stop even if the chat can't be reached right now.
      const home = { ...base, on: true, at: base.at ?? now, homeAt: base.homeAt ?? now, told: base.told };
      await store(home).catch(() => undefined);
      analytics.track("home_safe_confirmed", {}, { planId });
      await tell(() => home.homeAt, "Saved, but your crew hasn't been told yet: we couldn't reach Plansy. We'll keep trying while Plansy is open. You can also message them yourself.");
    } finally {
      setBusy(false);
    }
  };

  /**
   * "Try again now", and "Check again" after a refusal: only the post (no second "confirmed" event,
   * no settings rewrite). One route call per tap. A refusal starts no background retry; only "couldn't
   * reach Plansy" does, so the words "we'll keep trying" stay true.
   */
  const tellAgain = async () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      await tell(() => s?.homeAt ?? null, "Still couldn't reach Plansy. We'll keep trying while Plansy is open.");
    } finally {
      setBusy(false);
    }
  };

  const notYet = async () => {
    const base = s ?? HOME_SAFE_OFF;
    await store({ ...base, on: true, at: base.at ?? now, snoozedAt: now });
    setNote({ text: "We'll ask again in 30 minutes.", tone: "plain" });
  };

  // A retry got through (here or from another screen): show it.
  useEffect(
    () => onHomeSafeTold(() => void loadHomeSafe(kv, myId, planId).then((x) => {
      setS(x);
      if (x.told) setNote({ text: "Your crew knows you're home.", tone: "success" });
    })),
    [kv, myId, planId],
  );

  // Refused, or too old, while a retry was trying: say so here too, not "we'll keep trying".
  useEffect(
    () => onHomeSafeSettled((userId, plan) => {
      if (userId === myId && plan === planId) setRefusal(homeSafeRefusal(userId, plan));
    }),
    [myId, planId],
  );

  /** What is so, in one sentence; why, when the crew was not told; and what to do. */
  const said: [what: string, why: string | null, then: string | null] = s?.told
    ? ["Your crew can see it on the night card. Sleep well.", null, null]
    : busy
      ? ["Sending to your crew…", null, null]
      : refusal
        ? ["Your crew wasn't told.", refusedText(refusal), "You can message them yourself."]
        : ["Your crew hasn't been told yet.", null, "We'll keep trying while Plansy is open, or message them yourself."];
  const doneLine = [said[1], said[0], said[2]].filter(Boolean).join(" ");
  /** The same words in two parts, for the night page: the ways to help stand between them. */
  const doneParts = { what: said[0], more: [said[1], said[2]].filter(Boolean).join(" ") || null };
  /** The one button of the done card. None once the crew knows, while it sends, or when it is too late to send. */
  const again = s?.told || busy || refusal === "late" ? null : refusal ? ("check-again" as const) : ("tell-again" as const);

  return { s, busy, note, alertsOn, refusal, store, imHome, tellAgain, notYet, reload, doneLine, doneParts, again };
}
