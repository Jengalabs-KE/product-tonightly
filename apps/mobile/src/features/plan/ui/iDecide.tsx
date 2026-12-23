/** The parts the "I decide" screens share (plan/25): the drawing, the day and time, a place by name, and what to send. */
import { clockIn, dayIn, iDecideHeadline, type IDecideFacts, type IDecideWhen, type ResponseOf } from "@tonightly/contracts";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Platform, Share, StyleSheet, Text as PlainText, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { SvgXml } from "react-native-svg";
import { messageFor } from "@/src/shell/api";
import { useApi } from "@/src/shell/Shell";
import { Appear, Button, Chip, ChipRow, Field, Icon, IconButton, MOTION, Notice, Pressable, radius, Segmented, space, Surface, TAP, Text, typeStyle, useHaptics, useReducedMotion, useTheme } from "@/src/ui";
import { fadeTo, springTo } from "@/src/ui/motion";
import { clockWords, monthAfter, monthWeeks, partOf, timesOf, type DayPart } from "../logic/iDecide";
import { addDays, dayText, relativeDay } from "../logic/time";
import { WALLPAPERS } from "./wallpapers";

/** A card with a heading. */
export function Block({ title, note, children, testID }: { title?: string; note?: string; children: ReactNode; testID?: string }) {
  return (
    <Surface flat testID={testID} style={{ padding: space[4], gap: space[3], borderRadius: radius.lg }}>
      {title ? <View style={{ gap: space[1] }}><Text variant="headline" heading>{title}</Text>{note ? <Text variant="footnote" color="text-muted">{note}</Text> : null}</View> : null}
      {children}
    </Surface>
  );
}

const PHASE: Record<IDecideFacts["phase"], string> = { asking: "Asking", on: "It's on", off: "Called off", over: "Over" };

/** The question over its drawing. `popped` marks the moment "It's on" was said here: the tick pops once. */
export function AskHero({ facts, by, popped }: { facts: IDecideFacts; by: string; popped?: boolean }) {
  const c = useTheme().colors;
  return (
    <View testID="ask-hero" style={{ minHeight: 240, borderRadius: radius.xl, overflow: "hidden", padding: space[5], gap: space[2], justifyContent: "flex-end" }}>
      <View aria-hidden style={StyleSheet.absoluteFill}>
        <SvgXml xml={WALLPAPERS[facts.wallpaper]} width="100%" height="100%" preserveAspectRatio="xMaxYMid slice" />
        {/* Words must read on every drawing, light or dark. */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c["photo-glass"] }]} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: c["photo-glass"] }]} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], marginBottom: "auto" }}>
        <Text variant="footnote" color="inherit" weight={600} style={{ color: c["on-photo"], flex: 1 }}>{by}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[3], paddingVertical: space[1], borderRadius: radius.pill, backgroundColor: c["photo-glass"] }}>
          {facts.phase === "on" ? <Tick pop={!!popped} /> : null}
          <Text variant="footnote" color="inherit" weight={600} style={{ color: c["on-photo"] }}>{PHASE[facts.phase]}</Text>
        </View>
      </View>
      <Appear key={iDecideHeadline(facts)}>
        <Text variant="title-1" heading color="inherit" style={{ color: c["on-photo"] }} >{iDecideHeadline(facts)}</Text>
      </Appear>
      <Text variant="body-lg" color="inherit" style={{ color: c["on-photo"] }}>{[dayIn(facts.start, facts.timeZone), facts.place.area].filter(Boolean).join(" · ")}</Text>
    </View>
  );
}

function Tick({ pop }: { pop: boolean }) {
  const c = useTheme().colors;
  const reduced = useReducedMotion();
  const v = useSharedValue(pop ? 0 : 1);
  useEffect(() => {
    if (pop) v.set(reduced ? fadeTo(1, MOTION.reduced) : springTo(1, "pop"));
  }, [pop, reduced, v]);
  const style = useAnimatedStyle(() => (reduced ? { opacity: v.get(), transform: [] } : { opacity: 1, transform: [{ scale: v.get() }] }), [reduced, v]);
  return <Animated.View aria-hidden style={style}><Icon name="check-circle" size={16} fill color={c["on-photo"]} /></Animated.View>;
}

// The day and the time ---------------------------------------------------------------------------

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const LONG_DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const PART_LABELS: ReadonlyArray<{ value: DayPart; label: string }> = [
  { value: "morning", label: "Morning" }, { value: "afternoon", label: "Afternoon" }, { value: "evening", label: "Evening" }, { value: "small", label: "After 12am" },
];

/** Today, tomorrow, or any day in a month view; then a half hour. `from` and `to` are the first and last day to offer. */
export function WhenPicker({ value, onChange, today, from = today, to }: { value: IDecideWhen; onChange: (w: IDecideWhen) => void; today: string; from?: string; to: string }) {
  const c = useTheme().colors;
  const quick = [today, addDays(today, 1)].filter((d) => d >= from && d <= to);
  const [month, setMonth] = useState(value.day.slice(0, 7));
  const [open, setOpen] = useState(!quick.includes(value.day));
  const [part, setPart] = useState<DayPart>(() => partOf(value.time));
  return (
    <View style={{ gap: space[3] }}>
      <View testID="when-picked"><Text variant="headline">{`${dayText(value.day)}, ${clockWords(value.time)}`}</Text></View>
      <ChipRow label="Day">
        {quick.map((d) => <Chip key={d} selected={!open && value.day === d} onPress={() => { setOpen(false); onChange({ ...value, day: d }); }}>{d === today ? "Today" : relativeDay(d, today)}</Chip>)}
        <Chip selected={open} onPress={() => { setMonth(value.day.slice(0, 7)); setOpen(true); }}>Another day</Chip>
      </ChipRow>
      {open ? (
        <Appear>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <IconButton icon="caret-left" label="Month before" onPress={month > from.slice(0, 7) ? () => setMonth(monthAfter(month, -1)) : undefined} />
            <Text variant="label" style={{ flex: 1, textAlign: "center" }}>{MONTH.format(noon(`${month}-01`))}</Text>
            <IconButton icon="caret-right" label="Month after" onPress={month < to.slice(0, 7) ? () => setMonth(monthAfter(month, 1)) : undefined} />
          </View>
          <View aria-hidden style={{ flexDirection: "row" }}>
            {DAYS.map((d) => <Text key={d} variant="caption" color="text-muted" style={{ flex: 1, textAlign: "center" }}>{d}</Text>)}
          </View>
          {monthWeeks(month).map((week, i) => (
            <View key={i} style={{ flexDirection: "row" }}>
              {week.map((d, j) => {
                if (!d) return <View key={j} style={{ flex: 1 }} />;
                const off = d < from || d > to;
                const on = d === value.day;
                return (
                  <Pressable key={d} role="button" aria-label={LONG_DAY.format(noon(d))} aria-pressed={on} aria-disabled={off || undefined} disabled={off} haptic="selection" onPress={() => onChange({ ...value, day: d })}
                    testID={`day-${d}`} style={{ flex: 1, height: TAP, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: on ? c["primary-soft"] : "transparent" }}>
                    <Text variant="body-lg" color="inherit" weight={on ? 600 : undefined} style={{ color: on ? c["primary-text"] : c.text, opacity: off ? 0.4 : 1 }}>{String(Number(d.slice(8)))}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Appear>
      ) : null}
      <Segmented label="Part of the day" value={part} onChange={setPart} options={PART_LABELS} />
      <ChipRow label="Time">
        {timesOf(part, value.time).map((t) => <Chip key={t} selected={value.time === t} onPress={() => onChange({ ...value, time: t })}>{clockWords(t)}</Chip>)}
      </ChipRow>
      {part === "small" ? <Text variant="footnote" color="text-muted">{`This is early on ${dayText(value.day)}, before that day starts. For late that night, pick the next day.`}</Text> : null}
    </View>
  );
}

// A place by name --------------------------------------------------------------------------------

export type Hit = ResponseOf<"searchPlaces">["places"][number];

/** One line of a search, with its one button. */
export function PickRow({ name, meta, action, label, busy, disabled, onPress }: { name: string; meta?: string | null; action: string; label: string; busy?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], minHeight: 56 }}>
      <View style={{ flex: 1 }}>
        <Text variant="body-lg">{name}</Text>
        {meta ? <Text variant="footnote" color="text-muted">{meta}</Text> : null}
      </View>
      <Button kind="tinted" size="sm" label={label} loading={busy} disabled={disabled} onPress={onPress}>{action}</Button>
    </View>
  );
}

/** Finds a listed place by its name. */
export function PlaceFinder({ action, labelFor, busy, disabled, onPick }: { action: string; labelFor: (name: string) => string; busy?: string | null; disabled?: boolean; onPick: (p: Hit) => void }) {
  const api = useApi();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const search = async () => {
    if (looking || q.trim().length < 2) return;
    setLooking(true);
    setError(null);
    try {
      const r = await api.call("searchPlaces", { query: { q: q.trim(), limit: 12 } });
      setHits(r.places.filter((p) => p.status === "open" || p.status === "unverified"));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setLooking(false);
    }
  };
  return (
    <View style={{ gap: space[3] }}>
      <Field label="Which place?" icon="magnifying-glass" placeholder="Search places by name" value={q} onChangeText={setQ} maxLength={80} returnKeyType="search" onSubmitEditing={() => void search()} testID="place-q" />
      <Button kind="tinted" size="sm" loading={looking} disabled={q.trim().length < 2} onPress={() => void search()} testID="place-search">Search</Button>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {hits && !hits.length ? <Text variant="body" color="text-muted">Nothing by that name. Try another spelling.</Text> : null}
      {hits?.map((p) => <PickRow key={p.id} name={p.name} meta={kindWords(p)} action={action} label={labelFor(p.name)} busy={busy === p.id} disabled={disabled} onPress={() => onPick(p)} />)}
    </View>
  );
}
const kindWords = (p: Hit) => {
  const w = (p.subcategory ?? p.category).replace(/_/g, " ");
  return w.charAt(0).toUpperCase() + w.slice(1);
};

// What to send -----------------------------------------------------------------------------------

/**
 * Opens the phone's own share sheet with the message. False when the phone could not open it; closing it is not a
 * failure. The app is never told whether, or where, anything was sent.
 */
export async function openShare(message: string): Promise<boolean> {
  try {
    await Share.share({ message });
    return true;
  } catch (e) {
    return (e as { name?: string })?.name === "AbortError";
  }
}

/** A sheet on this page must have left before the phone can show its own. */
export const afterSheet = (): Promise<void> => new Promise((done) => setTimeout(done, Platform.OS === "web" ? 0 : MOTION.slow + MOTION.celebrate));

/** The message, for as long as it is news: to read, and to open the share sheet with again. */
export function SendCard({ title, text, venue = [], failed, onShare, onClose }: { title: string; text: string; venue?: readonly string[]; failed: boolean; onShare: (message: string) => void; onClose: () => void }) {
  const c = useTheme().colors;
  return (
    <Appear testID="send-card">
      <Block title={title} note="Nothing is sent until you send it yourself. You pick the chat.">
        <Message text={text} testID="send-text" bg={c.fill} />
        {failed ? <Notice tone="warning">Your phone didn&apos;t open its share sheet. Press and hold the message to copy it.</Notice> : null}
        <Button full icon="export" onPress={() => onShare(text)} testID="send-share">Share</Button>
        {venue.map((v) => (
          <View key={v} style={{ gap: space[2] }}>
            <Text variant="label">Tell the venue too. Plansy doesn&apos;t.</Text>
            <Message text={v} bg={c.fill} />
            <Button kind="tinted" size="sm" icon="export" onPress={() => onShare(v)}>Share with the venue</Button>
          </View>
        ))}
        <View style={{ alignItems: "center" }}><Button kind="plain" onPress={onClose} testID="send-done">Done</Button></View>
      </Block>
    </Appear>
  );
}
/** The phone's own text, because only that can be selected and copied. */
function Message({ text, bg, testID }: { text: string; bg: string; testID?: string }) {
  const theme = useTheme();
  return <View style={{ padding: space[4], borderRadius: radius.md, backgroundColor: bg }}><PlainText selectable testID={testID} style={[typeStyle(theme, "body-lg"), { color: theme.colors.text }]}>{text}</PlainText></View>;
}

/** Opens the share sheet by itself, once, for each piece of news. */
export function useSend() {
  const play = useHaptics();
  const [news, setNews] = useState<{ title: string; text: string; venue: readonly string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const share = useCallback(async (message: string) => { setFailed(false); setFailed(!(await openShare(message))); }, []);
  const tell = useCallback((title: string, text: string, o: { venue?: readonly string[]; haptic?: "success" | "warning" } = {}) => {
    if (o.haptic) play(o.haptic);
    setNews({ title, text, venue: o.venue ?? [] });
    void share(text);
  }, [play, share]);
  return { news, failed, share, tell, close: () => setNews(null) };
}

/** "Fri 25 Dec, 7pm". */
export const whenWords = (f: Pick<IDecideFacts, "start" | "timeZone">) => `${dayIn(f.start, f.timeZone)}, ${clockIn(f.start, f.timeZone)}`;
