<<<<<<< HEAD
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Pressable, View } from "react-native";
import { ConsentCard } from "@/src/shell/ConsentCard";
import type { ConsentWords } from "@/src/shell/consents";
import { Button, Icon, Notice, Sheet, Text, radius, space, useReducedMotion, useTheme } from "@/src/shell/ui";
=======
import { Button, Notice, Sheet } from "@tonightly/ui-native";
import { View } from "react-native";
>>>>>>> origin/main
import type { VoiceNote } from "../model/contract";
import type { MicAnswer } from "./micConsent";
import type { Recorder } from "./recorder.types";

<<<<<<< HEAD
/** The hold-to-talk button: the biggest spacing steps, so it is easy to find and hold. */
const HOLD = space[16] + space[8];

type Step = "consent" | "asking-phone" | "ready" | "recording" | "blocked" | "unavailable" | "too-short";

=======
>>>>>>> origin/main
/**
 * Voice Ask, for now: "Voice is coming soon".
 *
 * `expo-audio` records sound but does not turn speech into words, and no free on-device
 * speech-to-text module is in the app (see `speechToText.ts`). Sending audio to a paid
 * speech service is not allowed (zero spend, 2 Dec). So this sheet records nothing:
 * it asks no microphone consent, asks the phone for no microphone permission, starts no
 * recorder and never calls `onNote`. That holds even when `/ask?voice=1` opens it after an
 * earlier yes, and when the recorder says `available: true` (web and phone).
 *
 * The props stay as they were so `AskScreen` compiles unchanged; the sheet reads none of
 * them except `open` and `onClose`. When a free on-device module is added, set
 * `ON_DEVICE_SPEECH_TO_TEXT` (`speechToText.ts`) and bring the consent, permission and hold-to-talk steps back
 * (they are in git history, and C-MIC in `micConsent.ts` is kept for that day).
 */
type Props = {
  open: boolean;
  onClose: () => void;
  recorder: Recorder;
  consent: MicAnswer;
  onConsent: (yes: boolean) => Promise<void>;
  onNote: (note: VoiceNote) => void;
};

<<<<<<< HEAD
/** Mounted only while open, so every opening starts from the right step. */
export function VoiceSheet(p: Props) {
  return p.open ? <VoiceBody {...p} /> : null;
}

function VoiceBody({ onClose, recorder, consent, onConsent, onNote }: Props) {
  const c = useTheme().colors;
  const reduceMotion = useReducedMotion();
  const [step, setStep] = useState<Step>(() => (!recorder.available ? "unavailable" : consent === "yes" ? "asking-phone" : "consent"));
  const [secs, setSecs] = useState(0);
  const [tapMode, setTapMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pressAt = useRef(0);
  // idle → starting → recording → stopping. Refs, because presses arrive faster than renders.
  const phase = useRef<"idle" | "starting" | "recording" | "stopping">("idle");
  const tap = useRef(false);
  const starting = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulse = useRef(new Animated.Value(1)).current;
  /** Set once the sheet closes: anything that finishes later releases the microphone instead. */
  const closed = useRef(false);

  // Leaving the screen or closing the sheet always lets go of the microphone.
  const rec = useRef(recorder);
  useEffect(() => {
    rec.current = recorder;
  }, [recorder]);
  useEffect(() => () => {
    closed.current = true;
    phase.current = "idle";
    void (starting.current ?? Promise.resolve()).finally(() => rec.current.cancel());
  }, []);

  // Already said yes before: straight to the phone's own permission (it answers at once when granted).
  useEffect(() => {
    if (step !== "asking-phone" || consent !== "yes") return;
    let live = true;
    void recorder.requestPermission().then((ok) => {
      if (closed.current) return void recorder.cancel();
      if (live) setStep(ok ? "ready" : "blocked");
    });
    return () => {
      live = false;
    };
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step !== "recording" || reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.12, duration: 600, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [step, reduceMotion, pulse]);

  const clearTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => clearTimer, []);

  function begin(byTap: boolean) {
    if (phase.current !== "idle") return;
    phase.current = "starting";
    tap.current = byTap;
    setTapMode(byTap);
    setFailed(false);
    starting.current = recorder.start().then(
      () => {
        if (closed.current) {
          // Closed while the microphone was getting ready: stop it now, nothing is kept.
          void recorder.cancel();
          return false;
        }
        if (phase.current !== "starting") return true; // released while starting: finish() takes it from here
        phase.current = "recording";
        setSecs(0);
        setStep("recording");
        const t0 = Date.now();
        clearTimer();
        timer.current = setInterval(() => {
          const sec = (Date.now() - t0) / 1000;
          setSecs(sec);
          if (sec >= MAX_SECONDS) void finish();
        }, 250);
        return true;
      },
      () => {
        phase.current = "idle";
        setFailed(true);
        return false;
      },
    );
  }

  async function finish() {
    if (phase.current !== "starting" && phase.current !== "recording") return;
    phase.current = "stopping";
    clearTimer();
    // A release before the microphone was ready waits for it, so it never records on with no finger down.
    const ok = await (starting.current ?? Promise.resolve(true));
    const note = ok ? await recorder.stop().catch(() => null) : null;
    phase.current = "idle";
    tap.current = false;
    setTapMode(false);
    if (!ok) return;
    // Closed (Cancel or the sheet's X) while the note was being finished: nothing is sent.
    if (closed.current) {
      if (note) recorder.discard(note);
      return;
    }
    if (!note || note.seconds < 0.8) {
      if (note) recorder.discard(note);
      setStep("too-short");
      return;
    }
    AccessibilityInfo.announceForAccessibility("Sent to Tilly.");
    onNote(note);
  }

  async function close() {
    clearTimer();
    closed.current = true;
    phase.current = "idle";
    await (starting.current ?? Promise.resolve()).catch(() => undefined);
    await recorder.cancel();
    onClose();
  }

  async function answer(yes: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await onConsent(yes);
    } finally {
      setBusy(false);
    }
    if (!yes) return onClose();
    // Closed while the answer was being saved: no pop-up over a screen with no sheet.
    if (closed.current) return;
    setStep("asking-phone");
    const ok = await recorder.requestPermission();
    if (closed.current) return void recorder.cancel();
    setStep(ok ? "ready" : "blocked");
  }

  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const canTalk = step === "ready" || step === "recording" || step === "too-short";

  return (
    <Sheet open title="Ask by voice" onClose={() => void close()}>
      {step === "consent" ? (
        <View style={{ gap: space[3], padding: space.gutter }} testID="mic-consent">
          {/* The shared card: same look and equal buttons as every other consent (docs/legal/07 rule 3). */}
          <ConsentCard words={C_MIC as unknown as ConsentWords} icon="microphone" answer={null} busy={busy} onAnswer={(yes) => void answer(yes)} />
        </View>
      ) : null}
      {step === "asking-phone" ? <Text variant="body" color="text-2" style={{ padding: space.gutter }}>Waiting for your phone to allow the microphone…</Text> : null}
      {step === "blocked" ? (
        <View style={{ gap: space[3], padding: space.gutter }}>
          <Notice tone="warning" icon="warning-circle">Your phone has the microphone switched off for Plansy. Turn it on in your phone's settings, or type your Ask instead.</Notice>
          <Button kind="tinted" onPress={() => void close()}>Type instead</Button>
        </View>
      ) : null}
      {step === "unavailable" ? (
        <View style={{ gap: space[3], padding: space.gutter }} testID="voice-unavailable">
          <Notice tone="plain" icon="info">Voice Asks aren't switched on in this version of the app yet. Type your Ask instead.</Notice>
          <Button kind="tinted" onPress={() => void close()}>Type instead</Button>
        </View>
      ) : null}
      {canTalk ? (
        <View style={{ alignItems: "center", gap: space[4], padding: space.gutter }}>
          {failed ? <Notice tone="warning" icon="warning-circle">The microphone didn't start. Another app may be using it. Try again, or type instead.</Notice> : null}
          <Text variant="body" color="text-2" style={{ textAlign: "center" }}>
            {step === "recording" ? (tapMode ? "Listening… tap again to send." : "Listening… let go to send.") : step === "too-short" ? "That was too short. Hold the button while you talk." : "Hold to talk. Say what you want, like \"live music tonight under 1,500\"."}
          </Text>
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Pressable
              role="button"
              testID="voice-hold"
              // A finger that drifts while talking keeps recording; only letting go sends.
              pressRetentionOffset={{ top: 120, bottom: 120, left: 120, right: 120 }}
              aria-label={step === "recording" ? "Stop and send" : "Hold to talk, or tap to start and tap again to send"}
              // Screen readers (TalkBack, VoiceOver) send "activate", not presses: it starts, then sends.
              accessibilityActions={[{ name: "activate" }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName !== "activate") return;
                if (phase.current === "idle") begin(true);
                else void finish();
              }}
              onPressIn={() => {
                pressAt.current = Date.now();
                if (phase.current === "idle") begin(false);
              }}
              onPressOut={() => {
                const held = Date.now() - pressAt.current;
                // A quick first tap leaves it recording until the next tap; a hold sends on release.
                if (!tap.current && held < 350 && phase.current !== "idle") {
                  tap.current = true;
                  setTapMode(true);
                  return;
                }
                void finish();
              }}
              style={{ width: HOLD, height: HOLD, borderRadius: radius.icon, backgroundColor: step === "recording" ? c.accent : c.primary, alignItems: "center", justifyContent: "center" }}>
              <Icon name="microphone" fill size={space[10]} color={c["on-primary"]} />
            </Pressable>
          </Animated.View>
          <Text variant="headline" color="text-muted" aria-live="off">{`${mm(secs)} / ${mm(MAX_SECONDS)}`}</Text>
          {step === "recording" ? <View style={{ alignSelf: "center" }}><Button kind="plain" size="sm" onPress={() => void close()}>Cancel</Button></View> : null}
        </View>
      ) : null}
=======
/** Mounted only while open, so every opening starts from the same sheet. */
export function VoiceSheet({ open, onClose }: Props) {
  if (!open) return null;
  return (
    <Sheet open title="Ask by voice" onClose={onClose}>
      <View style={{ gap: 12 }} testID="voice-coming-soon">
        <Notice tone="plain" icon="info">Voice is coming soon. Type your Ask instead.</Notice>
        <Button variant="secondary" onPress={onClose}>Type instead</Button>
      </View>
>>>>>>> origin/main
    </Sheet>
  );
}
