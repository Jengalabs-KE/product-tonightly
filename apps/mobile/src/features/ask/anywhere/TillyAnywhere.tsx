/**
 * Tilly anywhere (UI plan 2.4, row pui10): the Tilly button in a nav bar, and the kit's Tilly sheet it opens.
 * The sheet knows the screen (context chip), offers 3 rule-made prompts, and shows Tilly's answer inside it
 * using the Ask feature's own turns. Nothing is asked until a person taps a prompt or sends a message.
 */
import { Button, Notice, Text, TillyButton, TillySheet, useTheme } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useReducer, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Platform, View, findNodeHandle } from "react-native";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { Appear, Icon, MyBubble } from "@/src/ui";
import { openLink, openOption, planHref, saveOption } from "../components/actions";
import { FeedbackSheet } from "../components/FeedbackSheet";
import { OptionSkeleton } from "../components/skeletons";
import { INDENT, STATUS_HEIGHT, TurnView, type TurnHandlers } from "../components/TurnView";
import type { AskOption, AskStreamEvent } from "../model/contract";
import { FAIL_COPY, failureOf } from "../model/errors";
import { uuid } from "../model/ids";
import { EMPTY_THREAD, threadReducer, type Turn } from "../model/thread";
import { useTilly } from "../model/useTilly";
import { useAiGate } from "../useAiGate";
import { askFor, promptsFor, visibleContext, type TillyContext } from "./context";
import { useLinksAndPosters } from "./shared/useLinksAndPosters";
import { useRecorder } from "../voice/recorder";

/** The words the sheet says itself (the Ask feature's turns keep their own). */
export const WORDS = {
  loading: "Tilly is looking",
  error: "Tilly couldn't answer. Try again.",
  offline: "You're offline",
  tryAgain: "Try again",
} as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A level 2 look-up may take 15 s (plan/03); past this the sheet gives up and says so. */
const TIME_LIMIT_MS = 25_000;

/** Draws the Tilly button for a nav bar. Put it top right of the screen's header. */
export function TillyHeaderButton({ context }: { context: TillyContext }) {
  const [open, setOpen] = useState(false);
  const holder = useRef<ComponentRef<typeof View>>(null);

  const close = useCallback(() => {
    setOpen(false);
    // Closing the sheet puts focus back on the button that opened it.
    setTimeout(() => {
      try {
        if (Platform.OS === "web") {
          const el = holder.current as unknown as { querySelector?: (s: string) => { focus?: () => void } | null } | null;
          el?.querySelector?.('[aria-label="Ask Tilly"]')?.focus?.();
        } else {
          const node = findNodeHandle(holder.current);
          if (node) AccessibilityInfo.setAccessibilityFocus(node);
        }
      } catch {
        // No focus to move on this phone: nothing is lost.
      }
    }, 0);
  }, []);

  return (
    <View ref={holder} testID="tilly-header-button">
      <TillyButton onPress={() => setOpen(true)} />
      {open ? <TillyPanel context={context} onClose={close} /> : null}
    </View>
  );
}

function TillyPanel({ context, onClose }: { context: TillyContext; onClose: () => void }) {
  const router = useRouter();
  const analytics = useAnalytics();
  const api = useApi();
  const session = useSession();
  const tilly = useTilly();
  // The mic shows only on a device that can record (decision 29); the kit hides it for "unavailable".
  const recorder = useRecorder();
  const offline = useOffline();
  const offlineRef = useRef(offline);
  useEffect(() => {
    offlineRef.current = offline;
  }, [offline]);

  /** The chip. Its "×" clears it: Tilly then answers as "ask about anything", with no subject. */
  const [ctx, setCtx] = useState<TillyContext | null>(() => visibleContext(context));
  const [text, setText] = useState("");
  const [thread, dispatch] = useReducer(threadReducer, EMPTY_THREAD);
  // The Ask reads the latest chip and turns from these, so a tap never sees a stale one.
  const ctxRef = useRef(ctx);
  const threadRef = useRef(thread);
  useEffect(() => {
    ctxRef.current = ctx;
    threadRef.current = thread;
  }, [ctx, thread]);
  const conversationId = useRef(uuid());
  const inflight = useRef<{ ctrl: AbortController; id: string; prompt: string } | null>(null);
  const [feedbackFor, setFeedbackFor] = useState<Turn | null>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => () => inflight.current?.ctrl.abort(), []);

  const signedIn = session.status === "signedIn";
  // Tilly was turned off: the question that is on its way is stopped.
  const stopRunning = useCallback(() => {
    const running = inflight.current;
    if (!running) return;
    inflight.current = null;
    running.ctrl.abort();
    dispatch({ type: "stop", id: running.id });
  }, []);
  // C-AI: the live Tilly asks before the first question leaves the phone (Apple 5.1.2(i)).
  const { run: aiRun, refused: aiRefused, held: aiHeld, card: aiCard } = useAiGate("tilly_sheet", stopRunning);

  const runAsk = useCallback(async (prompt: string, opts: { followUp?: boolean } = {}) => {
    if (!prompt.trim()) return;
    // Offline: nothing is sent. A question that waited for the yes goes back into the field, not lost.
    if (offlineRef.current) return setText((typed) => typed || prompt);
    if (inflight.current) {
      inflight.current.ctrl.abort();
      dispatch({ type: "stop", id: inflight.current.id });
    }
    const request = askFor(ctxRef.current, prompt);
    const ctrl = new AbortController();
    const id = uuid();
    inflight.current = { ctrl, id, prompt };
    const prevRun = opts.followUp ? [...threadRef.current.turns].reverse().find((t) => t.runId)?.runId : undefined;
    dispatch({ type: "start", id, text: request.text ?? "", mode: "text" });
    setNotice(null);
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        ctrl.abort();
        dispatch({ type: "slow", id, message: WORDS.error });
      }, TIME_LIMIT_MS);
    };
    arm();
    const onEvent = (e: AskStreamEvent) => {
      if (ctrl.signal.aborted) return;
      if (e.type === "error" && e.code === "consent_needed") {
        // Turned off elsewhere: nothing broke, so no error. The question waits at the card.
        clearTimeout(timer);
        ctrl.abort();
        dispatch({ type: "drop", id });
        return aiRefused();
      }
      arm();
      dispatch({ type: "event", id, event: e });
      if (e.type === "run" && UUID.test(e.runId)) analytics.track("ask_submitted", { mode: "text", run_id: e.runId });
      if (e.type === "answer" && UUID.test(e.answer.runId) && (e.answer.kind === "options" || e.answer.kind === "no_results")) {
        const count = e.answer.kind === "options" ? e.answer.options.length : e.answer.closest.length + (e.answer.toCheck?.length ?? 0);
        analytics.track("ask_results_shown", { run_id: e.answer.runId, count, level: e.answer.levelReached });
      }
    };
    try {
      await tilly.ask({ ...request, conversationId: conversationId.current, followUpOf: prevRun }, onEvent, ctrl.signal);
      if (!ctrl.signal.aborted) dispatch({ type: "fail", id, message: WORDS.error, reason: "cut" });
    } catch (e) {
      if (ctrl.signal.aborted || timedOut) return;
      const f = failureOf(e, offlineRef.current);
      dispatch(f.reason === "limited" ? { type: "limited", id, message: f.message } : { type: "fail", id, message: f.message, reason: f.reason });
    } finally {
      clearTimeout(timer);
      if (inflight.current?.ctrl === ctrl) inflight.current = null;
    }
  }, [tilly, analytics, aiRefused]);

  const ask = useCallback(async (prompt: string, opts: { followUp?: boolean } = {}) => {
    if (offlineRef.current || aiHeld || !prompt.trim()) return;
    aiRun(() => void runAsk(prompt, opts));
  }, [aiRun, aiHeld, runAsk]);

  /** A second tap on what is being answered (a suggestion, an answer button, "Try again") asks nothing: the first one stands. */
  const askOnce = (prompt: string, opts?: { followUp?: boolean }) => {
    const running = inflight.current;
    // One that was given up on (too slow) is not being answered any more.
    if (running?.prompt === prompt && !running.ctrl.signal.aborted) return;
    void ask(prompt, opts);
  };

  const leave = (href: string) => {
    inflight.current?.ctrl.abort();
    onClose();
    router.push(href as never);
  };

  // A pasted link or a picked photo gets its own card among the turns; nothing is read before the person's paste or tap.
  const shared = useLinksAndPosters({ signedIn, offline, turns: thread.turns.length, onSignIn: () => leave("/welcome") });

  const handlers: TurnHandlers = {
    saved,
    onOpen: (o: AskOption) => {
      onClose();
      openOption({ nav: router, analytics }, o, 0, undefined);
    },
    onOpenIn: (o: AskOption, turn: Turn) => {
      onClose();
      openOption({ nav: router, analytics }, o, turn.options.findIndex((x) => x.refId === o.refId) + 1, turn.runId);
    },
    onPlan: (o: AskOption) => leave(planHref([o])),
    onPlanAll: (options: AskOption[]) => leave(planHref(options)),
    onSave: async (o: AskOption) => {
      if (!signedIn) return leave("/welcome");
      const err = await saveOption(api, o);
      if (err) setNotice(err);
      else setSaved((s) => new Set(s).add(o.refId));
    },
    onLink: (url: string) => openLink(url),
    onFollowUp: (t: string) => askOnce(t, { followUp: true }),
    onFeedback: (t: Turn) => setFeedbackFor(t),
    onRetry: (t: Turn) => askOnce(t.text),
    onNav: (href: string) => leave(href),
  };

  const close = () => {
    inflight.current?.ctrl.abort();
    onClose();
  };

  const turns = thread.turns;
  return (
    <>
      <TillySheet
        open
        onClose={close}
        context={ctx ? { label: ctx.label } : null}
        onClearContext={() => setCtx(null)}
        prompts={offline ? [] : promptsFor(ctx)}
        onPrompt={(p) => askOnce(p)}
        value={text}
        onChangeText={setText}
        onSend={(t) => {
          // Also while a question waits: the words stay in the field, and may be sent again.
          if (offlineRef.current || aiHeld) return false;
          setText("");
          // A link already has its card: only the words around it go to Tilly.
          const words = shared.askText(t);
          if (words) void ask(words, { followUp: turns.length > 0 });
        }}
        voice={recorder.available ? "available" : "unavailable"}
        onMic={() => leave("/ask?voice=1")}
        onPhoto={shared.onPhoto}
        onPasteLink={(url) => {
          // Offline no card is made, so the link stays in the field, and the sheet offers it again.
          const taken = shared.onPasteLink(url);
          if (taken) setText((t) => shared.fieldAfterPaste(t, url));
          return taken;
        }}
      >
        {offline || notice || aiCard || turns.length || shared.any ? (
          <View style={{ gap: 12 }} testID="tilly-answers">
            {aiCard}
            {offline ? <Notice tone="warning" icon="wifi-slash">{WORDS.offline}</Notice> : null}
            {notice ? <Notice tone="warning">{notice}</Notice> : null}
            {shared.interleave(turns.map((t, i) => ({
              key: t.id,
              node: <Appear><TurnBlock turn={t} first={i === 0} chat={turns.length > 1} now={now} latest={i === turns.length - 1} quota={thread.quota} h={handlers} /></Appear>,
            })))}
          </View>
        ) : null}
      </TillySheet>
      <FeedbackSheet open={feedbackFor !== null} onClose={() => setFeedbackFor(null)} runId={feedbackFor?.runId} options={feedbackFor?.options ?? []}
        send={async (f) => {
          await tilly.feedback(f);
          if (f.kind === "wrong" && UUID.test(f.runId)) analytics.track("ask_report_wrong", { run_id: f.runId });
        }} />
    </>
  );
}

/** One Ask inside the sheet: loading, the Ask feature's answer, or a failure in the sheet's own words. */
function TurnBlock({ turn, first, chat, now, latest, quota, h }: { turn: Turn; first: boolean; chat: boolean; now: number; latest: boolean; quota?: Parameters<typeof TurnView>[0]["quota"]; h: TurnHandlers }) {
  const c = useTheme().colors;
  if (turn.status === "failed") {
    const offline = turn.failure === "offline";
    // What the server said (a pause, a limit of its own) is shown as it came; our own failures keep the sheet's words.
    const said = turn.failure === "error" && turn.error !== FAIL_COPY.error ? turn.error : undefined;
    return (
      <View style={{ gap: 8 }} testID={`tilly-state-${offline ? "offline" : "error"}`}>
        <Notice tone={offline ? "warning" : "error"} icon={offline ? "wifi-slash" : "warning-circle"}>{offline ? WORDS.offline : said ?? WORDS.error}</Notice>
        {offline ? null : <View style={{ alignSelf: "flex-start" }}><Button kind="tinted" size="sm" onPress={() => h.onRetry(turn)}>{WORDS.tryAgain}</Button></View>}
      </View>
    );
  }
  if (turn.status === "streaming" && !turn.searching && !turn.options.length) {
    return (
      // The same order as the turn that follows: the question, the status line, then the place the card will land.
      <View style={{ gap: 12 }}>
        {chat ? <MyBubble>{turn.text}</MyBubble> : turn.text ? <View testID="tilly-asked"><Text variant="footnote" color="text-2" lines={2}>{turn.text}</Text></View> : null}
        <View role="status" aria-live="polite" testID="tilly-loading" style={{ flexDirection: "row", alignItems: "center", gap: 12, marginLeft: INDENT, minHeight: STATUS_HEIGHT }}>
          <Icon name="sparkle" size={18} color={c["text-muted"]} />
          <Text variant="body" color="text-2">{WORDS.loading}</Text>
        </View>
        <View style={{ marginLeft: first && !chat ? 0 : INDENT }}><OptionSkeleton big={first && !chat} /></View>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      {first && !chat && turn.text ? <View testID="tilly-asked"><Text variant="footnote" color="text-2" lines={2}>{turn.text}</Text></View> : null}
      <TurnView turn={turn} first={first} chat={chat} now={now} quota={quota} latest={latest} h={h} />
    </View>
  );
}
