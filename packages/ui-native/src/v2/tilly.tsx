import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { TextInput, View } from "react-native";
import { tokens } from "./tokens";
import { typeStyle, useTheme } from "./theme";
import { GlassButton, Icon, Text } from "./base";
import { Pressable } from "./press";
import { Sheet } from "./structure";

/*
 * Tilly anywhere (UI plan 2.4): the button that opens Tilly from a nav bar, and the sheet it opens.
 * Kit parts only: all data comes in as props and every tap goes out as an event. Nothing here fetches,
 * records, calls a model or knows about routes. Jacaranda (the accent roles) is used for Tilly's mark
 * on the button and nowhere else; the sheet uses the neutral and Cobalt roles.
 */

const R = tokens.radius;
/** The smallest tap target (44 points). */
const TAP = tokens.space["cell-min"];
/** Composer controls and the field are 40 high, as the prototype's composer. */
const CONTROL = 40;
/** The mic sits inside the field (40 high with a 1 point edge). 36 is the smallest control a sheet has. */
const MIC = 36;
/** A chip's lowest height: with large text it grows, so every line shows. Half of it is the corner, at any height. */
const CHIP = 36;
/** Extra touch area so a control smaller than 44 points still has a 44 point target. */
const slop = (size: number) => Math.max(0, (TAP - size) / 2);

/* ---------------- the Tilly button: nav bars, top right ---------------- */

export type TillyButtonProps = { onPress?: () => void };

/** A 44 point glass circle with Tilly's mark in Jacaranda. Screen readers hear "Ask Tilly". */
export function TillyButton({ onPress }: TillyButtonProps) {
  const c = useTheme().colors;
  return (
    <Pressable role="button" aria-label="Ask Tilly" onPress={onPress} testID="tilly-button"
      style={{ width: TAP, height: TAP, borderRadius: R.pill, alignItems: "center", justifyContent: "center", backgroundColor: c.glass, borderWidth: 0.5, borderColor: c["glass-edge"] }}>
      <Icon name="sparkle" size={21} color={c.accent} fill />
    </Pressable>
  );
}

/* ---------------- links: the kit only reports them ---------------- */

const ADDRESS = /\bhttps?:\/\/\S+/gi;
/** Marks that end a sentence or a quote. At the end of an address they are not part of it. */
const END_MARKS = ".,;:!?'\"`…‘’“”«»‹›。、，！？";
/** A closing bracket at the end belongs to the address only when the address opened it. */
const OPENS: Record<string, string> = { ")": "(", "]": "[", "}": "{", ">": "<", "）": "（", "】": "【" };

function trimAddress(raw: string): string {
  let url = raw;
  for (;;) {
    const last = url.slice(-1);
    const open = OPENS[last];
    if (/['’]s$/i.test(url)) url = url.slice(0, -2);
    else if (END_MARKS.includes(last) || (open && url.split(last).length > url.split(open).length)) url = url.slice(0, -1);
    else return url;
  }
}

/** One address in a text: where it starts, the run of letters it sits in, the address itself, and whether a space follows. */
type Address = { at: number; raw: string; url: string; spaced: boolean };

function addresses(text: string): Address[] {
  return [...text.matchAll(ADDRESS)]
    .map((m) => ({ at: m.index, raw: m[0], url: trimAddress(m[0]), spaced: m.index + m[0].length < text.length }))
    .filter((a) => /^https?:\/\/[^\s/?#.@:-]/i.test(a.url));
}

/** The first web address (http:// or https://) in the text, or null. It is read from the text only; nothing is fetched. */
export function findWebLink(text: string): string | null {
  return addresses(text)[0]?.url ?? null;
}

/**
 * What the composer remembers. It lives with the sheet, not with the field, so closing the sheet loses none of it.
 * reported: the addresses the app has taken. typed: the field after the last change made in it. sent: the text just sent.
 */
type Memory = { reported: Set<string>; typed: string; sent: string | null };

/** An address that has left the text is forgotten, so it is reported again when it comes back. */
function forget(memory: Memory, held: readonly Address[]) {
  for (const url of memory.reported) if (!held.some((a) => a.url === url)) memory.reported.delete(url);
}

/**
 * The addresses one change finished, and whether what was reported before may now be forgotten.
 * An address nobody touched is finished when a space follows it. A changed one is finished when the change brought
 * it whole (a paste) or put the space after it; else it is still being typed or edited. A key press brings one
 * letter. A keyboard suggestion inside an address brings a word with no dot, slash or colon.
 */
function finished(prev: string, next: string, reported: ReadonlySet<string>): { now: Address[]; due: Address[]; settled: boolean } {
  let from = 0;
  while (from < prev.length && prev[from] === next[from]) from++;
  let tail = 0;
  while (tail < Math.min(prev.length, next.length) - from && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  const inserted = next.slice(from, next.length - tail);
  const before = addresses(prev);
  const now = addresses(next);
  const changed = now.filter((a) => !before.some((b) => b.raw === a.raw));
  const pasted = (a: Address) => {
    if (inserted.length < 2) return false;
    const old = a.at <= from ? before.find((b) => b.at === a.at) : undefined;
    if (!old || /[./:]/.test(inserted)) return true;
    // A whole different address over one already reported.
    return reported.has(old.url) && !a.url.startsWith(old.url) && !old.url.startsWith(a.url);
  };
  const spacedNow = (a: Address) => a.spaced && a.at + a.raw.length >= from && a.at + a.raw.length < next.length - tail;
  const due = now.filter((a) => (changed.includes(a) ? pasted(a) || spacedNow(a) : a.spaced));
  // While an address is being edited, what was reported is kept: put right again, it is not reported twice.
  return { now, due, settled: changed.length === 0 || changed.some(pasted) };
}

/* ---------------- the Tilly sheet ---------------- */

/** available: the mic shows. listening: the mic is on. unavailable: this phone has no free speech module, so there is no mic at all. */
export type TillyVoice = "available" | "listening" | "unavailable";
/** What Tilly already knows you are looking at, e.g. { label: "About Lantern House" }. */
export type TillyContext = { label: string };

export const TILLY_MAX_PROMPTS = 3;

export type TillySheetProps = {
  open: boolean;
  onClose: () => void;
  /** The context chip. Leave out (or pass null) and no chip is drawn. */
  context?: TillyContext | null;
  /** The chip's "×": ask about anything instead. */
  onClearContext?: () => void;
  /** Suggested questions for this screen. At most 3 are shown; with none, no tray is drawn. */
  prompts?: readonly string[];
  onPrompt?: (text: string) => void;
  /** The composer's text. Leave out and the field keeps its own text. */
  value?: string;
  onChangeText?: (text: string) => void;
  /**
   * Send: the trimmed text. Never called with blank text, and not twice with the same text unless the field changed
   * in between. Answer false when nothing was taken (offline, say): the text can then be sent again.
   */
  onSend?: (text: string) => unknown;
  /** Default "unavailable": no mic until the app knows the phone can listen for free. */
  voice?: TillyVoice;
  onMic?: () => void;
  onPhoto?: () => void;
  /**
   * A web address was pasted or typed into the field. Each one is reported once, whole: a paste at once; a typed or
   * edited address when it is finished (a space after it, or send). Answer false when it was not taken: it is then
   * offered again. The kit never opens or fetches it.
   */
  onPasteLink?: (url: string) => unknown;
  /** Render in place instead of in a Modal (gallery, tests), as the kit's Sheet. */
  inline?: boolean;
  /** Tilly's answers (a later row draws them). They sit between the context chip and the tray. */
  children?: ReactNode;
};

export function TillySheet({ open, onClose, context, onClearContext, prompts, onPrompt, value, onChangeText, onSend, voice = "unavailable", onMic, onPhoto, onPasteLink, inline, children }: TillySheetProps) {
  const shown = (prompts ?? []).filter((p) => p.trim().length > 0).slice(0, TILLY_MAX_PROMPTS);
  const label = context?.label.trim();
  const memoryRef = useRef<Memory>({ reported: new Set(), typed: "", sent: null });
  return (
    <Sheet open={open} title="Tilly" onClose={onClose} detent="medium" inline={inline}>
      <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: tokens.space[2], gap: tokens.space[3] }}>
        {label ? <ContextChip label={label} onClear={onClearContext} /> : null}
        {children}
        {shown.length > 0 ? <PromptTray prompts={shown} onPrompt={onPrompt} /> : null}
        <Composer memoryRef={memoryRef} value={value} onChangeText={onChangeText} onSend={onSend} voice={voice} onMic={onMic} onPhoto={onPhoto} onPasteLink={onPasteLink} />
      </View>
    </Sheet>
  );
}

function ContextChip({ label, onClear }: { label: string; onClear?: () => void }) {
  const c = useTheme().colors;
  return (
    <View testID="tilly-context" style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", minHeight: CHIP, paddingLeft: 14, borderRadius: CHIP / 2, backgroundColor: c.fill }}>
      <Text variant="body" style={{ flexShrink: 1, paddingVertical: 6 }}>{label}</Text>
      <Pressable role="button" aria-label="Ask about anything instead" onPress={onClear} hitSlop={slop(CHIP)}
        style={{ width: CHIP, height: CHIP, alignItems: "center", justifyContent: "center" }}>
        <Icon name="x" size={14} color={c["text-2"]} />
      </Pressable>
    </View>
  );
}

function PromptTray({ prompts, onPrompt }: { prompts: readonly string[]; onPrompt?: (text: string) => void }) {
  const c = useTheme().colors;
  return (
    <View testID="tilly-tray" role="group" aria-label="Suggestions" style={{ flexDirection: "row", flexWrap: "wrap", gap: tokens.space[2] }}>
      {prompts.map((p, i) => (
        <Pressable key={`${i}-${p}`} role="button" aria-label={p} onPress={() => onPrompt?.(p)} hitSlop={slop(CHIP)}
          style={{ maxWidth: "100%", minHeight: CHIP, paddingVertical: 6, paddingHorizontal: 14, borderRadius: CHIP / 2, justifyContent: "center", backgroundColor: c.fill }}>
          <Text variant="body">{p}</Text>
        </Pressable>
      ))}
    </View>
  );
}

type ComposerProps = Pick<TillySheetProps, "value" | "onChangeText" | "onSend" | "onMic" | "onPhoto" | "onPasteLink"> & { voice: TillyVoice; memoryRef: RefObject<Memory> };

function Composer({ value, onChangeText, onSend, voice, onMic, onPhoto, onPasteLink, memoryRef }: ComposerProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [own, setOwn] = useState("");
  const [focused, setFocused] = useState(false);
  const text = value ?? own;
  const canSend = text.trim().length > 0;
  const listening = voice === "listening";

  // A field that holds other words than the ones sent may be sent again.
  useEffect(() => {
    const memory = memoryRef.current;
    if (memory.sent !== null && memory.sent !== text.trim()) memory.sent = null;
  }, [text, memoryRef]);

  const report = (url: string) => {
    const { reported } = memoryRef.current;
    if (!reported.has(url) && onPasteLink?.(url) !== false) reported.add(url);
  };

  const change = (next: string) => {
    const memory = memoryRef.current;
    // The app changed the field itself: what it took out is forgotten.
    if (text !== memory.typed) forget(memory, addresses(text));
    memory.typed = next;
    memory.sent = null;
    if (value === undefined) setOwn(next);
    onChangeText?.(next);
    const { now, due, settled } = finished(text, next, memory.reported);
    if (settled) forget(memory, now);
    due.forEach((a) => report(a.url));
  };

  const send = () => {
    const memory = memoryRef.current;
    const trimmed = text.trim();
    // A second tap with nothing changed since the first sends nothing.
    if (!trimmed || trimmed === memory.sent) return;
    memory.sent = trimmed;
    addresses(trimmed).forEach((a) => report(a.url));
    if (onSend?.(trimmed) === false) memory.sent = null;
    else if (value === undefined) setOwn("");
  };

  return (
    <View>
      <View aria-live="polite" testID="tilly-voice-status">
        {listening ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[2], paddingHorizontal: tokens.space[1], marginBottom: tokens.space[2] }}>
            <View aria-hidden testID="tilly-wave" style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              {[8, 16, 22, 12, 18].map((h, i) => <View key={i} style={{ width: 3, height: h, borderRadius: R.pill, backgroundColor: c.primary }} />)}
            </View>
            <Text variant="body" color="text-2">Listening… tap to stop</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[2] }}>
        <GlassButton icon="camera" label="Send a photo or screenshot" size={CONTROL} onPress={onPhoto} />
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", height: CONTROL, paddingLeft: 14, paddingRight: voice === "unavailable" ? 14 : 2, borderRadius: R.pill, backgroundColor: c.fill, borderWidth: 1, borderColor: focused ? c.primary : "transparent" }}>
          <TextInput
            aria-label="Ask Tilly"
            placeholder="Ask Tilly…"
            placeholderTextColor={c["text-2"]}
            value={text}
            onChangeText={change}
            onSubmitEditing={send}
            submitBehavior="submit"
            returnKeyType="send"
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            style={[typeStyle(theme, "body-lg"), { flex: 1, minWidth: 0, height: CONTROL - 2, paddingVertical: 0, color: c.text, outlineWidth: 0 }]}
          />
          {voice === "unavailable" ? null : (
            <Pressable role="button" aria-label={listening ? "Stop listening" : "Ask by voice"} onPress={onMic} hitSlop={slop(MIC)} testID="tilly-mic"
              style={{ width: MIC, height: MIC, borderRadius: R.pill, alignItems: "center", justifyContent: "center", backgroundColor: listening ? c["primary-soft"] : "transparent" }}>
              <Icon name="microphone" size={20} color={listening ? c["primary-text"] : c["text-2"]} fill={listening} />
            </Pressable>
          )}
        </View>
        {canSend ? (
          <Pressable role="button" aria-label="Send" onPress={send} hitSlop={slop(CONTROL)} testID="tilly-send"
            style={{ width: CONTROL, height: CONTROL, borderRadius: R.pill, alignItems: "center", justifyContent: "center", backgroundColor: c.primary }}>
            <Icon name="arrow-up" size={20} color={c["on-primary"]} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
