"use client";
// Square up (screen 34), the MVP calculator: each person's share in whole shillings. Everyone pays
// the organiser from their own M-Pesa; Tonightly never holds or moves money (plan/00, payments).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Chip, ChipRow, ErrorState, Notice, SegmentedControl, Text, TextField } from "@tonightly/ui-web";
import { money } from "../lib/format";
import { useSession } from "../session/SessionProvider";
import { Card } from "./PlanSections";
import { calculateSquareUp, type SquareUpReply } from "./squareup-action";
import { planTitle, type Plan } from "./words";

const TIPS = [0, 5, 10, 15];

export function SquareUp({ planId }: { planId: string }) {
  const { api } = useSession();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [included, setIncluded] = useState<string[]>([]);
  const [mode, setMode] = useState<"even" | "custom">("even");
  const [total, setTotal] = useState("");
  const [tip, setTip] = useState(10);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<SquareUpReply | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    api.call("getPlan", { params: { planId } }).then((r) => {
      if (gone) return;
      setPlan(r.plan);
      setIncluded(r.plan.members.filter((m) => m.joinApproved && m.state !== "out").sort((a, b) => (a.role === "organiser" ? -1 : b.role === "organiser" ? 1 : 0)).map((m) => m.userId));
    }, () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [api, planId]);

  if (failed && !plan) return <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }}><ErrorState kind="broke" onAction={() => location.reload()} /></div>;
  if (!plan) return <div className="c-wrap" style={{ paddingTop: "3rem" }}><span className="tn-spinner tn-spinner-primary" aria-label="Loading" /></div>;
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
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }}>
      <div>
        <Link href={`/plans/${plan.id}`} className="tn-t-label">← {planTitle(plan)}</Link>
        <Text variant="title-1" as="h1" style={{ marginTop: 8 }}>Square up</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Work out who owes what. Everyone pays {organiser?.firstName ?? "the organiser"} from their own M-Pesa. Tonightly never touches the money.</Text>
      </div>
      <Card id="bill" title="The bill">
        <form className="c-stack" onSubmit={(e) => { e.preventDefault(); void calc(); }}>
          <TextField label="Bill total (KSh)" inputMode="numeric" placeholder="e.g. 14,600" value={total} onChange={(e) => setTotal(e.target.value.replace(/[^0-9, ]/g, ""))} maxLength={11} />
          <fieldset className="c-fieldset">
            <legend className="c-label">Tip</legend>
            <ChipRow label="Tip">{TIPS.map((t) => <Chip key={t} size="sm" selected={tip === t} onClick={() => setTip(t)}>{t ? `${t}%` : "No tip"}</Chip>)}</ChipRow>
          </fieldset>
          <SegmentedControl label="How to split" value={mode} onChange={(v) => setMode(v as "even" | "custom")} options={[{ value: "even", label: "Split evenly" }, { value: "custom", label: "Some pay a set amount" }]} />
          <fieldset className="c-fieldset">
            <legend className="c-label">Who&apos;s paying</legend>
            <div className="c-stack" style={{ gap: "0.5rem" }}>
              {plan.members.filter((m) => m.joinApproved).map((m) => {
                const on = included.includes(m.userId);
                return (
                  <div key={m.userId} className="c-row-between c-soft" style={{ padding: "0.5rem 0.75rem" }}>
                    <Chip size="sm" selected={on} onClick={() => setIncluded((xs) => (on ? xs.filter((x) => x !== m.userId) : [...xs, m.userId]))}>{m.firstName ?? "Guest"}{m.role === "organiser" ? " (organiser)" : ""}</Chip>
                    {mode === "custom" && on ? (
                      <TextField label={`Set amount for ${m.firstName ?? "Guest"} (optional)`} hideLabel placeholder="Set amount" inputMode="numeric" value={fixed[m.userId] ?? ""} onChange={(e) => setFixed((f) => ({ ...f, [m.userId]: e.target.value.replace(/[^0-9, ]/g, "") }))} maxLength={10} style={{ width: "8rem" }} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <Button type="submit" loading={busy} disabled={!included.length || !(totalNum > 0)}>Work it out</Button>
        </form>
      </Card>
      {reply && !reply.ok ? <Notice tone="error">{reply.message}</Notice> : null}
      {reply && reply.ok ? (
        <Card id="shares" title="Each person's share" note={`Bill ${money(reply.billShillings * 100, "KES")}${reply.tipShillings ? ` + tip ${money(reply.tipShillings * 100, "KES")}` : ""} = ${money(reply.totalShillings * 100, "KES")}`}>
          <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: "0.5rem" }}>
            {reply.lines.map((l) => (
              <li key={l.memberId} className="c-row-between">
                <Text variant="label" as="span">{name(l.memberId)}</Text>
                <Text variant="title-3" as="span">{money(l.share * 100, "KES")}</Text>
              </li>
            ))}
          </ul>
          <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }}>Shares are whole shillings and add up to the total. Pay {organiser?.firstName ?? "the organiser"} from your own M-Pesa.</Text>
        </Card>
      ) : null}
    </div>
  );
}
