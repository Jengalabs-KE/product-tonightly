"use client";
// Square up (screen 34), the MVP calculator: each person's share in whole shillings. Everyone pays
// the organiser from their own M-Pesa; Tonightly never holds or moves money (plan/00, payments).
import { useEffect, useState } from "react";
import Link from "next/link";
import { LoadingState, Text } from "@tonightly/ui-web/v2";
import { money } from "../lib/format";
import { useSession } from "../session/SessionProvider";
import { ActionButton, Chip, ChipRow, ErrorState, Heading, Notice, SegmentedControl, TextField } from "./kit";
import { Card } from "./PlanSections";
import { calculateSquareUp, type SquareUpReply } from "./squareup-action";
import { planTitle, type Plan } from "./words";

const TIPS = [0, 5, 10, 15];

const payers = (plan: Plan) => plan.members.filter((m) => m.joinApproved && m.state !== "out").sort((a, b) => (a.role === "organiser" ? -1 : b.role === "organiser" ? 1 : 0)).map((m) => m.userId);

/** `initial` starts the page without the API (tests and the screenshot script); pages never pass it. */
export function SquareUp({ planId, initial }: { planId: string; initial?: { plan?: Plan; total?: string; mode?: "even" | "custom"; reply?: SquareUpReply; failed?: boolean } }) {
  const { api } = useSession();
  const [plan, setPlan] = useState<Plan | null>(initial?.plan ?? null);
  const [included, setIncluded] = useState<string[]>(() => (initial?.plan ? payers(initial.plan) : []));
  const [mode, setMode] = useState<"even" | "custom">(initial?.mode ?? "even");
  const [total, setTotal] = useState(initial?.total ?? "");
  const [tip, setTip] = useState(10);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<SquareUpReply | null>(initial?.reply ?? null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(initial?.failed ?? false);

  useEffect(() => {
    let gone = false;
    api.call("getPlan", { params: { planId } }).then((r) => {
      if (gone) return;
      setPlan(r.plan);
      setIncluded(payers(r.plan));
    }, () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [api, planId]);

  if (failed && !plan) return <div className="plw-page plw-narrow"><ErrorState kind="broke" onAction={() => location.reload()} /></div>;
  if (!plan) return <div className="plw-page"><LoadingState label="Loading" /></div>;
  const name = (id: string) => plan.members.find((m) => m.userId === id)?.firstName ?? "Guest";
  const organiser = plan.members.find((m) => m.role === "organiser");
  const totalNum = Math.round(Number(total.replace(/[, ]/g, "")));

  const calc = async () => {
    setBusy(true);
    const r = await calculateSquareUp({
      mode,
      members: included,
      totalShillings: totalNum,
      tipPercent: tip,
      fixed: Object.entries(fixed).filter(([id, v]) => included.includes(id) && v.trim()).map(([memberId, v]) => ({ memberId, shillings: Math.round(Number(v.replace(/[, ]/g, ""))) })),
    }).catch((): SquareUpReply => ({ ok: false, message: "We can't reach Tonightly right now. Try again in a moment." }));
    setReply(r);
    setBusy(false);
  };

  return (
    <div className="plw-page plw-narrow">
      <div className="plw-pad">
        <Link href={`/plans/${plan.id}`} className="plw-back t-label">← {planTitle(plan)}</Link>
        <Heading level={1} variant="large-title">Square up</Heading>
        <Text variant="body" color="2" as="p" className="plw-intro">Work out who owes what. Everyone pays {organiser?.firstName ?? "the organiser"} from their own M-Pesa. Tonightly never touches the money.</Text>
      </div>
      <Card id="bill" title="The bill">
        <form className="plw-stack" onSubmit={(e) => { e.preventDefault(); void calc(); }}>
          <TextField label="Bill total (KSh)" inputMode="numeric" placeholder="e.g. 14,600" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^0-9, ]/g, ""))} maxLength={11} />
          <fieldset className="plw-fieldset">
            <legend className="plw-label t-overline">Tip</legend>
            <ChipRow label="Tip">{TIPS.map((t) => <Chip key={t} selected={tip === t} onClick={() => setTip(t)}>{t ? `${t}%` : "No tip"}</Chip>)}</ChipRow>
          </fieldset>
          <SegmentedControl label="How to split" value={mode} onChange={(v) => setMode(v as "even" | "custom")} options={[{ value: "even", label: "Split evenly" }, { value: "custom", label: "Some pay a set amount" }]} />
          <fieldset className="plw-fieldset">
            <legend className="plw-label t-overline">Who&apos;s paying</legend>
            <div className="plw-stack">
              {plan.members.filter((m) => m.joinApproved).map((m) => {
                const on = included.includes(m.userId);
                return (
                  <div key={m.userId} className="plw-payer">
                    <Chip selected={on} onClick={() => setIncluded((xs) => (on ? xs.filter((x) => x !== m.userId) : [...xs, m.userId]))}>{m.firstName ?? "Guest"}{m.role === "organiser" ? " (organiser)" : ""}</Chip>
                    {mode === "custom" && on ? (
                      <TextField className="plw-amount" label={`Set amount for ${m.firstName ?? "Guest"} (optional)`} hideLabel placeholder="Set amount" inputMode="numeric" value={fixed[m.userId] ?? ""} onChange={(e) => setFixed((f) => ({ ...f, [m.userId]: e.target.value.replace(/[^0-9, ]/g, "") }))} maxLength={10} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <ActionButton type="submit" full loading={busy} disabled={!included.length || !(totalNum > 0)}>Work it out</ActionButton>
        </form>
      </Card>
      {reply && !reply.ok ? <Notice tone="error">{reply.message}</Notice> : null}
      {reply && reply.ok ? (
        <Card id="shares" title="Each person's share" note={`Bill ${money(reply.billShillings * 100, "KES")}${reply.tipShillings ? ` + tip ${money(reply.tipShillings * 100, "KES")}` : ""} = ${money(reply.totalShillings * 100, "KES")}`}>
          <ul className="plw-plain-list">
            {reply.lines.map((l) => (
              <li key={l.memberId} className="plw-share-line">
                <span className="t-label">{name(l.memberId)}</span>
                <span className="t-headline plw-tnum">{money(l.share * 100, "KES")}</span>
              </li>
            ))}
          </ul>
          <Text variant="footnote" color="muted" as="p" className="plw-gap-top">Shares are whole shillings and add up to the total. Pay {organiser?.firstName ?? "the organiser"} from your own M-Pesa.</Text>
        </Card>
      ) : null}
    </div>
  );
}
