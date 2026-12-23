"use client";
/**
 * pb2b (plan 19 row B2): free and paid limits on the web, the same screens, states and words as the
 * phone app (apps/mobile/src/features/plus) in the web layout.
 *
 *   /plus           plus-compare    "Plansy plans", the table from the settings file
 *   /plus/upgrade   plus-upgrade    "Plansy Plus", monthly or yearly
 *   /plus/not-open  plus-not-open   "Payment is not open yet": the one end of every upgrade tap
 *   /me/plan        me-plus         "Plansy plan": today's asks, live from the server
 *
 * Every price and limit comes from packages/contracts tiers.ts and carries an "Example" tag until
 * `decided` is true. No screen asks for a phone number or takes money; there is no payment call.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FAIR_RANKING_LINE, TIERS, compareRows, formatKes, yearlySaving, type MyPlan, type TierSettings,
} from "@tonightly/contracts";
import { Badge, Button, Notice, Text } from "@tonightly/ui-web";
import { errorText, useSession } from "../session/SessionProvider";
import "../me/press.css";

export const plusHref = { compare: "/plus", upgrade: "/plus/upgrade", notOpen: "/plus/not-open", plan: "/me/plan" };

const LINK = { minHeight: 44, display: "inline-flex", alignItems: "center" } as const;

export function ExampleTag({ t = TIERS }: { t?: TierSettings }) {
  if (t.decided) return null;
  return <Badge tone="warning">Example</Badge>;
}

/* ---------------- plus-compare ---------------- */

export function PlusCompareView({ t = TIERS }: { t?: TierSettings }) {
  const rows = compareRows(t);
  const cols: Array<{ key: "free" | "plus" | "group"; label: string }> = [
    { key: "free", label: "Free" },
    { key: "plus", label: "Plus" },
    ...(t.group.shown ? [{ key: "group" as const, label: "Group" }] : []),
  ];
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }} data-testid="plus-compare">
      <Text variant="title-1" as="h1">Plansy plans</Text>
      <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
        <ExampleTag t={t} />
        {!t.decided ? <Text variant="caption" color="muted" as="p">Prices and limits are examples, not decided yet</Text> : null}
      </div>
      <table className="c-panel-flat" style={{ width: "100%", borderCollapse: "collapse" }} data-testid="compare-table">
        <thead>
          <tr>
            <th scope="col"><span className="tn-sr">What you get</span></th>
            {cols.map((c) => <th key={c.key} scope="col" className="tn-t-label" style={{ textAlign: "center", padding: "0.5rem" }}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-testid={`compare-row-${r.id}`}>
              <th scope="row" className="tn-t-body" style={{ textAlign: "left", fontWeight: 400, padding: "0.5rem" }}>{r.label}</th>
              {cols.map((c) => <td key={c.key} style={{ textAlign: "center", padding: "0.5rem" }}>{r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <Text variant="caption" color="muted" as="p">{FAIR_RANKING_LINE}</Text>
      <Link href={plusHref.upgrade} className="tn-btn" style={LINK} data-testid="choose-plus">Choose Plus</Link>
    </div>
  );
}

/* ---------------- plus-upgrade ---------------- */

export function PlusUpgradeView({ t = TIERS, initial = "month" }: { t?: TierSettings; initial?: "month" | "year" }) {
  const [pick, setPick] = useState<"month" | "year">(initial);
  const saving = yearlySaving(t);
  const options = [
    { id: "month" as const, label: "Monthly", detail: `${formatKes(t.plus.priceMonthKes)} a month` },
    { id: "year" as const, label: "Yearly", detail: [`${formatKes(t.plus.priceYearKes)} a year`, saving.label].filter(Boolean).join(" · ") },
  ];
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }} data-testid="plus-upgrade">
      <Text variant="title-1" as="h1">Plansy Plus</Text>
      <ExampleTag t={t} />
      <Text variant="title-3" as="p">More Tilly, bigger plans</Text>
      <fieldset className="c-stack" style={{ border: 0, padding: 0, margin: 0, gap: "0.5rem" }}>
        <legend className="tn-sr">How to pay</legend>
        {options.map((o) => (
          <label key={o.id} className="c-soft c-row-between c-press" style={{ padding: "0.75rem 1rem", minHeight: 44, cursor: "pointer" }} data-testid={`plus-${o.id}`}>
            <span>
              <Text variant="label" as="span" style={{ display: "block" }}>{o.label}</Text>
              <Text variant="caption" color="muted" as="span">{o.detail}</Text>
            </span>
            <input type="radio" name="plus-term" value={o.id} checked={pick === o.id} onChange={() => setPick(o.id)} />
          </label>
        ))}
      </fieldset>
      <ul className="c-stack" style={{ margin: 0, paddingLeft: "1.25rem", gap: "0.25rem" }}>
        <li>{`${t.plus.asksPerDay} Tilly asks a day`}</li>
        <li>{`Tilly reminds up to ${t.plus.remindPerPlan} people in a plan`}</li>
      </ul>
      <Text variant="caption" color="muted" as="p">It doesn&apos;t renew by itself. You can stay on Free and keep every plan.</Text>
      {/* Paying is row B3: until then every Continue ends at "Payment is not open yet". */}
      <Link href={plusHref.notOpen} className="tn-btn" style={LINK} data-testid="plus-continue">Continue</Link>
    </div>
  );
}

/* ---------------- plus-not-open ---------------- */

export function PlusNotOpenView() {
  const { state, api } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const signedIn = state.status === "signed-in";
  // Saves a date on the account and sends nothing; the plan page then says it is saved.
  const remember = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.call("notifyWhenPlusOpens");
      router.push(plusHref.plan);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "3rem", maxWidth: 520, textAlign: "center" }} data-testid="plus-not-open">
      <Text variant="title-1" as="h1">Payment is not open yet</Text>
      <Text variant="body" color="muted" as="p">Plus isn&apos;t on sale yet. Nothing has been charged. We can tell you in the app when it opens.</Text>
      {err ? <Notice tone="error">{err}</Notice> : null}
      {signedIn ? <Button full loading={busy} onClick={() => void remember()} data-testid="notify-when-open">Tell me when it opens</Button> : null}
      <Link href="/" className="tn-t-label" style={{ ...LINK, justifyContent: "center" }}>Back to Plansy</Link>
    </div>
  );
}

/* ---------------- me-plus ---------------- */

/** "8 of 20", or a dash when the count did not load: never a guessed number. */
export function asksToday(p: MyPlan | null): string {
  if (!p || p.asksUsedToday === null) return "–";
  return `${p.asksUsedToday} of ${p.asksPerDay}`;
}

export function MePlanView({ plan, failed, t = TIERS }: { plan: MyPlan | null; failed?: boolean; t?: TierSettings }) {
  const rows: Array<[string, string]> = [
    ["Tilly asks today", asksToday(plan)],
    ["Tilly reminds people in a plan", `Up to ${plan?.remindPerPlan ?? t.free.remindPerPlan}`],
    ["Plans, voting, Explore", "Unlimited"],
  ];
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }} data-testid="me-plus">
      <Text variant="title-1" as="h1">Plansy plan</Text>
      <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
        <Text variant="title-3" as="p">{plan?.tier === "plus" ? "Plus" : "Free"}</Text>
        <ExampleTag t={t} />
      </div>
      {plan?.notifyWhenOpenAt ? <Notice tone="success">We&apos;ll tell you in the app when Plus opens. Nothing has been charged.</Notice> : null}
      {failed ? <Notice tone="warning">Today&apos;s count didn&apos;t load. Your plans keep working.</Notice> : null}
      <section className="c-panel-flat" aria-labelledby="your-plan-h">
        <Text variant="title-3" as="h2" id="your-plan-h">Your plan</Text>
        <dl className="c-stack" style={{ margin: 0, gap: "0.25rem" }}>
          {rows.map(([k, v]) => (
            <div key={k} className="c-row-between" style={{ minHeight: 44 }}>
              <dt>{k}</dt>
              <dd style={{ margin: 0 }} data-testid={k === "Tilly asks today" ? "asks-today" : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
        <Text variant="caption" color="muted" as="p">Asks come back at midnight, Nairobi time.</Text>
      </section>
      <Link href={plusHref.compare} className="tn-t-label" style={LINK} data-testid="compare-plans">Compare plans</Link>
    </div>
  );
}

export function MePlan() {
  const { api } = useSession();
  const [plan, setPlan] = useState<MyPlan | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    api.call("getMyPlan").then((p) => !gone && setPlan(p), () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [api]);
  return <MePlanView plan={plan} failed={failed} />;
}

/** The plan row in Me. Plus is offered here, at a limit and on the comparison only. */
export function PlanRow() {
  return (
    <section className="c-panel-flat c-row-between" aria-labelledby="plan-row-h">
      <span>
        <Text variant="label" as="h2" id="plan-row-h">Plansy plan</Text>
        <Text variant="caption" color="muted" as="span">Free</Text>
      </span>
      <Link href={plusHref.plan} className="tn-t-label" style={LINK} data-testid="open-plansy-plan">See your plan</Link>
    </section>
  );
}

/**
 * tilly-limit on the web: shown when Tilly says today's asks are used. No number is shown unless the
 * caller passes the one the server keeps. Plus is offered to members only, a new account to visitors only;
 * a signed-in web guest (`guest`) has the full daily asks already, so they are offered neither.
 */
export function TillyLimitPanel({ t = TIERS, perDay, member = false, guest = false }: { t?: TierSettings; perDay?: number | null; member?: boolean; guest?: boolean }) {
  const known = typeof perDay === "number" && Number.isFinite(perDay) && perDay > 0;
  return (
    <section className="c-panel-flat c-stack" aria-labelledby="tilly-limit-h" data-testid="tilly-limit">
      <div className="c-wrap-row" style={{ gap: "0.5rem" }}>
        <Text variant="title-3" as="h2" id="tilly-limit-h">{known ? `You've used today's ${perDay} asks` : "You've used today's asks"}</Text>
        {known ? <ExampleTag t={t} /> : null}
      </div>
      <Text variant="body" as="p">Tilly answers again from midnight. Your plans keep working: voting, deciding, inviting and Book by tap don&apos;t use asks.</Text>
      <div className="c-wrap-row" style={{ gap: "1rem" }}>
        {member
          ? <Link href={plusHref.compare} className="tn-btn" style={LINK} data-testid="limit-get-plus">{`Get ${t.plus.asksPerDay} asks a day with Plus`}</Link>
          : guest ? null : <Link href="/sign-in?mode=create&next=%2Fask" className="tn-btn" style={LINK} data-testid="limit-sign-in">Create a free account for more asks</Link>}
        <Link href="/plans" className="tn-t-label" style={LINK}>Back to my plan</Link>
      </div>
    </section>
  );
}
