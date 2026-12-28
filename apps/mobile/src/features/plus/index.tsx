/**
 * pb2b (plan 19 row B2): free and paid limits on the phone.
 *
 *   /plus?view=compare     plus-compare   "Plansy plans", the table from the settings file
 *   /plus?view=upgrade     plus-upgrade   "Plansy Plus", monthly or yearly
 *   /plus?view=not-open    plus-not-open  "Payment is not open yet": the one end of every upgrade tap
 *   /plus?view=plan        me-plus        "Plansy plan": today's asks, live from the server
 *
 * Every price and limit comes from packages/contracts tiers.ts and carries an "Example" tag until
 * `decided` is true. Nothing here asks for a phone number or takes money: there is no payment call.
 * Plus is offered only at a limit, on the comparison and in Me; never when the app opens.
 */
import {
  FAIR_RANKING_LINE, TIERS, compareRows, formatKes, yearlySaving, type MyPlan, type TierSettings,
} from "@tonightly/contracts";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Pressable } from "@/src/ui";
import { Screen } from "@/src/shell/Screen";
import { useApi } from "@/src/shell/Shell";
import { useLoad } from "../me/data/load";
import { sayError } from "../me/data/say";
import { Badge, Button, Card, Icon, Notice, Sheet, Text, space, useTheme, TAP } from "../me/kit";
import { param } from "../me/nav";
import { LoadError, Loading, PageHeader, Row, Section, STALE } from "../me/ui";
import { useBookingWords } from "../plan/booking/words";

export type PlusView = "compare" | "upgrade" | "not-open" | "plan";

export const plusNav = {
  compare: () => "/plus?view=compare",
  upgrade: () => "/plus?view=upgrade",
  notOpen: () => "/plus?view=not-open",
  plan: () => "/plus?view=plan",
};

/** The small "Example" label beside a price or limit. Gone once Nilay decides the B2 row. */
export function ExampleTag({ t = TIERS }: { t?: TierSettings }) {
  if (t.decided) return null;
  return <Badge tone="warning">Example</Badge>;
}

/* ---------------- plus-compare ---------------- */

export function PlusCompare({ t = TIERS }: { t?: TierSettings }) {
  const router = useRouter();
  const c = useTheme().colors;
  const rows = compareRows(t);
  const cols: Array<{ key: "free" | "plus" | "group"; label: string }> = [
    { key: "free", label: "Free" },
    { key: "plus", label: "Plus" },
    ...(t.group.shown ? [{ key: "group" as const, label: "Group" }] : []),
  ];
  return (
    <Screen testID="plus-compare">
      <PageHeader title="Plansy plans" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
        <ExampleTag t={t} />
        {!t.decided ? <Text variant="footnote" color="muted">Prices and limits are examples, not decided yet</Text> : null}
      </View>
      <Card flat style={{ marginTop: space[4], paddingHorizontal: space[3], paddingVertical: space[2] }} testID="compare-table">
        <View role="row" style={{ flexDirection: "row", paddingVertical: space[2], borderBottomWidth: 0.5, borderBottomColor: c.hair }}>
          <View style={{ flex: 2 }} />
          {cols.map((col) => (
            <Text key={col.key} variant="footnote" weight={600} heading style={{ flex: 1, textAlign: "center" }}>{col.label}</Text>
          ))}
        </View>
        {rows.map((r, i) => (
          <View key={r.id} role="row" testID={`compare-row-${r.id}`}
            style={{ flexDirection: "row", alignItems: "center", minHeight: TAP, borderBottomWidth: i === rows.length - 1 ? 0 : 0.5, borderBottomColor: c.hair }}>
            <Text variant="footnote" style={{ flex: 2 }}>{r.label}</Text>
            {cols.map((col) => (
              <Text key={col.key} variant="footnote" color={col.key === "free" ? "text" : "primary"} style={{ flex: 1, textAlign: "center" }}>{r[col.key]}</Text>
            ))}
          </View>
        ))}
      </Card>
      <Text variant="footnote" color="muted" style={{ marginTop: space[3] }}>{FAIR_RANKING_LINE}</Text>
      <View style={{ marginTop: space[5] }}>
        <Button full onPress={() => router.push(plusNav.upgrade())} testID="choose-plus">Choose Plus</Button>
      </View>
    </Screen>
  );
}

/* ---------------- plus-upgrade ---------------- */

export function PlusUpgrade({ t = TIERS, initial = "month" }: { t?: TierSettings; initial?: "month" | "year" }) {
  const router = useRouter();
  const [pick, setPick] = useState<"month" | "year">(initial);
  const saving = yearlySaving(t);
  const options: Array<{ id: "month" | "year"; label: string; detail: string | null }> = [
    { id: "month", label: "Monthly", detail: `${formatKes(t.plus.priceMonthKes)} a month` },
    { id: "year", label: "Yearly", detail: [`${formatKes(t.plus.priceYearKes)} a year`, saving.label].filter(Boolean).join(" · ") },
  ];
  return (
    <Screen testID="plus-upgrade">
      <PageHeader title="Plansy Plus" />
      <ExampleTag t={t} />
      <Text variant="title-3" heading style={{ marginTop: space[2] }}>More Tilly, bigger plans</Text>
      <View role="radiogroup" aria-label="How to pay" style={{ marginTop: space[4], gap: space[2] }}>
        {options.map((o) => <Choice key={o.id} label={o.label} detail={o.detail} selected={pick === o.id} onPress={() => setPick(o.id)} testID={`plus-${o.id}`} />)}
      </View>
      <Section title="With Plus">
        <Row icon="sparkle" label={`${t.plus.asksPerDay} Tilly asks a day`} />
        <Row icon="users-three" label={`Tilly reminds up to ${t.plus.remindPerPlan} people in a plan`} last />
      </Section>
      <Text variant="footnote" color="muted" style={{ marginTop: space[3] }}>You can stay on Free and keep every plan.</Text>
      <View style={{ marginTop: space[5] }}>
        {/* Paying is row B3: until then every Continue ends at "Payment is not open yet", on sale or not. */}
        <Button full onPress={() => router.push(plusNav.notOpen())} testID="plus-continue">Continue</Button>
      </View>
    </Screen>
  );
}

function Choice({ label, detail, selected, onPress, testID }: { label: string; detail: string | null; selected: boolean; onPress: () => void; testID?: string }) {
  const c = useTheme().colors;
  return (
    <Pressable role="radio" aria-checked={selected} aria-label={detail ? `${label}, ${detail}` : label} onPress={onPress} testID={testID} feedback="dim" haptic="selection"
      style={{ minHeight: TAP + space[2], flexDirection: "row", alignItems: "center", gap: space[3], paddingHorizontal: space[4], borderRadius: space[3], borderWidth: selected ? 2 : 1, borderColor: selected ? c["primary-text"] : c.hair, backgroundColor: c.fill }}>
      <View style={{ flex: 1 }}>
        <Text variant="body-lg" weight={600}>{label}</Text>
        {detail ? <Text variant="footnote" color="muted">{detail}</Text> : null}
      </View>
      {selected ? <Icon name="check-circle" size={22} weight="fill" color={c["primary-text"]} /> : null}
    </Pressable>
  );
}

/* ---------------- plus-not-open ---------------- */

export function PlusNotOpen() {
  const router = useRouter();
  const api = useApi();
  const [state, setState] = useState<"idle" | "saving" | { error: string }>("idle");
  // Saves a date on the account and sends nothing; no message is promised, the plan page says it is noted.
  async function remember() {
    setState("saving");
    try {
      await api.call("notifyWhenPlusOpens");
      setState("idle");
      router.replace(plusNav.plan());
    } catch (e) {
      setState({ error: sayError(e) });
    }
  }
  return (
    <Screen testID="plus-not-open">
      <PageHeader title="" />
      <View style={{ alignItems: "center", gap: space[3], marginTop: space[8] }}>
        <Icon name="clock" size={40} />
        <Text variant="title-2" heading style={{ textAlign: "center" }}>Payment is not open yet</Text>
        <Text variant="body" color="muted" style={{ textAlign: "center" }}>Plus isn't on sale yet. Nothing has been charged. You can tell us you're interested.</Text>
      </View>
      <View style={{ marginTop: space[6], gap: space[3] }}>
        {typeof state === "object" ? <Notice tone="error">{state.error}</Notice> : null}
        <Button full loading={state === "saving"} onPress={() => void remember()} testID="notify-when-open">I'm interested</Button>
        <Button full variant="ghost" onPress={() => router.replace("/tonight")} testID="back-to-plansy">Back to Plansy</Button>
      </View>
    </Screen>
  );
}

/* ---------------- me-plus ---------------- */

export function MePlus({ t = TIERS }: { t?: TierSettings }) {
  const router = useRouter();
  const api = useApi();
  const plan = useLoad<MyPlan>(() => api.call("getMyPlan"), "my-plan", true, { onFocus: true, remember: true });
  const p = plan.data;
  const tierName = p?.tier === "plus" ? "Plus" : "Free";
  return (
    <Screen testID="me-plus">
      <PageHeader title="Plansy plan" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}>
        <Text variant="title-3" heading testID="me-plus-tier">{tierName}</Text>
        <ExampleTag t={t} />
      </View>
      {p?.notifyWhenOpenAt ? <View style={{ marginTop: space[3] }}><Notice tone="success" icon="check-circle">We've noted your interest. Nothing has been charged.</Notice></View> : null}
      {plan.error && p ? <View style={{ marginTop: space[3] }}><Notice tone="dusk">{STALE}</Notice></View> : null}
      {plan.loading ? <Loading rows={3} lead={0} /> : plan.error && !plan.notServed && !p ? <LoadError message={plan.error} onRetry={() => void plan.reload()} /> : (
        <Section title="Your plan" footer="Asks come back at midnight, Nairobi time.">
          <Row label="Tilly asks today" right={<Text variant="body" color="muted" testID="asks-today">{asksToday(p)}</Text>} />
          <Row label="Tilly reminds people in a plan" right={<Text variant="body" color="muted">{p?.tier === "plus" ? `Up to ${p.remindPerPlan}` : `Up to ${p?.remindPerPlan ?? t.free.remindPerPlan}`}</Text>} />
          <Row label="Plans, voting, Explore" right={<Text variant="body" color="muted">Unlimited</Text>} last />
        </Section>
      )}
      <View style={{ marginTop: space[5] }}>
        <Button full variant="secondary" onPress={() => router.push(plusNav.compare())} testID="compare-plans">Compare plans</Button>
      </View>
    </Screen>
  );
}

/** "8 of 20", or a dash when the count did not load: never a guessed number. */
export function asksToday(p: MyPlan | null): string {
  if (!p || p.asksUsedToday === null) return "–";
  return `${p.asksUsedToday} of ${p.asksPerDay}`;
}

/* ---------------- tilly-limit: the sheet at the daily limit ---------------- */

/**
 * `perDay` is the number the server keeps (the quota it sent); without one, no number is shown.
 * `member`: Plus is offered to members only; someone without an account is asked to sign in instead.
 */
export function TillyLimitSheet({ open, onClose, perDay, member = true, t = TIERS }: { open: boolean; onClose: () => void; perDay?: number | null; member?: boolean; t?: TierSettings }) {
  const words = useBookingWords();
  const router = useRouter();
  const known = typeof perDay === "number" && Number.isFinite(perDay) && perDay > 0;
  return (
    <Sheet open={open} title={known ? `You've used today's ${perDay} asks` : "You've used today's asks"} onClose={onClose}>
      <View style={{ gap: space[3] }} testID="tilly-limit">
        {known ? <ExampleTag t={t} /> : null}
        <Text variant="body">{words.limitBody}</Text>
        {member
          ? t.plusOnSale ? <Button full onPress={() => { onClose(); router.push(plusNav.compare()); }} testID="limit-get-plus">{`Get ${t.plus.asksPerDay} asks a day with Plus`}</Button> : null
          : <Button full onPress={() => { onClose(); router.push("/welcome"); }} testID="limit-sign-in">Create a free account for more asks</Button>}
        <Button full variant="ghost" onPress={() => { onClose(); router.push("/plans"); }}>Back to my plan</Button>
      </View>
    </Sheet>
  );
}

/** The quiet line above Tilly's box ("2 asks left today"), with the Example tag. */
export function AsksLeftLine({ text, t = TIERS }: { text: string | null; t?: TierSettings }) {
  if (!text) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[2] }} testID="asks-left-line">
      <Text variant="footnote" color="muted">{text}</Text>
      <ExampleTag t={t} />
    </View>
  );
}

/* ---------------- plan-people-near and plan-people-limit ---------------- */

/** The quiet line on a plan's people list, with the Example tag. Nobody is ever blocked. */
export function PeopleLimitLine({ line, t = TIERS }: { line: { text: string; atLimit: boolean } | null; t?: TierSettings }) {
  if (!line) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space[2], flexWrap: "wrap" }} testID={line.atLimit ? "people-limit-line" : "people-near-line"}>
      <Text variant="footnote" color="muted">{line.text}</Text>
      <ExampleTag t={t} />
    </View>
  );
}

/** Shown once per plan, the first time the count passes the limit. "Add" always adds the person. */
export function PeopleLimitSheet({ open, name, onAdd, onClose, t = TIERS }: { open: boolean; name: string; onAdd: () => void; onClose: () => void; t?: TierSettings }) {
  const router = useRouter();
  const nth = t.free.remindPerPlan + 1;
  return (
    <Sheet open={open} title={`${name} is the ${ordinal(nth)} person`} onClose={onClose}>
      <View style={{ gap: space[3] }} testID="plan-people-limit">
        <ExampleTag t={t} />
        <Text variant="body">{`${name} joins, sees the plan and votes like everyone else. On a free plan Tilly reminds the first ${t.free.remindPerPlan}, so share the plan link with ${name} yourself.`}</Text>
        <Button full onPress={() => { onAdd(); onClose(); }} testID="people-limit-add">{`Add ${name}`}</Button>
        <Button full variant="ghost" onPress={() => { onClose(); router.push(plusNav.compare()); }}>{`Let Tilly remind up to ${t.plus.remindPerPlan} with Plus`}</Button>
      </View>
    </Sheet>
  );
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

/* ---------------- the route ---------------- */

type P = Record<string, string | string[] | undefined>;

export function PlusScreen({ params: given }: { params?: P } = {}) {
  const local = useLocalSearchParams<P>();
  const view = param((given ?? local).view) as PlusView | undefined;
  if (view === "upgrade") return <PlusUpgrade />;
  if (view === "not-open") return <PlusNotOpen />;
  if (view === "plan") return <MePlus />;
  return <PlusCompare />;
}
