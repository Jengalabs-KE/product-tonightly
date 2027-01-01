"use client";
// Square up (docs/product/11 screen 34), the same as the phone's. A calculator at launch (founder
// decision 3): the person who paid the bill splits it (even, by item or custom, with a tip), shares
// each person's amount and their own M-Pesa number, and confirms as money arrives. Each payer sends it
// from their own M-Pesa and taps "I've paid". Plansy never holds, moves or asks for money: nothing
// here starts a payment, and nothing asks for a card or an M-Pesa PIN.
//
// The views draw what they are given; SquareUpPage.tsx loads the data and sends the taps.
import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import { billChangedWords, type SeenShare, type SquareUpView as View } from "@tonightly/contracts";
import { Button, Chip, ChipRow, Icon, Notice, SegmentedControl, Text, TextField, Toggle } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { guestsLeftOut, type NightCard } from "./card";
import { whatsappShareUrl } from "./links";
import { Section } from "./parts";
import {
  MAX_REMINDERS, TIP_CHOICES, anyonePaid, canRemind, closedLine, computeSplit, formatKsh, formatPhone, leftNote, modeLine, normalisePhone, orderMembers, outstanding, paidTheBill, reminderMessage,
  shareLine, splitMessage, withGuestNames, type DraftItem, type SplitDraft, type SplitMode, type SquareUpInput, type TipPercent, notArrivedWords } from "./split";
import type { LinkGuest, ShareAction } from "./load";

const toneClass = (t: "success" | "warning" | "muted") => (t === "success" ? "success" : t === "warning" ? "warning" : "muted");

export function SquareHead({ card, planId }: { card: NightCard; planId: string }) {
  const sub = [card.venue?.name, card.title].filter(Boolean).join(" · ");
  return (
    <div className="nt-head">
      <Link className="nt-back tn-focus" href={`/night/${planId}`}><Icon name="caret-left" size={16} />The night</Link>
      <Text variant="title-1" as="h1">Square up</Text>
      {sub ? <Text variant="body" color="text-2" as="p">{sub}</Text> : null}
    </div>
  );
}

/** Who paid the bill, by name. Someone who has deleted their account, or left before everyone paid, has no ID here. */
const collectorName = (su: View, names: Record<string, string>): string =>
  su.collectorId === null ? "A former member" : names[su.collectorId] ?? "The organiser";

/** What the message in the plan chat says, from the route's answer. */
export function messageFromView(su: View, memberNames: Record<string, string>): string {
  const names = withGuestNames(memberNames, su.lines);
  return splitMessage({
    venue: su.venueName,
    collector: collectorName(su, names),
    payTo: su.payTo ? formatPhone(su.payTo.number) : "their M-Pesa",
    total: su.totalShillings,
    lines: su.lines.map((l) => ({ name: names[l.userId] ?? "Friend", amount: l.state === "owed" || l.state === "marked_paid" ? l.due : 0, collector: l.userId === su.collectorId })),
  });
}

// Setup: the calculator --------------------------------------------------------------------------------

let itemSeq = 0;
const newItem = (): DraftItem => ({ id: `i${++itemSeq}`, label: "", price: "", quantity: 1, sharedBy: [] });

export interface SetupProps {
  card: NightCard;
  /** Guests who came by the plan link. Only the organiser has them. */
  guests?: LinkGuest[];
  /** Why the guest list did not load, if it did not. */
  guestsError?: string | null;
  busy: boolean;
  /** A refused or failed share, in words. */
  error: string | null;
  /** The person tapped "Share the split" and confirmed: one call. */
  onShare: (input: SquareUpInput, payToNumber: string) => void;
}

export function SetupView({ card, guests = [], guestsError = null, busy, error, onShare }: SetupProps) {
  // Members can have paid the bill; guests by link can only owe a share of it.
  const payers = card.people.filter((p) => p.state === "in" || p.state === "maybe" || p.me);
  const candidates = [
    ...payers.map((p) => ({ id: p.id, name: p.me ? "You" : p.name, state: p.state as string, me: p.me })),
    ...guests.map((g) => ({ id: g.id, name: `${g.name} (guest)`, state: g.state as string, me: false })),
  ];
  const names: Record<string, string> = Object.fromEntries([...card.people.map((p) => [p.id, p.me ? "You" : p.name]), ...candidates.map((c) => [c.id, c.name])]);
  const [paidBy, setPaidBy] = useState<string>(card.myId);
  const [chosen, setChosen] = useState<string[]>(() => candidates.filter((p) => p.state === "in" || p.me).map((p) => p.id));
  const [mode, setMode] = useState<SplitMode>("even");
  const [total, setTotal] = useState("");
  const [tip, setTip] = useState<TipPercent>(0);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [items, setItems] = useState<DraftItem[]>(() => [newItem()]);
  const [service, setService] = useState("");
  const [vat, setVat] = useState("");
  const [number, setNumber] = useState("");
  const [numberErr, setNumberErr] = useState<string | null>(null);
  const [showNumber, setShowNumber] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const uid = useId();

  const iPaid = paidBy === card.myId;
  // The person who paid comes first (B23: rounding ties go to the earliest).
  const members = orderMembers(paidBy, chosen).filter((m) => chosen.includes(m) || m === paidBy);
  // The person who paid has no fixed-amount field (they share what is left), so an amount typed for
  // them while someone else was picked as the payer never counts unseen.
  const fixedShown = useMemo(() => Object.fromEntries(Object.entries(fixed).filter(([m]) => m !== paidBy)), [fixed, paidBy]);
  const draft: SplitDraft = { mode, total, tip, members, fixed: fixedShown, items, service, vat };
  const guestsIn = guests.some((g) => members.includes(g.id));
  const answer = computeSplit(draft);
  const myLine = answer.ok ? answer.result.lines.find((l) => l.memberId === card.myId) : undefined;
  // A custom split keeps its rows, and so its amount boxes, while the sums are wrong: the box to correct is one of them.
  const rows: Array<{ memberId: string; share: number | null }> = answer.ok ? answer.result.lines : mode === "custom" ? members.map((memberId) => ({ memberId, share: null })) : [];
  const payTo = normalisePhone(number);
  const leftOut = guestsLeftOut(card, paidBy);
  const removed = candidates.filter((p) => !members.includes(p.id)).map((p) => p.name);

  const toggle = (id: string) => {
    if (id === paidBy) return;
    setChosen((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };
  const review = () => {
    setProblem(null);
    if (!answer.ok) return setProblem(answer.message);
    if (!payTo) return setNumberErr("Type the M-Pesa number to pay, like 0712 345 678.");
    if (!showNumber) return setProblem("Turn on \"Post this number in the plan chat\" so the crew can pay you.");
    setConfirm(true);
  };
  const share = () => {
    // One Square up per tap, even on a double tap before the button greys out.
    if (!answer.ok || !payTo || sending.current) return;
    sending.current = true;
    onShare(answer.input, payTo);
    setTimeout(() => { sending.current = false; }, 800);
  };
  const setItem = (id: string, patch: Partial<DraftItem>) => setItems((x) => x.map((y) => (y.id === id ? { ...y, ...patch } : y)));

  return (
    <div className="c-wrap nt-page c-stack" data-testid="square-up-setup">
      <SquareHead card={card} planId={card.planId} />
      <div className="nt-split">
        <div className="nt-col">
          <Section id={`${uid}-paid`} title="Who paid the bill?">
            <ChipRow label="Who paid the bill">
              {payers.map((p) => (
                <Chip key={p.id} selected={paidBy === p.id} onClick={() => { setPaidBy(p.id); setChosen((cur) => (cur.includes(p.id) ? cur : [...cur, p.id])); }}>{p.me ? "I did" : p.name}</Chip>
              ))}
            </ChipRow>
            {!iPaid ? (
              <div style={{ marginTop: "0.75rem" }} data-testid="not-collector">
                <Notice tone="plain">Work out your share here. {names[paidBy]} shares the split and their M-Pesa number in the plan chat; nothing is saved from this page.</Notice>
              </div>
            ) : null}
          </Section>

          <Section id={`${uid}-bill`} title="The bill">
            <div className="c-stack">
              <SegmentedControl label="How to split" value={mode} onChange={(v) => setMode(v as SplitMode)} options={[{ value: "even", label: "Even" }, { value: "by_item", label: "By item" }, { value: "custom", label: "Custom" }]} />
              {mode !== "by_item" ? (
                <TextField label="Bill total (KSh)" inputMode="decimal" placeholder="0" outline value={total} onChange={(e) => setTotal(e.target.value)} maxLength={14} />
              ) : (
                <div className="c-stack" data-testid="items">
                  {items.map((it, i) => (
                    <div key={it.id} className="c-soft c-stack" style={{ gap: "0.5rem" }}>
                      <div className="nt-item">
                        <TextField label={`Item ${i + 1}`} placeholder="Nyama choma" outline value={it.label} onChange={(e) => setItem(it.id, { label: e.target.value })} maxLength={80} />
                        <TextField label="Price (KSh)" inputMode="decimal" outline value={it.price} onChange={(e) => setItem(it.id, { price: e.target.value })} maxLength={12} />
                        <TextField label="How many" inputMode="numeric" outline value={String(it.quantity)} onChange={(e) => setItem(it.id, { quantity: Math.min(100, Math.max(1, Math.floor(Number(e.target.value.replace(/\D/g, ""))) || 1)) })} maxLength={3} />
                      </div>
                      <Text variant="caption" color="muted" as="p">{it.sharedBy.length ? "Shared by" : "Shared by everyone. Tap names to pick."}</Text>
                      <ChipRow label={`Who shared item ${i + 1}`}>
                        {members.map((m) => (
                          <Chip key={m} size="sm" selected={it.sharedBy.includes(m)} onClick={() => setItem(it.id, { sharedBy: it.sharedBy.includes(m) ? it.sharedBy.filter((z) => z !== m) : [...it.sharedBy, m] })}>{names[m] ?? "Friend"}</Chip>
                        ))}
                      </ChipRow>
                      {items.length > 1 ? <div><Button size="xs" variant="ghost" onClick={() => setItems((x) => x.filter((y) => y.id !== it.id))}>Remove</Button></div> : null}
                    </div>
                  ))}
                  <div><Button size="sm" variant="secondary" icon="plus" onClick={() => setItems((x) => [...x, newItem()])}>Add an item</Button></div>
                  <div className="nt-item">
                    <TextField label="Service charge (KSh)" inputMode="decimal" outline value={service} onChange={(e) => setService(e.target.value)} maxLength={12} />
                    <TextField label="VAT (KSh)" inputMode="decimal" outline value={vat} onChange={(e) => setVat(e.target.value)} maxLength={12} />
                  </div>
                  <Text variant="caption" color="muted" as="p">Fill these in only if they are not already in the prices. Each person pays them in proportion to what they had.</Text>
                </div>
              )}
              <fieldset className="c-fieldset">
                <legend className="c-label">Tip</legend>
                <ChipRow label="Tip">
                  {TIP_CHOICES.map((t) => <Chip key={t} size="sm" selected={tip === t} onClick={() => setTip(t)}>{t === 0 ? "No tip" : `${t}%`}</Chip>)}
                </ChipRow>
              </fieldset>
            </div>
          </Section>

          <Section id={`${uid}-in`} title={`Who's in the split · ${members.length}`}>
            <ChipRow label="Who's in the split">
              {candidates.map((p) => <Chip key={p.id} selected={members.includes(p.id)} onClick={() => toggle(p.id)}>{p.name}</Chip>)}
            </ChipRow>
            {guestsError ? <div style={{ marginTop: "0.5rem" }}><Notice tone="warning">Guests who joined by the link didn&apos;t load, so they aren&apos;t listed. {guestsError} Reload this page to add them.</Notice></div> : null}
            {leftOut ? <div style={{ marginTop: "0.5rem" }} data-testid="guests-left-out"><Notice tone="warning">{leftOut}</Notice></div> : null}
            {removed.length ? <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.5rem" }}>{removed.join(", ")} {removed.length === 1 ? "isn't" : "aren't"} in the split.</Text> : null}
          </Section>
        </div>

        <div className="nt-col nt-sticky">
          <Section id={`${uid}-who`} title="Who pays what">
            {rows.length ? (
              <div className="c-stack" data-testid="split-lines">
                <ul className="nt-list">
                  {rows.map((l) => (
                    <li key={l.memberId} className="nt-row" data-testid={`line-${l.memberId}`}>
                      <Text variant="label" as="span">{l.memberId === paidBy ? `${names[l.memberId]} (paid the bill)` : names[l.memberId] ?? "Friend"}</Text>
                      <span className="c-wrap-row">
                        {mode === "custom" && l.memberId !== paidBy ? (
                          <TextField label={`Fixed amount for ${names[l.memberId]}`} hideLabel placeholder={l.share === null ? "Amount" : String(l.share)} inputMode="numeric" outline value={fixed[l.memberId] ?? ""} maxLength={10} style={{ width: "7.5rem" }}
                            onChange={(e) => setFixed((f) => ({ ...f, [l.memberId]: e.target.value }))} />
                        ) : null}
                        {l.share !== null ? <Text variant="label" as="span" className="nt-num">{formatKsh(l.share)}</Text> : null}
                      </span>
                    </li>
                  ))}
                </ul>
                {answer.ok ? (
                  <div data-testid="split-total">
                    <Text variant="caption" color="muted" as="p">
                      Total {formatKsh(answer.result.totalShillings)}{answer.result.tipShillings ? `, including a ${formatKsh(answer.result.tipShillings)} tip` : ""}. Rounded up to whole shillings, so the bill is never short.
                    </Text>
                  </div>
                ) : null}
                {mode === "custom" ? <Text variant="caption" color="muted" as="p">Leave an amount blank and that person shares what&apos;s left evenly.</Text> : null}
                {!iPaid && myLine ? (
                  <div className="c-soft c-center" data-testid="my-share">
                    <Text variant="caption" color="muted" as="p">You pay {names[paidBy]}</Text>
                    <Text variant="title-1" as="p">{formatKsh(myLine.due)}</Text>
                  </div>
                ) : null}
              </div>
            ) : null}
            {answer.ok ? null : (
              <div data-testid="split-problem" style={rows.length ? { marginTop: "0.75rem" } : undefined}><Text variant="body" color={answer.empty ? "muted" : "error"} as="p">{answer.message}</Text></div>
            )}
          </Section>

          {iPaid ? (
            <Section id={`${uid}-send`} title="Where to send it">
              <div className="c-stack">
                <TextField label="Your M-Pesa number" inputMode="tel" placeholder="0712 345 678" outline value={number} error={numberErr ?? undefined}
                  onChange={(e) => { setNumber(e.target.value); setNumberErr(null); }} maxLength={20} />
                <Toggle checked={showNumber} onChange={setShowNumber} label="Post this number in the plan chat" description={`Everyone in the plan can see it there, with each person's amount, so they can send it to you.${guestsIn ? " Guests in the split see it on the plan link." : ""}`} />
                {problem ? <Notice tone="error">{problem}</Notice> : null}
                {error && !confirm ? <Notice tone="error">{error}</Notice> : null}
                {/* The question below has the filled button while it is asked. */}
                <Button full variant={confirm && answer.ok && payTo ? "secondary" : "primary"} disabled={!answer.ok} aria-describedby={answer.ok ? undefined : `${uid}-why`} onClick={review}>Share the split</Button>
                {answer.ok ? null : <Text variant="caption" color="muted" as="p" id={`${uid}-why`} className="c-center">{answer.empty && mode !== "by_item" && members.length ? "Add the bill total first." : answer.message}</Text>}
                <Text variant="caption" color="muted" as="p" className="c-center">Nobody pays through Plansy. Each person sends their part from their own M-Pesa.</Text>
              </div>
            </Section>
          ) : null}

          {confirm && answer.ok && payTo ? (
            <Section id={`${uid}-sure`} title="Before you share">
              <div className="c-stack" data-testid="confirm-split" role="group" aria-label="Before you share">
                <ul className="nt-list">
                  {answer.result.lines.filter((l) => l.memberId !== paidBy).map((l) => (
                    <li key={l.memberId} className="nt-row"><Text variant="body" as="span">{names[l.memberId] ?? "Friend"}</Text><Text variant="label" as="span" className="nt-num">{formatKsh(l.due)}</Text></li>
                  ))}
                </ul>
                <Text variant="body" color="text-2" as="p">
                  They send it to you on M-Pesa: {formatPhone(payTo)}. We post the amounts and this number in the plan chat.{guestsIn ? " Guests don't see the chat: send them the plan link, where they see their amount and this number." : ""} Each person taps &quot;I&apos;ve paid&quot; and you confirm when it arrives. Plansy never touches the money.
                </Text>
                {error ? <Notice tone="error">{error}</Notice> : null}
                <Button full loading={busy} onClick={share}>{error ? "Try again" : "Share in the plan chat"}</Button>
                <Button full variant="ghost" onClick={() => setConfirm(false)}>Not yet</Button>
              </div>
            </Section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// The collector's view ---------------------------------------------------------------------------------

export interface CollectorProps {
  card: NightCard;
  su: View;
  names: Record<string, string>;
  /** `userId:action` of the call in flight, if any. */
  busy: string | null;
  error: string | null;
  postBusy: boolean;
  postError: string | null;
  restartError: string | null;
  onAct: (userId: string, action: ShareAction) => void;
  onPostAgain: () => void;
  onRestart: () => void;
}

export function CollectorView(p: CollectorProps) {
  const { su, card } = p;
  const [row, setRow] = useState<string | null>(null);
  const [waiving, setWaiving] = useState(false);
  const [restart, setRestart] = useState(false);
  const owed = outstanding(su);
  const names = withGuestNames(p.names, su.lines);
  const name = (id: string) => (id === card.myId ? "You" : names[id] ?? "Friend");
  const payTo = su.payTo ? formatPhone(su.payTo.number) : "their M-Pesa";
  const selected = su.lines.find((l) => l.userId === row) ?? null;
  const settled = su.status === "settled";
  // A part can leave the bill altogether (a guest who deleted their data): the list then no longer adds up.
  const missing = su.totalShillings - su.lines.reduce((n, l) => n + l.share, 0);
  const leftOpen = settled ? null : leftNote(su.lines.map((l) => ({ left: l.left === true, state: l.state, due: l.due })));

  return (
    <div className="c-wrap nt-page c-stack" data-testid="square-up-collector">
      <SquareHead card={card} planId={card.planId} />
      <div className="nt-split">
        <div className="nt-col">
          <section className="c-panel-flat c-center c-stack" style={{ alignItems: "center" }} data-testid="collector-head" aria-label="What you are owed">
            <Text variant="caption" color="muted" as="p">{owed > 0 ? "You're still owed" : "All squared up"}</Text>
            <Text variant="display" as="p" className="nt-num">{owed > 0 ? formatKsh(owed) : "Done"}</Text>
            {missing > 0 ? <Notice tone="warning">The shares listed here come to {formatKsh(missing)} less than the bill. Check who is missing before you close it.</Notice> : null}
            <Text variant="caption" color="muted" as="p">Bill {formatKsh(su.totalShillings)}{su.tipShillings ? `, with a ${formatKsh(su.tipShillings)} tip` : ""} · {su.mode === "even" ? `split evenly by ${su.lines.length}` : su.mode === "custom" ? "custom amounts" : "by item"}</Text>
          </section>
          <Section id="sq-shares" title="Who pays what" note={settled ? "Everyone is squared up." : `Pay to: ${payTo}. Tap a name when their money arrives.`}>
            {leftOpen ? <div style={{ marginBottom: "0.75rem" }} data-testid="left-note"><Notice tone="warning">{leftOpen}</Notice></div> : null}
            <ul className="nt-list" data-testid="shares">
              {su.lines.map((l) => {
                const isCollector = l.userId === su.collectorId;
                const line = shareLine(l.state, { collector: isCollector, me: l.userId === card.myId, collectorName: "you", paidIn: l.paidIn });
                const tappable = !isCollector && l.state !== "confirmed" && l.state !== "waived" && !settled;
                return (
                  <li key={l.userId} className="nt-row" data-testid={`share-${l.userId}`}>
                    <span>
                      <Text variant="label" as="p">{name(l.userId)}{l.guest ? " (guest)" : ""}</Text>
                      <Text variant="caption" color={toneClass(line.tone)} as="p">{line.text}{l.state === "owed" && l.remindersSent ? ` · reminded ${l.remindersSent} of ${MAX_REMINDERS}` : ""}</Text>
                    </span>
                    <span className="c-wrap-row">
                      <Text variant="label" as="span" className="nt-num">{formatKsh(l.due)}</Text>
                      {tappable ? <Button size="xs" variant="secondary" onClick={() => { setRow(l.userId); setWaiving(false); }} aria-label={`${name(l.userId)}, ${formatKsh(l.due)}: check this payment`}>{l.state === "marked_paid" ? "Check" : "Open"}</Button> : null}
                    </span>
                  </li>
                );
              })}
            </ul>
            {su.postedAt === null ? (
              <div className="c-stack" style={{ marginTop: "0.75rem" }} data-testid="not-posted">
                <Notice tone="warning">Your crew hasn&apos;t seen the split yet: it didn&apos;t reach the plan chat. Post it again, or share it on WhatsApp.</Notice>
                {p.postError ? <Notice tone="error">{p.postError}</Notice> : null}
                <div><Button variant="secondary" size="sm" loading={p.postBusy} onClick={p.onPostAgain}>Post in the plan chat</Button></div>
              </div>
            ) : settled ? null : (
              <Text variant="caption" color="muted" as="p" style={{ marginTop: "0.75rem" }} data-testid="ticks-note">When someone taps &quot;I&apos;ve paid&quot;, it shows here. Tap their name once the money is in your M-Pesa.</Text>
            )}
            {p.error ? <div style={{ marginTop: "0.75rem" }}><Notice tone="error">{p.error}</Notice></div> : null}
          </Section>
        </div>

        <div className="nt-col nt-sticky">
          {selected ? (
            <Section id="sq-check" title={`${name(selected.userId)} · ${formatKsh(selected.due)}`}>
              <div className="c-stack" data-testid="share-actions">
                <Text variant="body" color="text-2" as="p">
                  {selected.state !== "marked_paid" ? "Check your M-Pesa messages for this payment."
                    : selected.paidIn === "cash" ? `${name(selected.userId)} says they paid you in cash.` : `${name(selected.userId)} says they've sent it. Check your M-Pesa messages first.`}
                </Text>
                <Button full loading={p.busy === `${selected.userId}:confirm`} onClick={() => { p.onAct(selected.userId, "confirm"); setRow(null); }}>Got {formatKsh(selected.due)}</Button>
                <Button full variant="secondary" loading={p.busy === `${selected.userId}:paid_cash`} onClick={() => { p.onAct(selected.userId, "paid_cash"); setRow(null); }}>Paid me in cash</Button>
                {selected.state === "marked_paid" ? <Button full variant="secondary" onClick={() => { p.onAct(selected.userId, "not_received"); setRow(null); }}>It hasn&apos;t arrived</Button> : null}
                {selected.state === "owed" && !selected.guest && !selected.left ? (
                  canRemind(selected) ? (
                    // A plain link to the person's own WhatsApp (Plansy has no one's number). The tap also notes the reminder.
                    <a className="tn-btn tn-btn-secondary tn-btn-full" target="_blank" rel="noopener noreferrer"
                      href={whatsappShareUrl(reminderMessage({ name: names[selected.userId] ?? "", amount: selected.due, collector: (su.collectorId && names[su.collectorId]) || "me", payTo, venue: su.venueName }))}
                      onClick={() => p.onAct(selected.userId, "remind")}>
                      <span>Send a reminder ({MAX_REMINDERS - selected.remindersSent} left)</span><span className="tn-sr"> (opens in a new tab)</span>
                    </a>
                  ) : (
                    <Button full variant="secondary" disabled>Two reminders sent</Button>
                  )
                ) : null}
                {waiving ? (
                  <div className="c-stack" data-testid="waive-confirm">
                    <Text variant="body" as="p">{selected.left ? `Let off the ${formatKsh(selected.due)} owed by the person who left?` : `Let ${name(selected.userId)} off ${formatKsh(selected.due)}?`} This can&apos;t be undone.</Text>
                    <Button full variant="danger" onClick={() => { p.onAct(selected.userId, "waive"); setRow(null); setWaiving(false); }}>Let them off</Button>
                  </div>
                ) : (
                  <Button full variant="ghost" onClick={() => setWaiving(true)}>Let them off</Button>
                )}
                <Button full variant="ghost" onClick={() => setRow(null)}>Close</Button>
                <Text variant="caption" color="muted" as="p">Marking money as received can&apos;t be undone, so check M-Pesa first.</Text>
              </div>
            </Section>
          ) : null}
          <section className="c-panel-flat c-stack">
            <ButtonLink href={whatsappShareUrl(messageFromView(su, p.names))} external variant="secondary" icon="whatsapp-logo" full>Share on WhatsApp</ButtonLink>
            {!anyonePaid(su) && !settled ? (
              restart ? (
                <div className="c-stack" data-testid="restart-confirm">
                  <Text variant="body" color="text-2" as="p">This clears the split for everyone in the plan. Tell your crew in the plan chat if you share a new one.</Text>
                  {p.restartError ? <Notice tone="error">{p.restartError}</Notice> : null}
                  <Button full variant="danger" onClick={p.onRestart}>Start over</Button>
                  <Button full variant="ghost" onClick={() => setRestart(false)}>Keep it</Button>
                </div>
              ) : (
                <Button full variant="ghost" onClick={() => setRestart(true)}>Start over</Button>
              )
            ) : null}
            {anyonePaid(su) && !settled ? <Text variant="caption" color="muted" as="p">Someone has paid or says they have, so you can&apos;t start over. Confirm what arrives, or let people off.</Text> : null}
          </section>
        </div>
      </div>
    </div>
  );
}

// The person who paid is gone --------------------------------------------------------------------------

/** pf37a: they left the plan or deleted their account before everyone had paid. Read only; anyone here can start a new one. */
export function PayerGoneView({ card, su, names: memberNames, onStartNew }: { card: NightCard; su: View; names: Record<string, string>; onStartNew: () => void }) {
  const names = withGuestNames(memberNames, su.lines);
  const mine = su.lines.find((l) => l.userId === card.myId);
  return (
    <div className="c-wrap nt-page c-stack" data-testid="square-up-payer-gone">
      <SquareHead card={card} planId={card.planId} />
      <Notice tone="warning">The person who paid this bill left the plan or deleted their account. You can still read it here, but nobody can pay or confirm on it any more.</Notice>
      <div className="nt-split">
        <div className="nt-col">
          <Section id="sq-shares" title="Who pays what" note={`Bill ${formatKsh(su.totalShillings)}${su.tipShillings ? `, with a ${formatKsh(su.tipShillings)} tip` : ""}`}>
            <ul className="nt-list" data-testid="shares">
              {su.lines.map((l) => (
                <li key={l.userId} className="nt-row" data-testid={`share-${l.userId}`}>
                  <span><Text variant="label" as="p">{l.userId === card.myId ? "You" : names[l.userId] ?? "A former member"}{l.guest ? " (guest)" : ""}</Text><Text variant="caption" color="muted" as="p">{closedLine(l)}</Text></span>
                  <Text variant="label" as="span" className="nt-num">{formatKsh(l.due)}</Text>
                </li>
              ))}
            </ul>
          </Section>
        </div>
        <div className="nt-col nt-sticky">
          <section className="c-panel-flat c-stack">
            {mine ? <Text variant="label" as="p">Your part: {formatKsh(mine.due)}. {closedLine(mine)}.</Text> : null}
            <Text variant="body" color="text-2" as="p">If money is still owed, start a new one. It asks everyone in it to pay again, so check here who has already paid.</Text>
            {card.myRole !== "organiser" && su.lines.some((l) => l.guest) ? <Text variant="body" color="text-2" as="p">Only the organiser can include guests who came by the link. Ask them to start the new one.</Text> : null}
            <Button full onClick={onStartNew}>Start a new one</Button>
          </section>
        </div>
      </div>
    </div>
  );
}

// A payer's view ---------------------------------------------------------------------------------------

export interface PayerProps {
  card: NightCard;
  su: View;
  names: Record<string, string>;
  busy: boolean;
  error: string | null;
  /** Copy text where the browser allows it; false when it did not work (the number and amount stay on screen to select). */
  onCopy: (text: string) => Promise<boolean>;
  /** They were asked "are you sure" anew: an earlier error is over. */
  onAsk?: () => void;
  /** With the bill and the amount they were asked about. */
  onMarkPaid: (seen: SeenShare) => void;
  /** "I paid in cash": the person who paid the bill still confirms it. */
  onPaidCash: (seen: SeenShare) => void;
}

export function PayerView(p: PayerProps) {
  const { su, card } = p;
  const [asked, setAsked] = useState<{ how: "mpesa" | "cash"; seen: SeenShare } | null>(null);
  const [copied, setCopied] = useState<"number" | "amount" | "failed" | null>(null);
  const mine = su.lines.find((l) => l.userId === card.myId);
  const names = withGuestNames(p.names, su.lines);
  // The bill changed between the two taps: close the question and say so. It stays until they answer again.
  const changed = asked && (su.id !== asked.seen.squareUpId || mine?.due !== asked.seen.due) ? billChangedWords(asked.seen, mine?.due ?? null) : null;
  const sure = changed ? null : asked?.how ?? null;
  const error = changed ?? p.error;
  const ask = (how: "mpesa" | "cash") => {
    p.onAsk?.();
    setAsked({ how, seen: { squareUpId: su.id, due: mine?.due ?? 0 } });
  };
  const collector = collectorName(su, names);
  const name = (id: string) => (id === card.myId ? "You" : names[id] ?? "Friend");
  const amount = mine ? formatKsh(mine.due) : "";
  const number = su.payTo?.number ?? "";

  const copy = async (what: "number" | "amount") => {
    if (!mine) return;
    // M-Pesa's Send money takes the local form of the number and plain digits for the amount.
    const text = what === "number" ? (number.startsWith("+254") ? `0${number.slice(4)}` : number) : String(mine.due);
    setCopied((await p.onCopy(text)) ? what : "failed");
  };

  const head = !mine ? null
    : mine.due <= 0 && mine.state !== "waived" ? { over: "Nothing to pay", big: formatKsh(0), line: "Your part is already covered." }
    : mine.state === "confirmed" ? { over: "All squared up", big: "Paid", line: `${collector} confirmed your ${amount}.` }
    : mine.state === "waived" ? { over: `${collector} let you off`, big: "Nothing to pay", line: "No need to send anything." }
    : mine.state === "marked_paid" ? { over: `Waiting for ${collector}`, big: amount, line: mine.paidIn === "cash" ? `You said you paid in cash. ${collector} confirms it.` : `You said you've sent it. ${collector} confirms when it arrives.` }
    : { over: `You pay ${collector}`, big: amount, line: modeLine({ mode: su.mode, billCents: su.billShillings * 100, billShillings: su.billShillings, tipShillings: su.tipShillings, totalShillings: su.totalShillings, creditShillings: 0, toCollectShillings: su.totalShillings, lines: [] }, su.lines.length).replace("Your share of", "Bill").replace("What you had of", "Bill") };

  return (
    <div className="c-wrap nt-page c-stack" data-testid="square-up-payer">
      <SquareHead card={card} planId={card.planId} />
      <div className="nt-split">
        <div className="nt-col">
          {mine && head ? (
            <section className="c-panel-flat c-stack" data-testid="pay-box" aria-label="Your share">
              <div className="c-center c-stack" style={{ alignItems: "center", gap: "0.25rem" }}>
                <Text variant="caption" color="muted" as="p">{head.over}</Text>
                <Text variant="display" as="p" className="nt-num">{head.big}</Text>
                <Text variant="caption" color="muted" as="p">{head.line}</Text>
              </div>
              {mine.state === "owed" && mine.due > 0 ? (
                <div className="c-soft c-stack" data-testid="pay-organiser">
                  {mine.notArrived ? <Notice tone="warning">{notArrivedWords(collector, mine.notArrived)}</Notice> : null}
                  <Text variant="label" as="p">Send {amount} to {collector}</Text>
                  <div className="c-row-between"><Text variant="title-3" as="p">{number ? formatPhone(number) : "their M-Pesa"}</Text>{number ? <Button size="sm" variant="secondary" onClick={() => void copy("number")}>{copied === "number" ? "Copied" : "Copy number"}</Button> : null}</div>
                  {number || card.myState === "out" || card.status === "cancelled" || card.status === "expired" ? null : <Text variant="caption" color="muted" as="p">Ask in the plan how to pay them.</Text>}
                  <div className="c-row-between"><Text variant="title-3" as="p">{amount}</Text><Button size="sm" variant="secondary" onClick={() => void copy("amount")}>{copied === "amount" ? "Copied" : "Copy amount"}</Button></div>
                  {copied === "failed" ? <Notice tone="warning">Your browser wouldn&apos;t copy. Select the {number ? "number and amount" : "amount"} above instead.</Notice> : null}
                  <Text variant="caption" color="muted" as="p">In M-Pesa: Send money, {number ? "this number, " : ""}{amount}. Then come back and tap below. {collector} confirms when it arrives. Plansy never touches the money and never asks for your PIN.</Text>
                  {sure ? (
                    <div className="c-stack" data-testid="confirm-paid" role="group" aria-label={sure === "cash" ? `Paid ${amount} in cash?` : `Sent ${amount}?`}>
                      <Text variant="body" color="text-2" as="p">
                        {sure === "cash"
                          ? `Only tap this after you have handed ${collector} ${amount} in cash. They'll see it and confirm.`
                          : `Only tap this after M-Pesa confirms you sent ${amount} to ${collector}. They'll see it and confirm when it arrives.`}
                      </Text>
                      {error ? <Notice tone="error">{error}</Notice> : null}
                      <Button full loading={p.busy} onClick={() => asked && (sure === "cash" ? p.onPaidCash : p.onMarkPaid)(asked.seen)}>{error ? "Try again" : sure === "cash" ? "Yes, I paid in cash" : "Yes, I've sent it"}</Button>
                      <Button full variant="ghost" onClick={() => setAsked(null)}>Not yet</Button>
                    </div>
                  ) : (
                    <>
                      <Button full onClick={() => ask("mpesa")}>I&apos;ve paid {amount}</Button>
                      <Button full variant="ghost" onClick={() => ask("cash")}>I paid in cash</Button>
                    </>
                  )}
                </div>
              ) : null}
              {error && !sure ? <Notice tone="error">{error}</Notice> : null}
            </section>
          ) : (
            changed ? <Notice tone="error">{changed}</Notice> : <Notice tone="plain">You&apos;re not in this split. {collector} left you out, so there&apos;s nothing to pay.</Notice>
          )}
        </div>
        <div className="nt-col nt-sticky">
          <Section id="sq-shares" title="Who pays what">
            <ul className="nt-list" data-testid="shares">
              {su.lines.map((l) => {
                const line = shareLine(l.state, { collector: paidTheBill(l.userId, su.collectorId), me: false, collectorName: collector, paidIn: l.paidIn });
                return (
                  <li key={l.userId} className="nt-row" data-testid={`share-${l.userId}`}>
                    <span><Text variant="label" as="p">{name(l.userId)}{l.guest ? " (guest)" : ""}</Text><Text variant="caption" color={toneClass(line.tone)} as="p">{line.text}</Text></span>
                    <Text variant="label" as="span" className="nt-num">{formatKsh(l.due)}</Text>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}
