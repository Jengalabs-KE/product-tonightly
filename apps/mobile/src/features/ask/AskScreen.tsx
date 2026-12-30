import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Platform, ScrollView, View } from "react-native";
import { PLATFORM } from "@/src/shell/config";
import { useOffline } from "@/src/shell/OfflineBanner";
import { useOwnPage } from "@/src/shell/onePerson";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSaidUnder18, useSession, useShell } from "@/src/shell/Shell";
import { Appear, Chip, Icon, IconButton, Notice, Pressable, TAP, Text, TillyAvatar, TillyBubble, radius, space, useTheme } from "@/src/ui";
import { openLink, openOption, planHref, saveOption } from "./components/actions";
import { CrossFade } from "./components/CrossFade";
import { Composer, type ComposerHandle } from "./components/Composer";
import { asksLine } from "@tonightly/contracts";
import { AsksLeftLine, TillyLimitSheet } from "../plus";
import { FeedbackSheet } from "./components/FeedbackSheet";
import { CHAT_STARTERS, EXAMPLES, INDENT, QuotaLine, TurnView } from "./components/TurnView";
import type { AskOption, AskStreamEvent, VoiceNote } from "./model/contract";
import { FAIL_COPY, failureOf } from "./model/errors";
import { uuid } from "./model/ids";
import { BookingSheetHost } from "../plan/booking";
import { openBookFromOption } from "./components/OptionCard";
import { EMPTY_THREAD, threadReducer, type Turn } from "./model/thread";
import { useTilly, useWho } from "./model/useTilly";
import { useAiGate } from "./useAiGate";
import { appPosterPort, closedPosters } from "./anywhere/shared/useLinksAndPosters";
import { PosterSheet } from "./poster/PosterSheet";
import { answerMic, micAnswer, type MicAnswer } from "./voice/micConsent";
import { useRecorder } from "./voice/recorder";
import { VoiceSheet } from "./voice/VoiceSheet";

/** Level 2 may take 15 s (plan/03); past this the phone gives up and says so. */
const TIME_LIMIT_MS = 25_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Address = { q?: string; voice?: string; poster?: string; chat?: string };
/** A page someone else opened: their question is not asked again. */
const NOT_THEIRS: Address = {};

/**
 * Ask and Tilly chat (B15; screens "Ask results" and "Tilly chat" in design/prototype).
 * Route: /ask. Optional params: q (ask this at once), voice=1 (open the microphone), poster=1
 * (open "send us an event"), chat=1 (open as a chat with Tilly).
 */
export function AskScreen() {
  const given = useLocalSearchParams<Address>();
  const params = useOwnPage() ? given : NOT_THEIRS;
  const router = useRouter();
  const c = useTheme().colors;
  const { kv } = useShell();
  const api = useApi();
  const analytics = useAnalytics();
  const session = useSession();
  const who = useWho();
  const tilly = useTilly();
  const recorder = useRecorder();
  // B31's routes are real: posters go there unless the fixture is chosen on purpose (tests, flow F-6).
  // The store build never uses the fixture: with the routes missing, the sheet says plainly it is not switched on.
  const posters = useMemo(() => appPosterPort(api) ?? closedPosters, [api]);

  const [thread, dispatch] = useReducer(threadReducer, EMPTY_THREAD);
  const conversationId = useRef(uuid());
  const inflight = useRef<{ ctrl: AbortController; id: string } | null>(null);
  /** While a chat turn streams, keep the newest content in view. */
  const follow = useRef(false);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const composer = useRef<ComposerHandle>(null);
  const [voiceOpen, setVoiceOpen] = useState(params.voice === "1");
  const [posterOpen, setPosterOpen] = useState(params.poster === "1");
  const [feedbackFor, setFeedbackFor] = useState<Turn | null>(null);
  const [mic, setMic] = useState<MicAnswer | "loading">("loading");
  // Tilly was turned off: the question that is on its way is stopped.
  const stopRunning = useCallback(() => {
    const running = inflight.current;
    if (!running) return;
    inflight.current = null;
    running.ctrl.abort();
    dispatch({ type: "stop", id: running.id });
  }, []);
  // C-AI: the live Tilly asks before the first question leaves the phone (Apple 5.1.2(i)).
  const { run: aiRun, refused: aiRefused, held: aiHeld, asks: aiAsks, card: aiCard } = useAiGate("ask", stopRunning);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  // "Tonight · 8pm" and "checked 2h ago" are worked out against this clock, refreshed each minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const signedIn = session.status === "signedIn";
  const offline = useOffline();
  const offlineRef = useRef(offline);
  useEffect(() => {
    offlineRef.current = offline;
  }, [offline]);
  const busy = thread.turns.some((t) => t.status === "streaming");
  const chat = params.chat === "1" || thread.turns.length > 1;
  // Opened with a question: the header shows it from the first frame, so nothing swaps as the screen arrives.
  const [openedWith, setOpenedWith] = useState<string | null>(() => {
    const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
    return q.length >= 2 ? q : null;
  });
  const last = thread.turns[thread.turns.length - 1];

  useEffect(() => {
    let live = true;
    void tilly.quota().then((q) => live && dispatch({ type: "quota", quota: q })).catch(() => undefined);
    void micAnswer(kv, who).then((m) => live && setMic(m));
    return () => {
      live = false;
    };
  }, [tilly, kv, who]);

  useEffect(() => () => inflight.current?.ctrl.abort(), []);

  // "I'm under 18" was switched while this chat was open: its cards may be 18+ places, so it starts again, empty.
  const young = useSaidUnder18();
  const [threadFor, setThreadFor] = useState(young);
  if (threadFor !== young) {
    setThreadFor(young);
    dispatch({ type: "reset" });
    setOpenedWith(null);
    setFeedbackFor(null);
  }
  const askedAs = useRef(young);
  useEffect(() => {
    if (askedAs.current === young) return;
    askedAs.current = young;
    conversationId.current = uuid();
    inflight.current?.ctrl.abort();
    inflight.current = null;
  }, [young]);

  const runAsk = useCallback(async (input: { text?: string; voice?: VoiceNote }, opts: { followUp?: boolean } = {}) => {
    // A newer Ask replaces one still running: that turn says it stopped, so nothing spins for ever.
    if (inflight.current) {
      inflight.current.ctrl.abort();
      dispatch({ type: "stop", id: inflight.current.id });
    }
    const ctrl = new AbortController();
    const id = uuid();
    inflight.current = { ctrl, id };
    const mode = input.voice ? "voice" : "text";
    const prevRun = opts.followUp ? [...thread.turns].reverse().find((t) => t.runId)?.runId : undefined;
    dispatch({ type: "start", id, text: input.text ?? "", mode });
    // Only a chat follows the newest turn; a results page (first Ask, or an edited question) stays at the top.
    follow.current = Boolean(opts.followUp);
    setNotice(null);
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The limit counts from the last thing Tilly sent, so a slow but moving answer is not cut off.
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        timedOut = true;
        ctrl.abort();
        // Cards already shown stay usable: the turn ends with what it has.
        dispatch({ type: "slow", id, message: FAIL_COPY.slow });
      }, TIME_LIMIT_MS);
    };
    arm();
    const onEvent = (e: AskStreamEvent) => {
      if (ctrl.signal.aborted) return;
      if (e.type === "error" && e.code === "consent_needed") {
        // Turned off elsewhere: nothing broke, so no error. The question waits at the card; a voice note is gone, so record it again.
        clearTimeout(timer);
        ctrl.abort();
        dispatch({ type: "drop", id });
        return aiRefused(input.voice ? () => setVoiceOpen(true) : undefined);
      }
      arm();
      dispatch({ type: "event", id, event: e });
      // VoiceOver has no live regions: say the answer's first line.
      if (e.type === "answer") {
        const a = e.answer;
        AccessibilityInfo.announceForAccessibility(a.kind === "options" ? a.intro : a.kind === "clarify" ? a.question : a.message);
      }
      if (e.type === "run" && UUID.test(e.runId)) analytics.track("ask_submitted", { mode, run_id: e.runId });
      if (e.type === "answer" && UUID.test(e.answer.runId) && (e.answer.kind === "options" || e.answer.kind === "no_results")) {
        const count = e.answer.kind === "options" ? e.answer.options.length : e.answer.closest.length + (e.answer.toCheck?.length ?? 0);
        analytics.track("ask_results_shown", { run_id: e.answer.runId, count, level: e.answer.levelReached });
      }
    };
    try {
      await tilly.ask({ text: input.text, voice: input.voice, mode, conversationId: conversationId.current, followUpOf: prevRun, channel: "app" }, onEvent, ctrl.signal);
      // The stream ended. If no answer came (a cut connection), say so; a finished turn ignores this.
      if (!ctrl.signal.aborted) dispatch({ type: "fail", id, message: FAIL_COPY.cut, reason: "cut" });
    } catch (e) {
      if (ctrl.signal.aborted && !timedOut) return;
      if (timedOut) return;
      // Each way an Ask can fail has its own state: offline, the cap or burst limit, or an error.
      const f = failureOf(e, offlineRef.current);
      dispatch(f.reason === "limited" ? { type: "limited", id, message: f.message } : { type: "fail", id, message: f.message, reason: f.reason });
    } finally {
      clearTimeout(timer);
      if (input.voice) recorder.discard(input.voice);
      if (inflight.current?.ctrl === ctrl) inflight.current = null;
    }
  }, [tilly, analytics, recorder, aiRefused, thread.turns]);

  /** Every way into Tilly: sent at once with a yes to C-AI, otherwise held until the person answers. */
  const ask = useCallback(async (input: { text?: string; voice?: VoiceNote }, opts: { followUp?: boolean } = {}) => {
    if (aiHeld) return;
    setNotice(null);
    aiRun(() => void runAsk(input, opts), {
      onDrop: () => {
        // Not sent: the header stops showing it as the question asked.
        setOpenedWith(null);
        if (input.voice) recorder.discard(input.voice);
      },
    });
  }, [runAsk, aiRun, aiHeld, recorder]);

  // Opened with a question (the microphone and poster sheets open from their own params above).
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
    // After this render, so the first turn is not set inside the effect itself.
    if (q.length >= 2) void Promise.resolve().then(() => ask({ text: q }));
  }, [params.q, ask]);


  const back = () => (router.canGoBack() ? router.back() : router.replace("/tonight"));

  const handlers = {
    saved,
    onOpen: (o: AskOption) => openOption({ nav: router, analytics }, o, 0, undefined),
    onOpenIn: (o: AskOption, turn: Turn) => openOption({ nav: router, analytics }, o, turn.options.findIndex((x) => x.refId === o.refId) + 1, turn.runId),
    onPlan: (o: AskOption) => router.push(planHref([o])),
    onPlanAll: (options: AskOption[]) => router.push(planHref(options)),
    onBook: openBookFromOption,
    onSave: async (o: AskOption) => {
      if (!signedIn) return router.push("/welcome");
      const err = await saveOption(api, o);
      if (err) setNotice(err);
      else setSaved((s) => new Set(s).add(o.refId));
    },
    onLink: (url: string) => openLink(url),
    onFollowUp: (text: string, opts?: { clarify?: boolean }) => {
      if (opts?.clarify && last?.runId && UUID.test(last.runId)) analytics.track("ask_clarified", { run_id: last.runId });
      void ask({ text }, { followUp: true });
    },
    onFeedback: (t: Turn) => setFeedbackFor(t),
    // A voice note that failed before it was heard is gone from the phone: record it again.
    onRetry: (t: Turn) => {
      if (aiHeld) return;
      if (t.mode === "voice" && !t.text) return setVoiceOpen(true);
      // The only Ask failed: start the results page again rather than turn it into a chat.
      if (thread.turns.length === 1) {
        conversationId.current = uuid();
        dispatch({ type: "reset" });
        return void ask({ text: t.text });
      }
      void ask({ text: t.text }, { followUp: true });
    },
    onNav: (href: string) => router.push(href),
  };

  // Clarify buttons sit in the answer itself, so only follow-ups go in the bar.
  const chips = last?.status === "done" && (last.answer?.kind === "options" || last.answer?.kind === "no_results") ? (last.answer.followUps ?? []) : [];
  const outOfAsks = thread.quota?.asksLeft === 0;
  // pb2b: the limit sheet opens when the server refuses an ask over the limit (even if the app
  // thought some were left), or when a send is tried with none left.
  const [limitOpen, setLimitOpen] = useState(false);
  // Only the daily refusal (the server's quota says none left), never the burst limit's plain 429.
  const refusedId = last?.status === "done" && last.answer?.kind === "rate_limited" && outOfAsks ? last.id : null;
  const [seenRefusal, setSeenRefusal] = useState<string | null>(null);
  if (refusedId && refusedId !== seenRefusal) {
    setSeenRefusal(refusedId);
    setLimitOpen(true);
  }

  async function onConsent(yes: boolean) {
    await answerMic({ kv, who, api: signedIn ? api : null, analytics, surface: `${PLATFORM}.ask` }, yes);
    setMic(yes ? "yes" : "no");
  }

  // Two shapes in one box of one height: a results page shows the question, everything else shows Tilly.
  // While the AI consent card is up, the question is not asked yet: Tilly keeps the header.
  const asked = chat ? null : thread.turns.length === 1 ? thread.turns[0]!.text : thread.turns.length === 0 && !aiCard ? openedWith : null;
  const header = (
    <View style={{ flexDirection: "row", gap: space[3], alignItems: "center", paddingHorizontal: space.gutter, paddingBottom: space[2] }}>
      <IconButton icon="caret-left" label="Back" onPress={back} />
      <CrossFade style={{ flex: 1, minHeight: TAP }} show={asked === null ? "tilly" : "question"} layers={{
        question: (
          <Pressable role="button" feedback="dim" aria-label={`Your question: ${asked ?? thread.turns[0]?.text ?? ""}. Edit`} onPress={() => composer.current?.edit(asked ?? "", { fresh: true })}
            style={{ minHeight: TAP, borderRadius: radius.pill, backgroundColor: c.fill, flexDirection: "row", alignItems: "center", gap: space[2], paddingHorizontal: space[4] }} testID="ask-question">
            <Icon name="sparkle" fill size={18} color={c["accent-text"]} />
            <Text variant="callout" lines={1} style={{ flex: 1 }}>{(asked ?? thread.turns[0]?.text) || "Voice note"}</Text>
          </Pressable>
        ),
        tilly: (
          <View style={{ flexDirection: "row", gap: space[3], alignItems: "center" }}>
            <TillyAvatar size={space[10]} />
            <View style={{ flex: 1 }}>
              <Text variant="title-3" heading>Tilly</Text>
              <Text variant="footnote" color="text-muted">Your going-out concierge</Text>
            </View>
          </View>
        ),
      }} />
    </View>
  );

  return (
    <Screen scroll={false} padded={false} testID="ask"
      bottom={
        <Composer ref={composer} chips={busy ? [] : chips} busy={busy}
          line={<AsksLeftLine text={asksLine(thread.quota)} />}
          sendOff={outOfAsks || aiHeld}
          onBlocked={() => { if (outOfAsks) setLimitOpen(true); }}
          placeholder={outOfAsks ? "No Asks left today" : thread.turns.length ? "Ask Tilly a follow-up" : "Ask for anything"}
          autoFocus={!params.q && params.voice !== "1" && params.poster !== "1" && Platform.OS !== "web"}
          onSend={(t, o) => {
            // Editing the question starts the results page again; anything else continues the chat.
            if (o.fresh) {
              conversationId.current = uuid();
              inflight.current?.ctrl.abort();
              inflight.current = null;
              dispatch({ type: "reset" });
              void ask({ text: t });
            } else void ask({ text: t }, { followUp: thread.turns.length > 0 });
          }}
          onChip={(t) => handlers.onFollowUp(t)}
          onVoice={() => { if (!aiHeld) setVoiceOpen(true); }}
          onPoster={() => setPosterOpen(true)} />
      }>
      {header}
      <ScrollView ref={scroller} keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        onContentSizeChange={() => {
          if (follow.current) scroller.current?.scrollToEnd({ animated: true });
        }}
        onScrollBeginDrag={() => {
          follow.current = false;
        }}
        contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: space[2], paddingBottom: space[6], gap: space[5] }} keyboardShouldPersistTaps="handled">
        {/* While the ask is up it is the page: its facts and both answers stay in view. */}
        {thread.turns.length === 0 && !aiAsks ? (
          <View style={{ gap: space[4] }} testID="ask-empty">
            <TillyBubble>Ask me for anything: food, things to do, events, family days or getaways. I look in our places first, then the web, and tell you how sure I am.</TillyBubble>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginLeft: INDENT }} role="group" aria-label="Try one">
              {(params.chat === "1" ? CHAT_STARTERS : EXAMPLES).map((t) => <Chip key={t} tilly onPress={() => void ask({ text: t })}>{t}</Chip>)}
            </View>
            <Pressable role="button" feedback="dim" onPress={() => setPosterOpen(true)} style={{ marginLeft: INDENT, flexDirection: "row", gap: space[2], alignItems: "center", minHeight: TAP }} testID="poster-open">
              <Icon name="cards" size={18} color={c["primary-text"]} />
              <Text variant="headline" color="primary-text">Got a poster or an invite? Send it to Tilly</Text>
            </Pressable>
            {thread.quota ? <QuotaLine q={thread.quota} /> : null}
          </View>
        ) : null}
        {aiCard}
        {notice ? <Notice tone="warning" icon="warning-circle">{notice}</Notice> : null}
        {/* A new turn fades in and rises 8 px; Reduce Motion: the fade alone. */}
        {thread.turns.map((t, i) => (
          <Appear key={t.id}>
            <TurnView turn={t} first={i === 0} chat={chat} now={now} quota={thread.quota} latest={i === thread.turns.length - 1} h={handlers} />
          </Appear>
        ))}
      </ScrollView>

      {/* The one host for the Ask screen: a card that arrives while the sheet is open does not move it. */}
      <BookingSheetHost />
      <TillyLimitSheet open={limitOpen} onClose={() => setLimitOpen(false)} perDay={thread.quota?.asksPerDay ?? null} member={signedIn} />
      <VoiceSheet open={voiceOpen && mic !== "loading"} onClose={() => setVoiceOpen(false)} recorder={recorder} consent={mic === "loading" ? null : mic} onConsent={onConsent}
        onNote={(note) => {
          setVoiceOpen(false);
          void ask({ voice: note }, { followUp: thread.turns.length > 0 });
        }} />
      <PosterSheet open={posterOpen} onClose={() => setPosterOpen(false)} port={posters} signedIn={signedIn}
        onSignIn={() => {
          setPosterOpen(false);
          router.push("/welcome");
        }} />
      <FeedbackSheet open={feedbackFor !== null} onClose={() => setFeedbackFor(null)} runId={feedbackFor?.runId} options={feedbackFor?.options ?? []}
        send={async (f) => {
          await tilly.feedback(f);
          if (f.kind === "wrong" && UUID.test(f.runId)) analytics.track("ask_report_wrong", { run_id: f.runId });
        }} />
    </Screen>
  );
}
