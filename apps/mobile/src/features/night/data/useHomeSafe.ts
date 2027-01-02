/**
 * "I'm home" for one plan: what this phone keeps, the one send to the crew, and what to say about it. The home safe
 * page and the night page both use it, so the button does and says the same wherever it stands.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { useHaptics } from "@/src/ui";
import type { NightCard } from "../logic/card";
import { HOME_SAFE_OFF, SECOND_CHECK_MIN, alertTimes, comingTimes, type HomeSafeSettings } from "../logic/homeSafe";
import { whenText } from "../logic/reminders";
import { changeAlerts, changesMade, checkDone } from "./homeAlerts";
import { homeSafeRefusal, homeSafeWaiting, onHomeSafeSettled, onHomeSafeTold, refusalOf, refusedText, sayUnseen, signedInAs, tellCrewOutcome, type Refusal, type TellOutcome } from "./homeSafeTell";
import { keepLateTap } from "./notTold";
import { useNightPorts } from "./ports";
import { loadHomeSafe, readCheck, saveHomeSafe } from "./store";

export type HomeNote = { text: string; tone: "success" | "error" | "plain" };

/** Added to a coming ask when the phone has no alert for it. */
export const HERE_ONLY = ", on this page only";

export function useHomeSafe(card: Pick<NightCard, "myId" | "planId" | "planDate" | "tz">, now: number) {
  const api = useApi();
  const analytics = useAnalytics();
  const play = useHaptics();
  const { kv, session } = useShell();
  const { device, now: nowFn } = useNightPorts();
  const { myId, planId } = card;
  const [s, setS] = useState<HomeSafeSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setNote] = useState<HomeNote | null>(null);
  // Which "Not yet" was tapped on this page: only then its next ask is said on its own.
  const [notYetAt, setNotYetAt] = useState<number | null>(null);
  // Whether the phone has the alerts. Null while it has not answered.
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

  /** Gives the alerts to the phone. Resolves with whether they are set. */
  const setAlerts = useCallback((times: number[], saved: Promise<unknown>, again = false) => {
    // Said to be off already: that stands until the phone says otherwise. So does "set", for the same alerts.
    if (times.length) setAlertsOn((x) => (x === false || again ? x : null));
    return changeAlerts(device, {
      planId, times, saved, again,
      // Asked of the account, which is gone as soon as a sign-out starts.
      here: () => session.accountId() === myId,
      told: (on) => { if (times.length) setAlertsOn(on); },
    });
  }, [device, session, myId, planId]);

  /** Ends when it is kept. The alerts follow by themselves: nothing the person does waits for the phone's answer. */
  const store = async (next: HomeSafeSettings) => {
    // What was said before this tap no longer holds.
    setNote(null);
    setS(next);
    const saved = saveHomeSafe(kv, myId, planId, next).catch(() => undefined);
    void setAlerts(alertTimes(next), saved);
    await saved;
  };

  /**
   * Sets the alerts still to come once more: when the page opens, when the app comes back to the front, and when
   * notifications were just turned on. By what is kept, and not when a tap came meanwhile. True when they are set.
   * When the check is answered or off, what the phone may still hold is taken away once more.
   */
  const setAgain = useCallback(async (): Promise<boolean> => {
    const before = changesMade(device, planId);
    const x = await readCheck(kv, myId, planId);
    if (!x || changesMade(device, planId) !== before) return false;
    if (checkDone(x)) {
      void setAlerts([], Promise.resolve(), true);
      return false;
    }
    const times = comingTimes(x, nowFn());
    if (!times.length) return false;
    setS(x);
    return setAlerts(times, Promise.resolve(), true);
  }, [device, kv, myId, planId, nowFn, setAlerts]);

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

  /** `t`: the time of the tap, not of the last redraw: before or after the first check decides which alerts stay. */
  const notYet = async (t: number) => {
    const base = s ?? HOME_SAFE_OFF;
    setNotYetAt(t);
    await store({ ...base, on: true, at: base.at ?? t, snoozedAt: t });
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

  // Read from the check itself, so it goes with that ask: once it has come, or with another tap.
  const askAt = notYetAt !== null && s?.on && s.homeAt === null && s.snoozedAt === notYetAt ? notYetAt + SECOND_CHECK_MIN * 60_000 : null;
  const note: HomeNote | null = said ?? (askAt !== null && askAt > now
    ? { text: `We'll ask again at ${whenText(askAt, card.planDate, card.tz)}${alertsOn === false ? HERE_ONLY : ""}.`, tone: "plain" }
    : null);

  /** What is so, in one sentence; why, when the crew was not told; and what to do. */
  const words: [what: string, why: string | null, then: string | null] = s?.told
    ? ["Your crew can see it on the night card. Sleep well.", null, null]
    : busy
      ? ["Sending to your crew…", null, null]
      : refusal
        ? ["Your crew wasn't told.", refusedText(refusal), "You can message them yourself."]
        : ["Your crew hasn't been told yet.", null, "We'll keep trying while Plansy is open, or message them yourself."];
  const doneLine = [words[1], words[0], words[2]].filter(Boolean).join(" ");
  /** The same words in two parts, for the night page: the ways to help stand between them. */
  const doneParts = { what: words[0], more: [words[1], words[2]].filter(Boolean).join(" ") || null };
  /** The one button of the done card. None once the crew knows, while it sends, or when it is too late to send. */
  const again = s?.told || busy || refusal === "late" ? null : refusal ? ("check-again" as const) : ("tell-again" as const);

  return { s, busy, note, alertsOn, refusal, store, setAgain, imHome, tellAgain, notYet, reload, doneLine, doneParts, again };
}
