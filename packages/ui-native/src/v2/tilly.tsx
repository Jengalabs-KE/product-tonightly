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
/** Composer buttons are 40, as the prototype's composer. */
const CONTROL = 40;
/** The mic sits inside the field, which is a full target high so the mic's touch margin fits in it. */
const MIC = 40;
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

const STARTS_WITH_SCHEME = /^https?:\/\//i;
const WEB_LINKS = /\bhttps?:\/\/\S+/gi;

/** A closing bracket and what opens it. It belongs to the address only when it was opened inside it. */
const OPENER: Record<string, string> = { ")": "(", "]": "[", "}": "{", ">": "<" };

/** Takes off what a sentence puts after an address: punctuation, closing quotes, "…", "'s" and brackets opened outside it. */
function trimAddress(raw: string): string {
  let url = raw;
  for (;;) {
    const last = url.slice(-1);
    const open = OPENER[last];
    if (/['’]s$/i.test(url)) url = url.slice(0, -2);
    else if (/[.,;:!?'"‘’“”«»…]/.test(last) || (open && url.split(last).length > url.split(open).length)) url = url.slice(0, -1);
    else return url;
  }
}

/** A host does not start with a mark; "[" starts an IPv6 address. Letters of any alphabet pass. */
const HOST = /^https?:\/\/(\[|[^\s/?#.\-_@!$&'()*+,;=:%~<>"\]{}|\\^`])/i;

/** An address in a text. `start` and `end` bound the run of non-spaces it was read from. */
type Found = { url: string; start: number; end: number };

/** Every web address in the text, in order. */
function webLinks(text: string): Found[] {
  const out: Found[] = [];
  for (const m of text.matchAll(WEB_LINKS)) {
    const url = trimAddress(m[0]);
    if (HOST.test(url)) out.push({ url, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** The first web address (http:// or https://) in the text, or null. It is read from the text only; nothing is fetched. */
export function findWebLink(text: string): string | null {
  return webLinks(text)[0]?.url ?? null;
}

/** What one change put into the text: next.slice(from, to), between what both texts start and end with. */
function changed(prev: string, next: string): { from: number; to: number } {
  const most = Math.min(prev.length, next.length);
  let from = 0;
  while (from < most && prev[from] === next[from]) from++;
  let tail = 0;
  while (tail < most - from && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  return { from, to: next.length - tail };
}

/**
 * True when this change brought the address whole, as a paste does: it put in more than one character there, and the
 * address did not just grow out of the one that stood in the same place (typing, a keyboard suggestion).
 */
function pasted(prev: string, link: Found, { from, to }: { from: number; to: number }): boolean {
  if (to - from < 2 || from >= link.end || to <= link.start) return false;
  const before = /^\S*/.exec(prev.slice(link.start))![0];
  return !(STARTS_WITH_SCHEME.test(before) && link.url.startsWith(before));
}

/**
 * True when this change typed a space right after the address, so it is finished. A space that was already there,
 * in front of the words that follow, does not count: the address may still be half typed or half edited.
 */
function finished(next: string, link: Found, { from, to }: { from: number; to: number }): boolean {
  return link.end < to && /\s/.test(next.slice(from, to)) && next.slice(link.end, Math.max(from, link.end)).trim() === "";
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
   * Send: the trimmed text. Never called with blank text, and not twice for the same text: change it first.
   * Answer false when nothing was sent (offline), so the same text can be sent again.
   */
  onSend?: (text: string) => unknown;
  /** Default "unavailable": no mic until the app knows the phone can listen for free. */
  voice?: TillyVoice;
  onMic?: () => void;
  onPhoto?: () => void;
  /**
   * A web address was pasted or typed into the field; every address is reported. A paste reports at once; a typed
   * or edited address reports when it is finished (a space typed after it, or send). The kit never opens or fetches it.
   * Answer false when the address was not taken (offline), so it is reported again.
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
  /**
   * The addresses already reported, so each is reported once. Held here and not in the composer, which a closed sheet
   * removes. An address the app's text already holds when the sheet is first drawn counts as reported.
   */
  const reported = useRef<string[] | null>(null);
  if (reported.current === null) reported.current = webLinks(value ?? "").map((l) => l.url);
  return (
    <Sheet open={open} title="Tilly" onClose={onClose} detent="medium" inline={inline}>
      <View style={{ paddingHorizontal: tokens.space.gutter, paddingTop: tokens.space[2], gap: tokens.space[3] }}>
        {label ? <ContextChip label={label} onClear={onClearContext} /> : null}
        {children}
        {shown.length > 0 ? <PromptTray prompts={shown} onPrompt={onPrompt} /> : null}
        <Composer value={value} onChangeText={onChangeText} onSend={onSend} voice={voice} onMic={onMic} onPhoto={onPhoto} onPasteLink={onPasteLink} reportedRef={reported as RefObject<string[]>} />
      </View>
    </Sheet>
  );
}

function ContextChip({ label, onClear }: { label: string; onClear?: () => void }) {
  const c = useTheme().colors;
  return (
    <View testID="tilly-context" style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", height: CHIP, paddingLeft: 14, borderRadius: R.pill, backgroundColor: c.fill }}>
      <Text variant="body" lines={1} style={{ flexShrink: 1 }}>{label}</Text>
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
          style={{ maxWidth: "100%", height: CHIP, paddingHorizontal: 14, borderRadius: R.pill, justifyContent: "center", backgroundColor: c.fill }}>
          <Text variant="body" lines={1}>{p}</Text>
        </Pressable>
      ))}
    </View>
  );
}

type ComposerProps = Pick<TillySheetProps, "value" | "onChangeText" | "onSend" | "onMic" | "onPhoto" | "onPasteLink"> & { voice: TillyVoice; reportedRef: RefObject<string[]> };

function Composer({ value, onChangeText, onSend, voice, onMic, onPhoto, onPasteLink, reportedRef }: ComposerProps) {
  const theme = useTheme();
  const c = theme.colors;
  const [own, setOwn] = useState("");
  const [focused, setFocused] = useState(false);
  const text = value ?? own;
  const canSend = text.trim().length > 0;
  const listening = voice === "listening";

  /** The text last sent, so two taps send it once. Let go as soon as the text changes. */
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (sent.current !== text) sent.current = null;
  }, [text]);

  const report = (url: string) => {
    if (reportedRef.current.includes(url)) return;
    // Not taken (false): it stays unreported, and is told again.
    if (onPasteLink?.(url) !== false) reportedRef.current.push(url);
  };

  /**
   * Forgets what was reported once the person's text holds no address at all. While it holds one, that may be an
   * edit still going on, which can end where it started.
   */
  const forgetIfNone = (links: Found[]) => {
    if (links.length === 0) reportedRef.current = [];
  };

  const change = (next: string) => {
    sent.current = null;
    if (value === undefined) setOwn(next);
    onChangeText?.(next);
    const links = webLinks(next);
    // An address the app itself takes out of the field is not forgotten here: the app's sheet does that once the
    // address has its card, and a second paste must not make a second card.
    forgetIfNone(links);
    const edit = changed(text, next);
    for (const link of links) if (pasted(text, link, edit) || finished(next, link, edit)) report(link.url);
  };

  const send = () => {
    const trimmed = text.trim();
    if (!trimmed || sent.current === text) return;
    const links = webLinks(trimmed);
    forgetIfNone(links);
    for (const link of links) report(link.url);
    sent.current = text;
    if (onSend?.(trimmed) === false) {
      sent.current = null;
      return;
    }
    // Sent: the same address in the next message is news again.
    reportedRef.current = [];
    if (value === undefined) setOwn("");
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
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", height: TAP, paddingLeft: 14, paddingRight: voice === "unavailable" ? 14 : 1, borderRadius: R.pill, backgroundColor: c.fill, borderWidth: 1, borderColor: focused ? c.primary : "transparent" }}>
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
            style={[typeStyle(theme, "body-lg"), { flex: 1, minWidth: 0, height: TAP - 2, paddingVertical: 0, color: c.text, outlineWidth: 0 }]}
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
