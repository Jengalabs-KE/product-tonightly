import { Chip, IconButton, Icon, Notice, Text, TillyAvatar, TillyBubble, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, Platform, Pressable, ScrollView, View } from "react-native";
import { hasRoute } from "@/src/shell/api";
import { useOffline } from "@/src/shell/OfflineBanner";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import world from "./fixture/world.json";
import { openLink, openOption, planHref, saveOption } from "./components/actions";
import { Composer, type ComposerHandle } from "./components/Composer";
import { FeedbackSheet } from "./components/FeedbackSheet";
import { CHAT_STARTERS, EXAMPLES, QuotaLine, TurnView } from "./components/TurnView";
import type { AskOption, AskStreamEvent } from "./model/contract";
import { classify, FAILURE_COPY } from "./model/failure";
import type { World } from "./model/fixtureTilly";
import { uuid } from "./model/ids";
import { EMPTY_THREAD, threadReducer, type Turn } from "./model/thread";
import { useTilly } from "./model/useTilly";
import { fixturePosters, livePosters } from "./poster/posterPort";
import { PosterSheet } from "./poster/PosterSheet";
import { VoiceSheet } from "./voice/VoiceSheet";

/** Level 2 may take 15 s (plan/03); past this the phone gives up and says so. */
const TIME_LIMIT_MS = 25_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ask and Tilly chat (B15; screens "Ask results" and "Tilly chat" in design/prototype).
 * Route: /ask. Optional params: q (ask this at once), voice=1 (open the voice sheet: "Voice is coming soon"), poster=1
 * (open "send us an event"), chat=1 (open as a chat with Tilly).
 */
export function AskScreen() {
  const params = useLocalSearchParams<{ q?: string; voice?: string; poster?: string; chat?: string }>();
  const router = useRouter();
  const c = useTheme().colors;
  const api = useApi();
  const analytics = useAnalytics();
  const session = useSession();
  const tilly = useTilly();
  // B31's routes are real: posters go there unless the fixture is chosen on purpose (tests, flow F-6).
  const posters = useMemo(() => (process.env.EXPO_PUBLIC_TILLY === "fixture" || !hasRoute("createSubmission") ? fixturePosters({ posters: (world as unknown as World).posters, anchor: (world as unknown as World).anchor }) : livePosters(api)), [api]);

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
  const last = thread.turns[thread.turns.length - 1];

  useEffect(() => {
    let live = true;
    void tilly.quota().then((q) => live && dispatch({ type: "quota", quota: q })).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [tilly]);

  useEffect(() => () => inflight.current?.ctrl.abort(), []);

  const ask = useCallback(async (input: { text: string }, opts: { followUp?: boolean } = {}) => {
    // A newer Ask replaces one still running: that turn says it stopped, so nothing spins for ever.
    if (inflight.current) {
      inflight.current.ctrl.abort();
      dispatch({ type: "stop", id: inflight.current.id });
    }
    const ctrl = new AbortController();
    const id = uuid();
    inflight.current = { ctrl, id };
    // Voice is not switched on (no free speech-to-text on the phone yet): every Ask here is typed.
    const mode = "text";
    const prevRun = opts.followUp ? [...thread.turns].reverse().find((t) => t.runId)?.runId : undefined;
    dispatch({ type: "start", id, text: input.text, mode });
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
        dispatch({ type: "slow", id, message: FAILURE_COPY.slow });
      }, TIME_LIMIT_MS);
    };
    arm();
    const onEvent = (e: AskStreamEvent) => {
      if (ctrl.signal.aborted) return;
      arm();
      dispatch({ type: "event", id, event: e });
      // VoiceOver has no live regions: say the answer's first line.
      if (e.type === "answer") {
        const a = e.answer;
        AccessibilityInfo.announceForAccessibility(a.kind === "options" ? a.intro : a.kind === "clarify" ? a.question : a.message);
      }
      if (e.type === "run" && UUID.test(e.runId)) analytics.track("ask_submitted", { mode, run_id: e.runId });
      if (e.type === "answer" && UUID.test(e.answer.runId) && (e.answer.kind === "options" || e.answer.kind === "no_results")) {
        const count = e.answer.kind === "options" ? e.answer.options.length : e.answer.closest.length;
        analytics.track("ask_results_shown", { run_id: e.answer.runId, count, level: e.answer.levelReached });
      }
    };
    try {
      await tilly.ask({ text: input.text, mode, conversationId: conversationId.current, followUpOf: prevRun, channel: "app" }, onEvent, ctrl.signal);
      // The stream ended. If no answer came (a cut connection), say so; a finished turn ignores this.
      if (!ctrl.signal.aborted) dispatch({ type: "fail", id, message: FAILURE_COPY.cut });
    } catch (e) {
      if (ctrl.signal.aborted && !timedOut) return;
      if (!timedOut) {
        // Offline, "too many", or an error: each is its own state (model/failure.ts).
        const f = classify(e, offlineRef.current);
        if (f.kind === "capped") {
          dispatch({ type: "capped", id, message: f.message });
          AccessibilityInfo.announceForAccessibility(f.message);
        } else dispatch({ type: "fail", id, message: f.message, kind: f.kind });
      }
    } finally {
      clearTimeout(timer);
      if (inflight.current?.ctrl === ctrl) inflight.current = null;
    }
  }, [tilly, analytics, thread.turns]);

  // Opened with a question (the voice and poster sheets open from their own params above).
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
    onRetry: (t: Turn) => {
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

  const header = !chat && thread.turns.length === 1 ? (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 16, paddingBottom: 8 }}>
      <IconButton icon="caret-left" label="Back" onPress={back} />
      <Pressable role="button" aria-label={`Your question: ${thread.turns[0]!.text}. Edit`} onPress={() => composer.current?.edit(thread.turns[0]!.text, { fresh: true })}
        style={{ flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.surface, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 }} testID="ask-question">
        <Icon name="sparkle" weight="fill" size={18} color={c["primary-text"]} />
        <Text variant="body" weight={500} truncate style={{ flex: 1, fontSize: 14 }}>{thread.turns[0]!.text || "Voice note"}</Text>
      </Pressable>
    </View>
  ) : (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 16, paddingBottom: 8 }}>
      <IconButton icon="caret-left" label="Back" onPress={back} />
      <TillyAvatar size={40} label={null} />
      <View style={{ flex: 1 }}>
        <Text variant="title-3" heading>Tilly</Text>
        <Text variant="caption" color="muted">Your going-out concierge</Text>
      </View>
    </View>
  );

  return (
    <Screen scroll={false} padded={false} testID="ask"
      bottom={
        <Composer ref={composer} chips={busy ? [] : chips} busy={busy}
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
          onVoice={() => setVoiceOpen(true)}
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
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
        {thread.turns.length === 0 ? (
          <View style={{ gap: 16 }} testID="ask-empty">
            <TillyBubble>Ask me for anything: food, drinks, events, nights out or getaways. I look in our places first, then the web, and tell you how sure I am.</TillyBubble>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginLeft: 42 }} role="group" aria-label="Try one">
              {(params.chat === "1" ? CHAT_STARTERS : EXAMPLES).map((t) => <Chip key={t} size="sm" variant="tilly" onPress={() => void ask({ text: t })}>{t}</Chip>)}
            </View>
            <Pressable role="button" onPress={() => setPosterOpen(true)} style={{ marginLeft: 42, flexDirection: "row", gap: 8, alignItems: "center", minHeight: 44 }} testID="poster-open">
              <Icon name="cards" size={18} color={c["primary-text"]} />
              <Text variant="label" color="primary">Got a poster or an invite? Send it to Tilly</Text>
            </Pressable>
            {thread.quota ? <QuotaLine q={thread.quota} /> : null}
          </View>
        ) : null}
        {notice ? <Notice tone="warning" icon="warning-circle">{notice}</Notice> : null}
        {thread.turns.map((t, i) => (
          <TurnView key={t.id} turn={t} first={i === 0} chat={chat} now={now} quota={thread.quota} latest={i === thread.turns.length - 1} h={handlers} />
        ))}
      </ScrollView>

      <VoiceSheet open={voiceOpen} onClose={() => setVoiceOpen(false)} />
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
