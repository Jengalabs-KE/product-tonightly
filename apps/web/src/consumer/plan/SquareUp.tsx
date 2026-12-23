"use client";
// Square up (screen 34), the MVP calculator: each person's share in whole shillings. Everyone pays
// the organiser from their own M-Pesa; Plansy never holds or moves money (plan/00, payments).
import { useEffect, useState } from "react";
import Link from "next/link";
import { comingOf, handCountLeftOut, NO_ORGANISER } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web/v2";
import { money } from "../lib/format";
import { useSession } from "../session/SessionProvider";
import { ActionButton, Card, Chip, ChipRow, ErrorState, Heading, Notice, SegmentedControl, TextField } from "./kit";
import { PageShape } from "./PageShape";
import { calculateSquareUp, type SquareUpReply } from "./squareup-action";
import { loadGuests, memberPayers, type GuestsLoad, type Payer } from "./squareup-people";
import { planTitle, type Plan } from "./words";

const TIPS = [0, 5, 10, 15];

/** Who starts in the split, the organiser first: rounding ties go to the earliest person. */
const starters = (people: Payer[]) => people.filter((p) => p.paying).sort((a, b) => Number(b.organiser) - Number(a.organiser)).map((p) => p.id);

/** `initial` starts the page without the API (tests and the screenshot script); pages never pass it. */
export function SquareUp({ planId, initial }: { planId: string; initial?: { plan?: Plan; total?: string; mode?: "even" | "custom"; reply?: SquareUpReply; failed?: boolean } }) {
  const { api } = useSession();
  const [plan, setPlan] = useState<Plan | null>(initial?.plan ?? null);
  const [included, setIncluded] = useState<string[]>(() => (initial?.plan ? starters(memberPayers(initial.plan)) : []));
  const [guests, setGuests] = useState<GuestsLoad>({ guests: [], failed: false });
  const [reloading, setReloading] = useState(false);
  const [mode, setMode] = useState<"even" | "custom">(initial?.mode ?? "even");
  const [total, setTotal] = useState(initial?.total ?? "");
  const [tip, setTip] = useState(10);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [reply, setReply] = useState<SquareUpReply | null>(initial?.reply ?? null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(initial?.failed ?? false);

  useEffect(() => {
    let gone = false;
    const load = async () => {
      const { plan: p } = await api.call("getPlan", { params: { planId } });
      // The guests come before the page opens, so nobody works out a split without them.
      const g = await loadGuests(api, p);
      if (gone) return;
      setGuests(g);
      setIncluded(starters([...memberPayers(p), ...g.guests]));
      setPlan(p);
    };
    load().catch(() => !gone && setFailed(true));
    return () => { gone = true; };
  }, [api, planId]);

  if (failed && !plan) return <div className="plw-page plw-narrow"><ErrorState kind="broke" onAction={() => location.reload()} /></div>;
  if (!plan) return <PageShape label="Loading" blocks={[140, 460]} className="plw-page plw-narrow" />;
  const people = [...memberPayers(plan), ...guests.guests];
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "Guest";
  const organiser = plan.members.find((m) => m.role === "organiser");
  const coming = comingOf(plan);
  // The organiser set that count and has the whole guest list; a member sees only the guests named to them.
  const leftOut = coming.setByHand && plan.myRole !== "organiser" ? handCountLeftOut(coming.count, starters(people).length) : null;
  const totalNum = Math.round(Number(total.replace(/[, ]/g, "")));

  const reloadGuests = async () => {
    setReloading(true);
    const g = await loadGuests(api, plan);
    setReloading(false);
    if (g.failed) return;
    setGuests(g);
    setIncluded((xs) => [...xs, ...starters(g.guests).filter((id) => !xs.includes(id))]);
    // Shares worked out without them are wrong now.
    setReply(null);
  };

  const calc = async () => {
    setBusy(true);
    const r = await calculateSquareUp({
      mode,
      members: included,
      totalShillings: totalNum,
      tipPercent: tip,
      fixed: Object.entries(fixed).filter(([id, v]) => included.includes(id) && v.trim()).map(([memberId, v]) => ({ memberId, shillings: Math.round(Number(v.replace(/[, ]/g, ""))) })),
    }).catch((): SquareUpReply => ({ ok: false, message: "We can't reach Plansy right now. Try again in a moment." }));
    setReply(r);
    setBusy(false);
  };

  return (
    <div className="plw-page plw-narrow">
      <div className="plw-pad">
        <Link href={`/plans/${plan.id}`} className="plw-back t-label">← {planTitle(plan)}</Link>
        <Heading level={1} variant="large-title">Square up</Heading>
        <Text variant="body" color="2" as="p" className="plw-intro">Work out who owes what. {organiser ? `Everyone pays ${organiser.firstName ?? "the organiser"} from their own M-Pesa.` : `${NO_ORGANISER} Send your share to whoever paid, from your own M-Pesa.`} Plansy never touches the money.</Text>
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
            <legend className="plw-label t-overline">Who&apos;s paying · {included.length}</legend>
            <div className="plw-stack">
              {people.map((p) => {
                const on = included.includes(p.id);
                return (
                  <div key={p.id} className="plw-payer">
                    <Chip selected={on} onClick={() => setIncluded((xs) => (on ? xs.filter((x) => x !== p.id) : [...xs, p.id]))}>{p.name}{p.organiser ? " (organiser)" : ""}</Chip>
                    {mode === "custom" && on ? (
                      <TextField className="plw-amount" label={`Set amount for ${p.name} (optional)`} hideLabel placeholder="Set amount" inputMode="numeric" value={fixed[p.id] ?? ""} onChange={(e) => setFixed((f) => ({ ...f, [p.id]: e.target.value.replace(/[^0-9, ]/g, "") }))} maxLength={10} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
          {leftOut ? <div data-testid="hand-count-left-out"><Notice tone="warning">{leftOut}</Notice></div> : null}
          {guests.failed ? (
            <div className="plw-stack">
              <Notice tone="warning">Guests who joined by the link didn&apos;t load, so they aren&apos;t in the split.</Notice>
              <ActionButton kind="tinted" size="sm" loading={reloading} onClick={() => void reloadGuests()}>Reload guests</ActionButton>
            </div>
          ) : null}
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
          <Text variant="footnote" color="muted" as="p" className="plw-gap-top">Shares are whole shillings and add up to the total. Pay {organiser ? organiser.firstName ?? "the organiser" : "whoever paid"} from your own M-Pesa.</Text>
        </Card>
      ) : null}
    </div>
  );
}
