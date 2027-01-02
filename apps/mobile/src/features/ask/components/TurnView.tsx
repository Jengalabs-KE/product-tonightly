import { useState } from "react";
import { View } from "react-native";
import { Appear, Button, Chip, ChipRow, Icon, MyBubble, Notice, Pressable, TAP, Tag, Text, TillyBubble, space, useTheme } from "@/src/ui";
import { nav } from "@/src/features/me/nav";
import { AREA_CHOICES } from "../../explore/hub/location";
import type { AskOption, AskQuota } from "../model/contract";
import { plannable, type Turn } from "../model/thread";
import { OptionRow, PickCard, type CardHandlers } from "./OptionCard";
import { OptionSkeleton } from "./skeletons";

export const EXAMPLES = ["Dinner for 6 on Friday, halal, under 2k", "Something outdoors this Saturday", "Sunday brunch with kids in Karen", "Comedy tomorrow"];
/** Tilly chat opens with these (docs/product/11, F-6). */
export const CHAT_STARTERS = ["Plan Friday with my crew", "Something new this weekend", "A day out with the kids"];

/** Tilly's words give the number to call for help. */
const CALLS_HELP = /\b999\b/;

/** Chat content sits to the right of Tilly's avatar: avatar width plus the gap beside it. */
export const INDENT = space[8] + space[2];

/** The status line's height, the same for "thinking" and for a step with its detail, so what is under it stays put. */
export const STATUS_HEIGHT = space[10];

export interface TurnHandlers extends Omit<CardHandlers, "saved"> {
  saved: Set<string>;
  /** Opens a card and records which Ask and which position it came from. */
  onOpenIn: (o: AskOption, turn: Turn) => void;
  onFollowUp: (text: string, opts?: { clarify?: boolean }) => void;
  onFeedback: (t: Turn) => void;
  onPlanAll: (options: AskOption[]) => void;
  onRetry: (t: Turn) => void;
  onNav: (href: string) => void;
}

function Searching({ step, detail }: { step: "ours" | "web"; detail?: string }) {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", gap: space[3], alignItems: "center", marginLeft: INDENT, minHeight: STATUS_HEIGHT }} role="status" aria-live="polite" testID={`searching-${step}`}>
      <Icon name={step === "web" ? "globe-hemisphere-east" : "magnifying-glass"} size={18} color={c.primary} />
      <View style={{ flex: 1 }}>
        <Text variant="footnote" weight={600} color={step === "web" ? "primary-text" : "text-2"}>{step === "web" ? "Searching the web…" : "Searching our places and events…"}</Text>
        {detail ? <Text variant="footnote" color="text-muted">{detail}</Text> : null}
      </View>
    </View>
  );
}

/** Before the first event: Tilly has the Ask and has not said anything yet. */
function Thinking() {
  const c = useTheme().colors;
  return (
    <View style={{ flexDirection: "row", gap: space[3], alignItems: "center", marginLeft: INDENT, minHeight: STATUS_HEIGHT }} role="status" aria-live="polite" testID="thinking">
      <Icon name="sparkle" fill size={18} color={c.primary} />
      <Text variant="footnote" weight={600} color="text-2">Tilly is thinking…</Text>
    </View>
  );
}

function Link({ children, onPress, testID }: { children: string; onPress: () => void; testID?: string }) {
  return (
    <Pressable role="link" feedback="dim" onPress={onPress} hitSlop={space[3]} testID={testID} style={{ minHeight: TAP, justifyContent: "center" }}>
      <Text variant="footnote" color="primary-text" weight={600}>{children}</Text>
    </Pressable>
  );
}

function QuotaLine({ q }: { q: AskQuota }) {
  return (
    <View testID="quota-line">
      <Text variant="footnote" color="text-muted" style={{ textAlign: "center" }}>
        {q.liveLeft > 0 ? `${q.liveLeft} of ${q.livePerDay} live web searches left today.` : "No live web searches left today. Tilly answers from what we already know until midnight."}
      </Text>
    </View>
  );
}

/**
 * The answers in the area that was asked for, and the ones in another area (F11). "Westlands" and "Near Westlands" are
 * how the question was read. With no area asked for, or an answer that names none, nothing is called further away.
 */
export function byArea(options: AskOption[], understood: readonly string[]): { here: AskOption[]; further: AskOption[] } {
  const said = understood.map((u) => u.replace(/^near /i, "").toLowerCase());
  const asked = new Set(AREA_CHOICES.map((a) => a.name.toLowerCase()).filter((n) => said.includes(n)));
  const far = (o: AskOption) => asked.size > 0 && !!o.area && !asked.has(o.area.toLowerCase());
  return { here: options.filter((o) => !far(o)), further: options.filter(far) };
}

/**
 * One Ask and Tilly's answer. The first Ask from the Ask bar reads as a results page (big pick card,
 * then rows); later turns read as a chat (prototype "Tilly chat").
 */
export function TurnView({ turn, first, chat, now, quota, latest, h }: { turn: Turn; first: boolean; chat: boolean; now: number; quota?: AskQuota; latest: boolean; h: TurnHandlers }) {
  const c = useTheme().colors;
  const [all, setAll] = useState(false);
  const a = turn.answer;
  const results = first && !chat;
  const card = (o: AskOption, i: number) => {
    const handlers: CardHandlers = { ...h, onOpen: (x) => h.onOpenIn(x, turn), saved: h.saved.has(o.refId) };
    if (results && i === 0 && o.level === 1 && a?.kind !== "no_results") return <PickCard key={o.refId} o={o} now={now} h={handlers} />;
    return <OptionRow key={o.refId} o={o} now={now} h={handlers} compact={!results} />;
  };
  const shown = results || all ? turn.options : turn.options.slice(0, 3);
  const planWith = plannable(turn.options);
  // Places to check for a food need are listed apart from what fits.
  const toCheck = new Set(a?.kind === "no_results" ? a.toCheck?.map((o) => o.refId) : []);
  const checking = shown.filter((o) => toCheck.has(o.refId));
  const fitting = shown.filter((o) => !toCheck.has(o.refId));
  const { here, further } = byArea(fitting, turn.understood);
  const indent = results ? 0 : INDENT;

  return (
    <View style={{ gap: space[3] }} testID={`turn-${turn.status}`}>
      {results ? null : <MyBubble>{turn.text || (turn.mode === "voice" ? "Voice note" : "")}</MyBubble>}

      {turn.understood.length && turn.status === "streaming" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginLeft: INDENT }} aria-label={`Looking for: ${turn.understood.join(", ")}`}>
          {turn.understood.map((u) => <Tag key={u}>{u}</Tag>)}
        </View>
      ) : null}

      {turn.status === "streaming" && !turn.searching && !turn.options.length ? <Thinking /> : null}
      {turn.searching ? <Searching step={turn.searching.step} detail={turn.searching.detail} /> : null}
      {/* Holds the place of the first card until it lands. */}
      {turn.status === "streaming" && !turn.options.length ? <View style={{ marginLeft: indent }}><OptionSkeleton big={results} /></View> : null}

      {a?.kind === "options" ? <TillyBubble showName={!results}>{a.intro}</TillyBubble> : null}
      {a && a.kind !== "options" ? (
        <View testID={`state-${a.kind === "no_results" ? "nothing-found" : a.kind === "rate_limited" ? "cap-reached" : a.kind}`}>
          <TillyBubble showName={!results}>{a.kind === "clarify" ? a.question : a.message}</TillyBubble>
        </View>
      ) : null}
      {a?.kind === "no_results" && a.savedNeeds?.length ? (
        <View style={{ marginLeft: INDENT, alignItems: "flex-start" }}>
          <Button size="sm" kind="tinted" onPress={() => h.onNav(nav.settings("food"))} testID="change-food-needs">Change your food needs</Button>
        </View>
      ) : null}
      {a?.kind === "options" && a.searched ? (
        <View style={{ flexDirection: "row", gap: space[2], alignItems: "center", marginLeft: INDENT }}>
          <Icon name="magnifying-glass" size={14} color={c["text-muted"]} />
          <Text variant="footnote" color="text-muted" style={{ flex: 1 }}>{a.searched}</Text>
        </View>
      ) : null}

      {(a?.kind === "options" || a?.kind === "no_results") && a.notes.length ? a.notes.map((n) => <Notice key={n} tone="plain" icon="info">{n}</Notice>) : null}
      {a?.kind === "options" && a.followUp ? <Notice tone="info" icon="timer">{a.followUp.notice}</Notice> : null}

      {checking.length ? <View style={{ marginLeft: indent }} testID="to-check-label"><Text variant="footnote" weight={600} color="text-muted">Places to check</Text></View> : null}
      {checking.length ? <Appear rise={0} style={{ gap: space[3], marginLeft: indent }}>{checking.map(card)}</Appear> : null}
      {a?.kind === "no_results" && fitting.length ? <View style={{ marginLeft: indent }} testID="closest-label"><Text variant="footnote" weight={600} color="text-muted">Closest we have</Text></View> : null}
      {/* The cards fade in over the skeleton; nothing moves. */}
      {here.length ? <Appear rise={0} style={{ gap: space[3], marginLeft: indent }}>{here.map(card)}</Appear> : null}
      {further.length ? <View style={{ marginLeft: indent }} testID="further-label"><Text variant="footnote" weight={600} color="text-muted" heading>A little further away</Text></View> : null}
      {further.length ? <Appear rise={0} style={{ gap: space[3], marginLeft: indent }}>{further.map((o) => card(o, 1))}</Appear> : null}
      {!results && !all && turn.options.length > 3 ? (
        <View style={{ marginLeft: INDENT }}><Link onPress={() => setAll(true)}>{`Show ${turn.options.length - 3} more`}</Link></View>
      ) : null}

      {/* Once per answer, whole, right under the list; "Show more" does not hide it. An answer without cards has it too. */}
      {turn.goodToKnow?.length && (turn.options.length || a) ? (
        <View style={{ marginLeft: indent, gap: space[1] }} testID="good-to-know">
          {turn.goodToKnow.map((l) => <Text key={l} variant="footnote" color="text-muted">{l}</Text>)}
        </View>
      ) : null}

      {turn.status === "done" && planWith.length >= 2 && (a?.kind === "options") ? (
        <View style={{ marginLeft: indent }}>
          <Button kind="tinted" icon="users-three" full={results} size={results ? "md" : "sm"} onPress={() => h.onPlanAll(planWith)} testID="plan-all">
            {`Start a plan with ${planWith.length > 3 ? "these 3" : `these ${planWith.length}`}`}
          </Button>
        </View>
      ) : null}

      {a && (a.kind === "options" || a.kind === "no_results") ? (
        <View style={{ alignItems: "center", gap: space[1] }}>
          {a.kind === "options" && a.leftOut ? <Text variant="footnote" color="text-muted" style={{ textAlign: "center" }}>{a.leftOut}</Text> : null}
          {turn.runId ? <Link onPress={() => h.onFeedback(turn)} testID="wrong-or-missing">{a.feedback}</Link> : null}
        </View>
      ) : null}

      {a?.kind === "clarify" ? (
        <View style={{ marginLeft: INDENT }}>
          <ChipRow label="Answers">{a.buttons.map((b) => <Chip key={b} onPress={() => h.onFollowUp(b, { clarify: true })}>{b}</Chip>)}</ChipRow>
        </View>
      ) : null}
      {/* Under a number to call stands nothing else. */}
      {a && ((a.kind === "off_topic" && !CALLS_HELP.test(a.message)) || a.kind === "refused") && latest ? (
        <View style={{ marginLeft: INDENT }}>
          <ChipRow label="Try">{EXAMPLES.slice(0, 3).map((b) => <Chip key={b} tilly onPress={() => h.onFollowUp(b)}>{b}</Chip>)}</ChipRow>
        </View>
      ) : null}
      {a?.kind === "rate_limited" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginLeft: INDENT }}>
          <Button size="sm" kind="tinted" onPress={() => h.onNav("/tonight")}>Browse tonight</Button>
          <Button size="sm" kind="tinted" onPress={() => h.onNav("/explore")}>Explore</Button>
        </View>
      ) : null}

      {turn.status === "stopped" ? <Text variant="footnote" color="text-muted" style={{ marginLeft: INDENT }}>{latest ? "Stopped." : "Stopped. Tilly is on your newer question."}</Text> : null}

      {turn.status === "failed" ? (
        <View style={{ gap: space[3] }} testID={`state-${turn.failure === "offline" ? "offline" : turn.failure === "slow" || turn.failure === "cut" ? "slow" : "error"}`}>
          <Notice tone="warning" icon={turn.failure === "offline" ? "wifi-slash" : "warning-circle"}>{turn.error ?? "That didn't work on our side. Try again in a moment."}</Notice>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            <Button kind="tinted" size="sm" icon="arrow-clockwise" onPress={() => h.onRetry(turn)}>Try again</Button>
            <Button kind="tinted" size="sm" icon="magnifying-glass" onPress={() => h.onNav("/explore")} testID="search-instead">Search instead</Button>
          </View>
        </View>
      ) : null}

      {latest && turn.status === "done" && turn.usedWeb && quota ? <QuotaLine q={quota} /> : null}
    </View>
  );
}

export { QuotaLine };
