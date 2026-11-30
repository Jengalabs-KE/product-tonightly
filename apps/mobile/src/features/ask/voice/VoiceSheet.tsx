import { Button, Icon, Notice, Sheet, Text, useTheme } from "@tonightly/ui-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, View } from "react-native";
import { ConsentCard } from "@/src/shell/ConsentCard";
import type { ConsentWords } from "@/src/shell/consents";
import type { VoiceNote } from "../model/contract";
import { C_MIC, MAX_SECONDS, type MicAnswer } from "./micConsent";
import type { Recorder } from "./recorder.types";

type Step = "consent" | "asking-phone" | "ready" | "recording" | "blocked" | "unavailable" | "too-short";

/**
 * Voice Ask: our C-MIC ask first (only if not answered), then the phone's pop-up, then hold to talk.
 * Holding records; a quick tap starts it and a second tap stops it (for screen readers and switch use).
 */
type Props = {
  open: boolean;
  onClose: () => void;
  recorder: Recorder;
  consent: MicAnswer;
  onConsent: (yes: boolean) => Promise<void>;
  onNote: (note: VoiceNote) => void;
};

/** Mounted only while open, so every opening starts from the right step. */
export function VoiceSheet(p: Props) {
  return p.open ? <VoiceBody {...p} /> : null;
}

function VoiceBody({ onClose, recorder, consent, onConsent, onNote }: Props) {
  const theme = useTheme();
  const c = theme.colors;
  const [step, setStep] = useState<Step>(() => (!recorder.available ? "unavailable" : consent === "yes" ? "asking-phone" : "consent"));
  const [secs, setSecs] = useState(0);
  const pressAt = useRef(0);
  const toggled = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pulse = useRef(new Animated.Value(1)).current;

  // Already said yes before: straight to the phone's own permission (it answers at once when granted).
  useEffect(() => {
    if (step !== "asking-phone" || consent !== "yes") return;
    let live = true;
    void recorder.requestPermission().then((ok) => live && setStep(ok ? "ready" : "blocked"));
    return () => {
      live = false;
    };
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step !== "recording" || theme.reduceMotion) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.12, duration: 600, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [step, theme.reduceMotion, pulse]);

  const clearTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => clearTimer, []);

  async function begin() {
    await recorder.start();
    setSecs(0);
    setStep("recording");
    const t0 = Date.now();
    clearTimer();
    timer.current = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      setSecs(s);
      if (s >= MAX_SECONDS) void finish();
    }, 250);
  }

  async function finish() {
    clearTimer();
    toggled.current = false;
    const note = await recorder.stop();
    if (!note || note.seconds < 0.8) {
      if (note) recorder.discard(note);
      setStep("too-short");
      return;
    }
    onNote(note);
  }

  async function close() {
    clearTimer();
    await recorder.cancel();
    onClose();
  }

  async function answer(yes: boolean) {
    await onConsent(yes);
    if (!yes) return onClose();
    setStep("asking-phone");
    const ok = await recorder.requestPermission();
    setStep(ok ? "ready" : "blocked");
  }

  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const canTalk = step === "ready" || step === "recording" || step === "too-short";

  return (
    <Sheet open title="Ask by voice" onClose={() => void close()}>
      {step === "consent" ? (
        <View style={{ gap: 12 }} testID="mic-consent">
          {/* The shared card: same look and equal buttons as every other consent (docs/legal/07 rule 3). */}
          <ConsentCard words={C_MIC as unknown as ConsentWords} icon="microphone" answer={null} onAnswer={(yes) => void answer(yes)} />
        </View>
      ) : null}
      {step === "asking-phone" ? <Text variant="body" color="text-2">Waiting for your phone to allow the microphone…</Text> : null}
      {step === "blocked" ? (
        <View style={{ gap: 12 }}>
          <Notice tone="warning" icon="warning-circle">Your phone has the microphone switched off for Plansy. Turn it on in your phone's settings, or type your Ask instead.</Notice>
          <Button variant="secondary" onPress={() => void close()}>Type instead</Button>
        </View>
      ) : null}
      {step === "unavailable" ? (
        <View style={{ gap: 12 }} testID="voice-unavailable">
          <Notice tone="plain" icon="info">Voice Asks aren't switched on in this version of the app yet. Type your Ask instead.</Notice>
          <Button variant="secondary" onPress={() => void close()}>Type instead</Button>
        </View>
      ) : null}
      {canTalk ? (
        <View style={{ alignItems: "center", gap: 14, paddingVertical: 8 }}>
          <Text variant="body" color="text-2" style={{ textAlign: "center" }} aria-live="polite">
            {step === "recording" ? "Listening… let go to send." : step === "too-short" ? "That was too short. Hold the button while you talk." : "Hold to talk. Say what you want, like \"live music tonight under 1,500\"."}
          </Text>
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Pressable
              role="button"
              testID="voice-hold"
              aria-label={step === "recording" ? "Stop and send" : "Hold to talk, or tap to start and tap again to send"}
              onPressIn={() => {
                pressAt.current = Date.now();
                if (step !== "recording") void begin();
              }}
              onPressOut={() => {
                const held = Date.now() - pressAt.current;
                // A quick tap leaves it recording until the next tap; a hold sends on release.
                if (held < 350 && !toggled.current) {
                  toggled.current = true;
                  return;
                }
                void finish();
              }}
              style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: step === "recording" ? c.accent : c.primary, alignItems: "center", justifyContent: "center" }}>
              <Icon name="microphone" weight="fill" size={40} color={step === "recording" ? c["on-accent"] : c["on-primary"]} />
            </Pressable>
          </Animated.View>
          <Text variant="label" color="muted" aria-live="off">{`${mm(secs)} / ${mm(MAX_SECONDS)}`}</Text>
          {step === "recording" ? <View style={{ alignSelf: "center" }}><Button variant="ghost" size="sm" onPress={() => void close()}>Cancel</Button></View> : null}
        </View>
      ) : null}
    </Sheet>
  );
}
