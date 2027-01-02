import { Avatar, EMPTY_COPY, ErrorState, Icon, IconButton, Notice, Sheet, Text, useTheme, type IconName } from "@tonightly/ui-native";
import { Button } from "./Button";
import { VOTE_TOTALS_NOTE, voteTotalsVisible } from "@tonightly/contracts";
import { EmptyState as KitEmpty, Pressable } from "@tonightly/ui-native/v2";
import { usePathname, useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { keepReturn } from "@/src/shell/arrival";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSafeLine, useSession, useShell } from "@/src/shell/Shell";
import { isDecided, memberLine, tallyText, type Step } from "../logic/rules";
import type { Availability, PitchTotals, Plan, PlanMember, PlanStatus } from "../logic/types";
import type { UsePlan, PlanBundle } from "../data/usePlan";
import { Settle } from "@/src/ui";
import { SharedTitle } from "./sharedTitle";
import { PlanSkeleton } from "./skeletons";

export function useBack(fallback: string) {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace(fallback as never));
}

/** A page that did not load, with what is safe for this person (F19). Offline it says only that. `title`: what did not load. */
export function PageError({ title, body, offline = false, onRetry }: { title?: string; body?: string; offline?: boolean; onRetry: () => void }) {
  const safe = useSafeLine();
  return <ErrorState kind={offline ? "network" : "broke"} title={offline ? undefined : title} body={offline ? undefined : body} safe={offline ? undefined : safe} onAction={onRetry} />;
}

/** Back, title with a small line under it, and one thing on the right (prototype `hdr`). */
export function PlanHeader({ title, sub, onBack, right, close, shared, tag }: { title: string; sub?: string | null; onBack?: () => void; right?: ReactNode; close?: boolean; /** What stands on the right is a tag: on a narrow phone, or with large letters, it goes under the name so nothing is cut. */ tag?: boolean; /** The plan's id, on the plan's own page: its title moves there from the row. */ shared?: string }) {
  const { width, fontScale } = useWindowDimensions();
  const under = !!tag && !!right && (width < 360 || fontScale > 1.3);
  // The plan's own page gives its name two lines; elsewhere the name is only a sign of where you are.
  const words = <Text variant="title-3" heading {...(shared ? { lines: 2 } : { truncate: true })}>{title}</Text>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, minHeight: 48, marginBottom: 8 }}>
      {onBack ? <IconButton icon={close ? "x" : "caret-left"} label={close ? "Close" : "Back"} onPress={onBack} size={44} /> : null}
      {/* The name keeps room for its words: with large letters what stands on the right goes under it. */}
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110 }}>
        {shared ? <SharedTitle planId={shared}>{words}</SharedTitle> : words}
        {sub ? <Text variant="caption" color="muted" {...(tag ? { lines: 2 } : { truncate: true })}>{sub}</Text> : null}
        {under ? <View style={{ alignItems: "flex-start", marginTop: 4 }} testID="tag-under">{right}</View> : null}
      </View>
      {under ? null : right}
    </View>
  );
}

/** The name of a section: sentence case, 13, half bold, grey (F21). */
export const SECTION = { fontSize: 13, lineHeight: 18, letterSpacing: 0 } as const;
export function SectionLabel({ children, first }: { children: string; first?: boolean }) {
  return <Text variant="caption" weight={600} heading color="muted" style={{ ...SECTION, marginTop: first ? 4 : 22, marginBottom: 10 }}>{children}</Text>;
}

/** A plain row: icon or avatar on the left, words, something on the right. 44px or taller. */
export function Row({ left, title, detail, detailTone, right, onPress, testID, label }: {
  left?: ReactNode;
  title: string;
  detail?: string | null;
  detailTone?: "success" | "warning" | "muted";
  right?: ReactNode;
  onPress?: () => void;
  testID?: string;
  label?: string;
}) {
  const c = useTheme().colors;
  const body = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.line }}>
      {left}
      <View style={{ flex: 1 }}>
        <Text variant="label">{title}</Text>
        {detail ? <Text variant="caption" color={detailTone === "success" ? "success" : detailTone === "warning" ? "warning" : "muted"}>{detail}</Text> : null}
      </View>
      {right}
    </View>
  );
  if (!onPress) return <View testID={testID}>{body}</View>;
  return (
    <Pressable role="button" aria-label={label ?? title} onPress={onPress} testID={testID} feedback="row">
      {body}
    </Pressable>
  );
}

export function IconTile({ icon, tone = "primary" }: { icon: IconName; tone?: "primary" | "accent" | "plain" }) {
  const c = useTheme().colors;
  const bg = tone === "primary" ? c["primary-soft"] : tone === "accent" ? c["flare-soft"] : c["surface-2"];
  const fg = tone === "primary" ? c["primary-text"] : tone === "accent" ? c["accent-text"] : c["text-2"];
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={20} color={fg} />
    </View>
  );
}

export function nameOf(m: Pick<PlanMember, "firstName" | "kind">): string {
  return m.firstName?.trim() || (m.kind === "guest" ? "Guest" : "Friend");
}

/** One member on a shared screen: name and in, maybe, out or their time answer. Never a private answer. */
export function MemberRow({ m, me, availability, right }: { m: PlanMember; me: boolean; availability?: Availability; right?: ReactNode }) {
  const line = memberLine(m, availability?.answer);
  const role = m.role === "organiser" ? " · organiser" : "";
  return (
    <Row
      left={<Avatar name={nameOf(m)} size={38} dim={m.state === "out"} />}
      title={`${nameOf(m)}${me ? " (you)" : ""}`}
      detail={`${line.text}${role}`}
      detailTone={line.tone}
      right={right}
      testID={`member-${m.userId}`}
    />
  );
}

/** Time, Pitch, Vote, Decided, Booked (screen 23). A finished step is green with a tick, one step is now (F23). */
export function StatusSteps({ steps }: { steps: Step[] }) {
  const c = useTheme().colors;
  return (
    <View role="list" aria-label="Plan progress" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {steps.map((s) => (
        <View key={s.key} accessible role="listitem" aria-label={`${s.label}: ${s.state === "done" ? "done" : s.state === "next" ? "not yet" : s.key === "booked" ? "not yet, in progress" : "now"}`} style={{ flexGrow: 1, flexBasis: "auto", minWidth: "17%", gap: 6 }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: s.state === "done" ? c.success : s.state === "now" ? c.primary : c.line }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
            {s.state === "done" ? <Icon name="check" size={12} weight="bold" color={c.success} /> : null}
            <Text variant="caption" weight={s.state === "now" ? 700 : 500} color={s.state === "next" ? "muted" : "text"} style={{ flexShrink: 1 }}>{s.label}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

type TotalsGate = { voted: boolean; status: PlanStatus; hidden?: boolean };
const gate = ({ voted, status, hidden }: TotalsGate) => voteTotalsVisible({ voted, decided: isDecided(status), hidden: !!hidden });

/** Live totals for one place, once the one rule (voteTotalsVisible) lets this person see them. */
export function TotalsLine({ t, counts, ...g }: TotalsGate & { t: PitchTotals | undefined; counts: "here" | "loading" | "none" }) {
  if (!gate(g) || counts === "none") return null;
  // Never a row of zeros for counts that have not arrived.
  if (counts === "loading") return <Text variant="caption" color="muted" testID="tally-loading">Loading the totals…</Text>;
  const tally = t ?? { love: 0, in: 0, maybe: 0, pass: 0 };
  return <Text variant="caption" color="muted" testID="tally">{tallyText(tally)}</Text>;
}

/** When totals show, and that a small Plan is not anonymous. Hidden votes have their own notice. */
export function SmallPlanNotice({ status, hidden }: { status: PlanStatus; hidden?: boolean }) {
  if (isDecided(status) || hidden) return null;
  return (
    <View testID="small-plan-notice">
      <Notice tone="plain" icon="eyes">{VOTE_TOTALS_NOTE}</Notice>
    </View>
  );
}

/** "Can't make it" on every Plan screen (DESIGN-NOTES principle 5). Asks once, then one tap to rejoin. */
export function CantMakeIt({ plan, onChanged, light }: { plan: Pick<Plan, "id" | "myState" | "status" | "loop">; onChanged: () => void; light?: boolean }) {
  const api = useApi();
  const analytics = useAnalytics();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (plan.status === "cancelled" || plan.status === "expired" || plan.status === "happened") return null;
  const out = plan.myState === "out";
  const set = async (state: "in" | "out") => {
    setBusy(true);
    setErr(null);
    try {
      const rev = plan.loop?.iDecide?.rev;
      await api.call("setMyState", { params: { planId: plan.id }, body: { state, ...(rev === undefined ? {} : { rev }) } });
      if (state === "out") analytics.track("cant_make_it", {}, { planId: plan.id });
      setOpen(false);
      onChanged();
    } catch (e) {
      setErr(messageFor(e));
      // Changed since it was read: show it as it is now.
      if ((e as { code?: string }).code === "conflict") onChanged();
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ alignItems: "center", marginTop: 18 }}>
      <Pressable key={out ? "out" : "in"} role="button" feedback="dim" haptic={out ? "none" : "warning"} onPress={() => (out ? void set("in") : setOpen(true))} hitSlop={8} testID={out ? "rejoin" : "cant-make-it"}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
        <Icon name="calendar-x" size={18} color={light ? "#FFFFFF" : undefined} />
        <Text variant="label" color={light ? "inherit" : "muted"} style={light ? { color: "#FFFFFF" } : undefined}>
          {out ? "You're out. " : "Can't make it? "}
        </Text>
        <Text variant="label" color={light ? "inherit" : "primary"} style={light ? { color: "#FFFFFF", textDecorationLine: "underline" } : undefined}>{out ? "I can come after all" : "Let the crew know"}</Text>
      </Pressable>
      {err && !open ? <Text variant="caption" color="error">{err}</Text> : null}
      <Sheet open={open} title="Can't make it?" onClose={() => setOpen(false)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">
            Your crew sees that you're out. Your pitches and votes stop counting. You can rejoin any time while the plan is open.
          </Text>
          {err ? <Notice tone="error">{err}</Notice> : null}
          <Button variant="danger" full loading={busy} onPress={() => void set("out")} testID="cant-make-it-confirm">I can't make it</Button>
          <Button variant="ghost" full onPress={() => setOpen(false)}>Keep me in</Button>
        </View>
      </Sheet>
    </View>
  );
}

/** How much lower a page starts with the Tilly row of `Screen`: 6 + the button 44 + 6, less the 8 it has without. */
const TILLY_ROW = 48;

/**
 * Loading, sign-in, not found and error states around a Plan screen. While it loads: the header where it will
 * be (with what the tapped row already knew) and the page's shape. `tillyRow` keeps the room of the page's Tilly
 * button, so nothing drops. The button itself comes with the plan: a sheet opened here would vanish as the plan lands.
 */
export function PlanFrame({ q, back, children, title, testID, skeleton, page, bottom, known, shared, tillyRow }: {
  q: UsePlan; back: string; title: string; children: (d: PlanBundle) => ReactNode; testID?: string;
  skeleton?: ReactNode; /** The whole page while it loads, for one that is not drawn on the light page. */ page?: (back: () => void) => ReactNode; /** The bar at the bottom while there is no answer. */ bottom?: ReactNode; known?: { title: string; sub: string | null } | null; shared?: string; tillyRow?: boolean;
}) {
  const router = useRouter();
  const s = useSession();
  const { kv } = useShell();
  const path = usePathname();
  const goBack = useBack(back);
  const [hadBar, setHadBar] = useState(false);
  if (bottom && !hadBar) setHadBar(true);
  if (s.status === "signedOut") {
    return (
      <Screen testID={testID}>
        <PlanHeader title={title} onBack={goBack} />
        <PlanEmpty title="Sign in to see this plan" body="Plans are for the people in them. Sign in with your phone number to join." action="Sign in" onAction={() => {
          // Signing in comes back here.
          void keepReturn(kv, path);
          router.push("/welcome");
        }} />
      </Screen>
    );
  }
  // The bar at the bottom went when the plan came: a tap on its way to it falls on nothing else.
  if (q.data) return hadBar ? <Settle what="plan" style={{ flex: 1 }} testID="plan-settle">{children(q.data)}</Settle> : <>{children(q.data)}</>;
  if (q.notFound) {
    return (
      <Screen testID={testID}>
        <PlanHeader title={title} onBack={goBack} />
        <PlanEmpty title="This plan isn't open to you" body="It may have ended, or you're not in it. Ask the organiser for the link." action="Your plans" onAction={() => router.replace("/plans")} />
      </Screen>
    );
  }
  if (q.error) {
    return (
      <Screen testID={testID} bottom={bottom}>
        <PlanHeader title={title} onBack={goBack} />
        <View testID="load-failed"><PageError title="We couldn't load this plan" offline={q.offline} onRetry={() => void q.refresh()} /></View>
      </Screen>
    );
  }
  if (page) return <>{page(goBack)}</>;
  return (
    <Screen testID={testID} bottom={bottom}>
      {tillyRow ? <View style={{ height: TILLY_ROW }} testID="tilly-room" /> : null}
      <PlanHeader title={known?.title ?? title} sub={known?.sub} shared={known ? shared : undefined} onBack={goBack} />
      {skeleton ?? <PlanSkeleton />}
    </Screen>
  );
}

/** "Your vote is saved and will send when you're back online." Beside the buttons; a refusal stands in the page (`NoteLine`). */
export function QueueNotice({ q }: { q: UsePlan }) {
  if (q.queued <= 0) return null;
  return (
    <View testID="queued-notice">
      <Notice tone="warning" icon={q.offline ? "wifi-slash" : "clock"}>
        {q.offline
          ? q.queued === 1 ? "Your vote is saved and will send when you're back online." : `Your ${q.queued} votes are saved and will send when you're back online.`
          : q.queued === 1 ? "Your vote is saved and will send in a moment." : `Your ${q.queued} votes are saved and will send in a moment.`}
      </Notice>
    </View>
  );
}

/**
 * What was refused after its page was left, or a late vote that was. It stays until it is tapped away: the x shows
 * that, and the whole line takes the tap. In the part of the page that scrolls, so long words with large text never
 * cover the page or its buttons.
 */
export function NoteLine({ q }: { q: UsePlan }) {
  const c = useTheme().colors;
  if (!q.note) return null;
  return (
    <Pressable feedback="dim" onPress={q.clearNote} role="button" aria-label={`${q.note} Tap to dismiss.`} testID="plan-note" style={{ marginBottom: 12 }}>
      <Notice tone="error">
        <View style={{ flexDirection: "row", alignItems: "center", marginVertical: -12, marginRight: -14 }}>
          <Text variant="caption" color="inherit" weight={500} style={{ flex: 1, color: c.text, fontSize: 13, lineHeight: 18, paddingVertical: 12 }}>{q.note}</Text>
          <View aria-hidden style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", alignSelf: "flex-start" }} testID="plan-note-x"><Icon name="x" size={16} color={c.text} /></View>
        </View>
      </Notice>
    </Pressable>
  );
}

/** A number with − and + (pitches each, party size). */
export function Stepper({ value, min, max, onChange, noun, testID }: { value: number; min: number; max: number; onChange: (n: number) => void; noun: string; testID?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Button variant="secondary" size="sm" disabled={value <= min} label={`One fewer ${noun}`} onPress={() => onChange(Math.max(min, value - 1))}>−</Button>
      <Text variant="title-3" testID={testID} style={{ minWidth: 22, textAlign: "center" }}>{String(value)}</Text>
      <Button variant="secondary" size="sm" disabled={value >= max} label={`One more ${noun}`} onPress={() => onChange(Math.min(max, value + 1))}>+</Button>
    </View>
  );
}

export type TagTone = "done" | "good" | "now";
/** The one tag of a plan (F14): green when it is on or booked, grey when it is over, blue while it needs you. 12, sentence case. */
export function PlanTag({ text, tone }: { text: string; tone: TagTone }) {
  const c = useTheme().colors;
  const [bg, fg] = tone === "good" ? [c["success-soft"], c["success-text"]] : tone === "done" ? [c["surface-2"], c["text-2"]] : [c["primary-soft"], c["primary-text"]];
  return (
    <View style={{ minHeight: 22, paddingHorizontal: 8, borderRadius: 999, backgroundColor: bg, justifyContent: "center" }} testID="plan-tag">
      <Text variant="caption" color="inherit" weight={600} style={{ color: fg, fontSize: 12, lineHeight: 16, letterSpacing: 0 }}>{text}</Text>
    </View>
  );
}

/** Nothing here, with a calendar for a sign and one button (F24). */
export function PlanEmpty({ title = EMPTY_COPY["no-plans"].title, body = EMPTY_COPY["no-plans"].body, action = EMPTY_COPY["no-plans"].action, onAction }: { title?: string; body?: string; action?: string; onAction: () => void }) {
  return <KitEmpty icon="calendar-check" title={title} body={body} action={action} onAction={onAction} />;
}
