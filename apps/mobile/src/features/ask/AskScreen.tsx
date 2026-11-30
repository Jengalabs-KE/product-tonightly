import { Chip, IconButton, Icon, Notice, Text, TillyAvatar, TillyBubble, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ComponentRef } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { PLATFORM } from "@/src/shell/config";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession, useShell } from "@/src/shell/Shell";
import world from "./fixture/world.json";
import { openLink, openOption, planHref, saveOption } from "./components/actions";
import { Composer, type ComposerHandle } from "./components/Composer";
import { FeedbackSheet } from "./components/FeedbackSheet";
import { CHAT_STARTERS, EXAMPLES, QuotaLine, TurnView } from "./components/TurnView";
import type { AskOption, AskStreamEvent, VoiceNote } from "./model/contract";
import type { World } from "./model/fixtureTilly";
import { uuid } from "./model/ids";
import { EMPTY_THREAD, threadReducer, type Turn } from "./model/thread";
import { tillyMode, useTilly, useWho } from "./model/useTilly";
import { fixturePosters, livePosters } from "./poster/posterPort";
import { PosterSheet } from "./poster/PosterSheet";
import { answerMic, micAnswer, type MicAnswer } from "./voice/micConsent";
import { useRecorder } from "./voice/recorder";
import { VoiceSheet } from "./voice/VoiceSheet";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ask and Tilly chat (B15; screens "Ask results" and "Tilly chat" in design/prototype).
 * Route: /ask. Optional params: q (ask this at once), voice=1 (open the microphone), poster=1
 * (open "send us an event"), chat=1 (open as a chat with Tilly).
 */
export function AskScreen() {
  const params = useLocalSearchParams<{ q?: string; voice?: string; poster?: string; chat?: string }>();
  const router = useRouter();
  const c = useTheme().colors;
  const { kv } = useShell();
  const api = useApi();
  const analytics = useAnalytics();
  const session = useSession();
  const who = useWho();
  const tilly = useTilly();
  const recorder = useRecorder();
  const posters = useMemo(() => (tillyMode() === "fixture" ? fixturePosters({ posters: (world as unknown as World).posters, anchor: (world as unknown as World).anchor }) : livePosters(api)), [api]);

  const [thread, dispatch] = useReducer(threadReducer, EMPTY_THREAD);
  const conversationId = useRef(uuid());
  const inflight = useRef<AbortController | null>(null);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const composer = useRef<ComposerHandle>(null);
  const [voiceOpen, setVoiceOpen] = useState(params.voice === "1");
  const [posterOpen, setPosterOpen] = useState(params.poster === "1");
  const [feedbackFor, setFeedbackFor] = useState<Turn | null>(null);
  const [mic, setMic] = useState<MicAnswer>(null);
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  // "Tonight · 8pm" and "checked 2h ago" are worked out against this clock, refreshed each minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const signedIn = session.status === "signedIn";
  const busy = thread.turns.some((t) => t.status === "streaming");
  const chat = params.chat === "1" || thread.turns.length > 1;
  const last = thread.turns[thread.turns.length - 1];

  useEffect(() => {
    let live = true;
    void tilly.quota().then((q) => live && dispatch({ type: "quota", quota: q })).catch(() => undefined);
    void micAnswer(kv, who).then((m) => live && setMic(m));
    return () => {
      live = false;
    };
  }, [tilly, kv, who]);

  useEffect(() => () => inflight.current?.abort(), []);

  const ask = useCallback(async (input: { text?: string; voice?: VoiceNote }, opts: { followUp?: boolean } = {}) => {
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    const id = uuid();
    const mode = input.voice ? "voice" : "text";
    const prevRun = opts.followUp ? thread.turns[thread.turns.length - 1]?.runId : undefined;
    dispatch({ type: "start", id, text: input.text ?? "", mode });
    setNotice(null);
    const onEvent = (e: AskStreamEvent) => {
      if (ctrl.signal.aborted) return;
      dispatch({ type: "event", id, event: e });
      if (e.type === "run" && UUID.test(e.runId)) analytics.track("ask_submitted", { mode, run_id: e.runId });
      if (e.type === "answer" && UUID.test(e.answer.runId) && (e.answer.kind === "options" || e.answer.kind === "no_results")) {
        const count = e.answer.kind === "options" ? e.answer.options.length : e.answer.closest.length;
        analytics.track("ask_results_shown", { run_id: e.answer.runId, count, level: e.answer.levelReached });
      }
    };
    try {
      await tilly.ask({ text: input.text, voice: input.voice, mode, conversationId: conversationId.current, followUpOf: prevRun, channel: "app" }, onEvent, ctrl.signal);
    } catch (e) {
      if (ctrl.signal.aborted) return;
      dispatch({ type: "fail", id, message: e instanceof Error && /network|fetch/i.test(e.message) ? "We can't reach Tilly right now. Check your connection and try again." : "That didn't work on our side. Try again in a moment." });
    } finally {
      if (input.voice) recorder.discard(input.voice);
      if (inflight.current === ctrl) inflight.current = null;
    }
  }, [tilly, analytics, recorder, thread.turns]);

  // Opened with a question (the microphone and poster sheets open from their own params above).
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
    // After this render, so the first turn is not set inside the effect itself.
    if (q.length >= 2) void Promise.resolve().then(() => ask({ text: q }));
  }, [params.q, ask]);

  // Keep the newest turn in view in a chat; a first results page stays at the top.
  useEffect(() => {
    if (thread.turns.length > 1) setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
  }, [thread.turns.length, last?.options.length, last?.status]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/tonight"));

  const handlers = {
    saved,
    onOpen: (o: AskOption) => {
      const turn = thread.turns.find((t) => t.options.some((x) => x.refId === o.refId));
      openOption({ nav: router, analytics }, o, turn ? turn.options.findIndex((x) => x.refId === o.refId) + 1 : 0, turn?.runId);
    },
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
    onRetry: (t: Turn) => void ask({ text: t.text }, { followUp: thread.turns.length > 1 }),
    onNav: (href: string) => router.push(href),
  };

  const chips = last?.status === "done" && last.answer
    ? last.answer.kind === "options" || last.answer.kind === "no_results" ? last.answer.followUps : last.answer.kind === "clarify" ? last.answer.buttons : []
    : [];

  async function onConsent(yes: boolean) {
    setMic(yes ? "yes" : "no");
    await answerMic({ kv, who, api: signedIn ? api : null, analytics, surface: `${PLATFORM}.ask` }, yes);
  }

  const header = !chat && thread.turns.length === 1 ? (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingHorizontal: 16, paddingBottom: 8 }}>
      <IconButton icon="caret-left" label="Back" onPress={back} />
      <Pressable role="button" aria-label={`Your question: ${thread.turns[0]!.text}. Edit`} onPress={() => composer.current?.edit(thread.turns[0]!.text)}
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
          placeholder={thread.turns.length ? "Ask Tilly a follow-up" : "Ask for anything"}
          autoFocus={!params.q && params.voice !== "1" && params.poster !== "1" && Platform.OS !== "web"}
          onSend={(t) => void ask({ text: t }, { followUp: thread.turns.length > 0 })}
          onChip={(t) => handlers.onFollowUp(t, { clarify: last?.answer?.kind === "clarify" })}
          onVoice={() => setVoiceOpen(true)}
          onPoster={() => setPosterOpen(true)} />
      }>
      {header}
      <ScrollView ref={scroller} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 24, gap: 18 }} keyboardShouldPersistTaps="handled">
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

      <VoiceSheet open={voiceOpen} onClose={() => setVoiceOpen(false)} recorder={recorder} consent={mic} onConsent={onConsent}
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
