import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, Platform, TextInput, View } from "react-native";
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
/** Composer controls are 40 high and the field at least 40 (it grows with large text), as the prototype's composer. */
const CONTROL = 40;
/** The mic sits inside the field (at least 40 high with a 1 point edge). 36 is the smallest control a sheet has. */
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
/** Letters of scripts written with no spaces between words (Thai, Lao, Tibetan, Myanmar, Khmer, Japanese, Chinese). */
const SPACELESS = /(?:[\u0E00-\u0FFF\u1000-\u109F\u1780-\u17FF\u3005-\u3007\u3040-\u30FF\u31F0-\u31FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF66-\uFF9F]|[\uD840-\uD87F][\uDC00-\uDFFF])+/g;
/** Marks that end a sentence or a quote, or open one. At the end of an address they are not part of it. */
const END_MARKS = ".,;:!?'\"`…‘’“”«»‹›。、，！？．：；｡､＂＇؟،؛۔।॥።፣፤፥፦፧፨([{<（【「『《〈〔［｛";
/** A closing bracket at the end belongs to the address only when the address opened it. */
const OPENS: Record<string, string> = { ")": "(", "]": "[", "}": "{", ">": "<", "）": "（", "】": "【", "」": "「", "』": "『", "》": "《", "〉": "〈", "〕": "〔", "］": "［", "｝": "｛" };
/** An address that is a scheme and a host, then "'s": only there is the "'s" the sentence's. */
const HOST_WITH_S = /^https?:\/\/[^/?#]+['’]s$/i;
/** A scheme and something of a host. "-" or "@" alone is none; before a name they stay part of the address. */
const HAS_HOST = /^https?:\/\/[-@]*[^\s/?#.@:-]/i;

/**
 * The address ends where a script with no spaces begins: what follows is the person's words. Such letters are part of
 * the address in a host name (before its first dot, at its start, or after a dot), and straight after "/", "=", "-" or
 * "_" in what follows the host. Straight after the first slash they are so only when more of an address follows.
 */
function beforeWords(run: string): string {
  const host = run.indexOf("//") + 2;
  const past = run.slice(host).search(/[/?#]/);
  const hostEnd = past < 0 ? run.length : host + past;
  const named = run.slice(host, hostEnd).includes("@");
  for (const { index } of run.matchAll(SPACELESS)) {
    if (index < hostEnd && (named || index === host || run[index - 1] === "." || !run.slice(host, index).includes("."))) continue;
    if (index > hostEnd && /[/=_-]/.test(run[index - 1]!) && (index > hostEnd + 1 || /[/?=&%]/.test(run.slice(index)))) return run;
    return run.slice(0, index);
  }
  return run;
}

/** Every run of letters that starts like an address, with where it starts. Two written with no space between are two. */
function runs(text: string): Array<{ at: number; raw: string }> {
  const found: Array<{ at: number; raw: string }> = [];
  const next = new RegExp(ADDRESS);
  for (let m = next.exec(text); m; m = next.exec(text)) {
    const raw = beforeWords(m[0]);
    found.push({ at: m.index, raw });
    next.lastIndex = m.index + raw.length;
  }
  return found;
}

/** Takes the closing marks off. The brackets are counted once, so a long row of them costs no more than a short one. */
function trimAddress(raw: string): string {
  const count: Record<string, number> = {};
  for (const letter of raw) count[letter] = (count[letter] ?? 0) + 1;
  let end = raw.length;
  for (;;) {
    const last = raw.charAt(end - 1);
    const open = OPENS[last];
    if ((last === "s" || last === "S") && HOST_WITH_S.test(raw.slice(0, end))) end -= 2;
    else if (last && (END_MARKS.includes(last) || (open !== undefined && (count[last] ?? 0) > (count[open] ?? 0)))) {
      count[last] = (count[last] ?? 0) - 1;
      end -= 1;
    } else return raw.slice(0, end);
  }
}

/** One address in a text: where it starts, the run of letters it sits in, the address itself, and whether more follows. */
type Address = { at: number; raw: string; url: string; spaced: boolean };

function addresses(text: string): Address[] {
  return runs(text)
    .map(({ at, raw }) => ({ at, raw, url: trimAddress(raw), spaced: at + raw.length < text.length }))
    .filter((a) => HAS_HOST.test(a.url));
}

/** Only the first few addresses of a text are reported; the others stay words. */
export const TILLY_MAX_LINKS = 3;
/** The most letters the field takes, as the Ask screen's field. */
export const TILLY_MAX_LETTERS = 200;

const firstLinks = (all: readonly Address[]) => new Set([...new Set(all.map((a) => a.url))].slice(0, TILLY_MAX_LINKS));

/**
 * The letters that count against the limit. An address that moves into its card is not asked: the first one always,
 * and the first few when the field holds nothing else.
 */
function letters(text: string): number {
  const all = addresses(text);
  if (!all[0]) return text.length;
  const carded = firstLinks(all);
  const rest = all.reduceRight((left, a) => (carded.has(a.url) ? left.slice(0, a.at) + left.slice(a.at + a.raw.length) : left), text);
  const words = [...rest].some((l) => !/\s/.test(l) && !END_MARKS.includes(l) && !(l in OPENS));
  if (!words) return 0;
  // Counted as it is asked: the first address out, a space in its place, and the spaces closed up.
  const { at, raw } = all[0];
  return `${text.slice(0, at)} ${text.slice(at + raw.length)}`.replace(/\s+/g, " ").trim().length;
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
 * letter. An address whose scheme was already written, and that the app has not taken, was begun by hand: whatever
 * is added to it (a picked word, ".com", two keys at once), it waits for a space or Send.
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
    if (a.at < from && /^https?:/i.test(prev.slice(a.at)) && !(old && reported.has(old.url))) return false;
    if (!old || /[./:]/.test(inserted)) return true;
    // A whole different address over one already reported.
    return reported.has(old.url) && !a.url.startsWith(old.url) && !old.url.startsWith(a.url);
  };
  const spacedNow = (a: Address) => a.spaced && a.at + a.raw.length >= from && a.at + a.raw.length < next.length - tail;
  const due = now.filter((a) => (changed.includes(a) ? pasted(a) || spacedNow(a) : a.spaced));
  // While an address is being edited, what was reported is kept: put right again, it is not reported twice.
  return { now, due, settled: changed.length === 0 || changed.some(pasted) };
}

/**
 * Says the line about the limit to VoiceOver, as the kit's controls do: a live line speaks on Android only,
 * so Android is skipped here.
 */
function announce(line: string) {
  if (Platform.OS === "android") return;
  try {
    AccessibilityInfo.announceForAccessibility?.(line);
  } catch {
    // No screen reader bridge (tests, web preview).
  }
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
   * edited address when it is finished (a space after it, or send). Only the first TILLY_MAX_LINKS addresses of the
   * text are reported. Answer false when it was not taken: it is then offered again. The kit never opens or fetches it.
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
  /** The text that stayed when a longer one was not taken, or when it was too long to send, and the line that says which. */
  const [kept, setKept] = useState<{ text: string; line: string } | null>(null);
  const limit = kept?.text === text ? kept.line : letters(text) >= TILLY_MAX_LETTERS ? `${TILLY_MAX_LETTERS} letters at most.` : null;
  const refuse = (not: "added" | "sent") => {
    const line = `Not ${not}: ${TILLY_MAX_LETTERS} letters at most.`;
    setKept({ text, line });
    announce(line);
  };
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
    // A change that would pass the limit is not taken at all: nothing is cut, and no half of an address is left.
    if (next.length > text.length && letters(next) > TILLY_MAX_LETTERS) return refuse("added");
    setKept(null);
    const memory = memoryRef.current;
    // The app changed the field itself: what it took out is forgotten.
    if (text !== memory.typed) forget(memory, addresses(text));
    memory.typed = next;
    memory.sent = null;
    if (value === undefined) setOwn(next);
    onChangeText?.(next);
    const { now, due, settled } = finished(text, next, memory.reported);
    if (settled) forget(memory, now);
    const first = firstLinks(now);
    due.forEach((a) => first.has(a.url) && report(a.url));
  };

  const send = () => {
    const memory = memoryRef.current;
    const trimmed = text.trim();
    // A second tap with nothing changed since the first sends nothing.
    if (!trimmed || trimmed === memory.sent) return;
    // Too long to ask whole: it is not sent cut, and it stays.
    if (letters(trimmed) > TILLY_MAX_LETTERS) return refuse("sent");
    memory.sent = trimmed;
    firstLinks(addresses(trimmed)).forEach(report);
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
      <View aria-live="polite" testID="tilly-limit">
        {limit ? <Text variant="footnote" color="text-2" style={{ paddingHorizontal: tokens.space[1], marginBottom: tokens.space[2] }}>{limit}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: tokens.space[2] }}>
        <GlassButton icon="camera" label="Send a photo or screenshot" size={CONTROL} onPress={onPhoto} />
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", minHeight: CONTROL, paddingLeft: 14, paddingRight: voice === "unavailable" ? 14 : 2, borderRadius: R.pill, backgroundColor: c.fill, borderWidth: 1, borderColor: focused ? c.primary : "transparent" }}>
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
            style={[typeStyle(theme, "body-lg"), { flex: 1, minWidth: 0, minHeight: CONTROL - 2, paddingVertical: 0, color: c.text, outlineWidth: 0 }]}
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
