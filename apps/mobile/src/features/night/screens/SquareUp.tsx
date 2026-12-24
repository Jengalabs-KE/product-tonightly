/**
 * Square up (docs/product/11 screen 34; prototype "Square up"). A calculator at launch (founder
 * decision 3, plan/03 9.2): the person who paid the bill splits it (even, by item or custom, with a
 * tip), shares each person's amount and their own M-Pesa number, and confirms as money arrives.
 * Each payer sends it from their own M-Pesa and taps "I've paid". Plansy never holds the money.
 *
 * Money screens show the amount, who gets it and what happens next before any tap, with no jokes,
 * no bounce and no confetti (DESIGN-NOTES principle 4). Nothing on these screens starts a payment,
 * and none asks for a card or an M-Pesa PIN.
 */
import { ApiCallError, billChangedWords } from "@tonightly/contracts";
import { Button, Card, Chip, ErrorState, Icon, Notice, SegmentedControl, Sheet, Text, TextField, Toggle, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { formatPhone, normalisePhone } from "@/src/shell/phone";
import { Appear, Pressable } from "@/src/ui";
import { whatsappShareUrl } from "../../plan/logic/invite";
import { isDecided } from "../../plan/logic/rules";
import { loadLinkGuests, type LinkGuestsLoad } from "../data/liveSquareUp";
import { keepForPlan, nightKeys } from "../data/store";
import { guestsLeftOut, type NightCard } from "../logic/card";
import {
  MAX_REMINDERS,
  TIP_CHOICES,
  canRemind,
  closedLine,
  computeSplit,
  formatKsh,
  leftNote,
  modeLine,
  paidTheBill,
  reminderMessage,
  shareLine,
  splitMessage,
  type DraftItem,
  type SplitDraft,
  type SplitMode,
  type TipPercent,
} from "../logic/split";
import { useNightPorts, useSquareUp } from "../data/ports";
import { SquareUpRefused, anyonePaid, outstanding, type PayTo, type SeenShare, type ShareAction, type SquareUp } from "../data/squareUp";
import { useNight } from "../data/useNight";
import { NightFrame, PlanHeader, SavedCopyNotice, SectionLabel, useBack } from "../ui/parts";
import { SquareUpSkeleton } from "../ui/skeletons";

export function SquareUpScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const { now } = useNightPorts();
  const n = useNight(planId, { now });
  return (
    <NightFrame n={n} back={`/plan/${planId}/directions`} title="Square up" testID="square-up" skeleton={<SquareUpSkeleton />}>
      {(card) => <SquareUpView card={card} n={n} />}
    </NightFrame>
  );
}

function SquareUpView({ card, n }: { card: NightCard; n: ReturnType<typeof useNight> }) {
  const names = useMemo(() => Object.fromEntries(card.people.map((p) => [p.id, p.name])), [card.people]);
  const { su, error, reload } = useSquareUp(card.planId, card.myId, names);
  const { now } = useNightPorts();
  const goBack = useBack(`/plan/${card.planId}/directions`);
  // pf37a: the Square up without a payer that this person is replacing with a new one.
  const [replacing, setReplacing] = useState<string | null>(null);
  const sub = [card.venue?.name, card.title].filter(Boolean).join(" · ");
  const [asked, setAsked] = useState<Asked | null>(null);
  const due = su?.shares.find((s) => s.memberId === card.myId)?.amount ?? null;
  const changed = asked && su !== undefined && (su?.id !== asked.seen.squareUpId || due !== asked.seen.due) ? billChangedWords(asked.seen, due) : null;
  return (
    <>
      {su === undefined ? (
        <Screen testID="square-up">
          <PlanHeader title="Square up" sub={sub} onBack={goBack} />
          {error ? (
            <View testID="square-up-error">
              <ErrorState kind={n.q.offline ? "network" : "broke"} onAction={reload} />
            </View>
          ) : (
            <SquareUpSkeleton />
          )}
        </Screen>
      ) : su === null || (su.payerGone && su.id === replacing) ? (
        <SetupWithGuests card={card} n={n} sub={sub} onBack={goBack} now={now()} note={changed} />
      ) : su.payerGone ? (
        <PayerGone card={card} n={n} su={su} sub={sub} onBack={goBack} onStartNew={() => setReplacing(su.id)} />
      ) : su.collectorId === card.myId ? (
        <Collector card={card} n={n} su={su} sub={sub} onBack={goBack} />
      ) : (
        <Payer card={card} n={n} su={su} sub={sub} onBack={goBack} asking={{ asked, setAsked, changed }} />
      )}
    </>
  );
}

/** What a payer is being asked to confirm, with the bill and amount on their screen when they tapped "I've paid". */
interface Asked {
  how: "mark_paid" | "paid_cash";
  seen: SeenShare;
}
/** Held above the views, so the words about a changed bill outlive the view it was asked in. */
interface Asking {
  asked: Asked | null;
  setAsked: (a: Asked | null) => void;
  /** The bill changed between the two taps: said instead of the question, until they answer again. */
  changed: string | null;
}

// Setup: the calculator --------------------------------------------------------------------------

let itemSeq = 0;
const newItem = (): DraftItem => ({ id: `i${++itemSeq}`, label: "", price: "", quantity: 1, sharedBy: [] });

interface SetupProps {
  card: NightCard;
  n: ReturnType<typeof useNight>;
  sub: string;
  onBack: () => void;
  now: number;
  /** The bill they were paying was taken back. */
  note?: string | null;
}

/** Reads the guests who came by the plan link before the calculator opens, so those who are in start in the split. */
function SetupWithGuests(p: SetupProps) {
  const api = useApi();
  const { planId, status } = p.card;
  // Only the organiser can list the guests who came by the link.
  const mayList = !!p.card.people.find((x) => x.me)?.organiser && isDecided(status);
  const [guests, setGuests] = useState<LinkGuestsLoad | undefined>(undefined);
  const load = useCallback(async () => {
    const r: LinkGuestsLoad = mayList ? await loadLinkGuests(api, planId) : { kind: "ok", guests: [] };
    setGuests(r);
    return r;
  }, [api, planId, mayList]);
  useEffect(() => {
    // load sets state only after the network answers.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  if (!guests) {
    return (
      <Screen testID="square-up">
        <PlanHeader title="Square up" sub={p.sub} onBack={p.onBack} />
        <SquareUpSkeleton />
      </Screen>
    );
  }
  return <Setup {...p} guests={guests} reloadGuests={load} />;
}

function Setup({ card, n, sub, onBack, now, note, guests: loaded, reloadGuests }: SetupProps & { guests: LinkGuestsLoad; reloadGuests: () => Promise<LinkGuestsLoad> }) {
  const c = useTheme().colors;
  const api = useApi();
  const analytics = useAnalytics();
  const { squareUps } = useNightPorts();
  const guests = loaded.kind === "ok" ? loaded.guests : [];
  // Members can have paid the bill; guests by link can only owe a share of it.
  const payers = card.people.filter((p) => p.state === "in" || p.state === "maybe" || p.me);
  const candidates = [
    ...payers.map((p) => ({ id: p.id, name: p.me ? "You" : p.name, state: p.state as string, me: p.me })),
    ...guests.map((g) => ({ id: g.id, name: `${g.name} (guest)`, state: g.state as string, me: false })),
  ];
  const names: Record<string, string> = Object.fromEntries([...card.people.map((p) => [p.id, p.me ? "You" : p.name]), ...candidates.map((p) => [p.id, p.name])]);
  // Names without "(guest)", for the plan chat message.
  const realNames: Record<string, string> = Object.fromEntries([...guests.map((g) => [g.id, g.name]), ...card.people.map((p) => [p.id, p.name])]);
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
  const [busy, setBusy] = useState(false);
  const sharing = useRef(false);
  const [err, setErr] = useState<string | null>(null);

  const iPaid = paidBy === card.myId;
  // The person who paid comes first (B23: rounding ties go to the earliest).
  const members = [paidBy, ...chosen.filter((m) => m !== paidBy)].filter((m) => chosen.includes(m) || m === paidBy);
  // The person who paid has no fixed-amount field (they share what is left), so an amount typed for
  // them while someone else was picked as the payer never counts unseen.
  const fixedShown = useMemo(() => Object.fromEntries(Object.entries(fixed).filter(([m]) => m !== paidBy)), [fixed, paidBy]);
  const draft: SplitDraft = { mode, total, tip, members, fixed: fixedShown, items, service, vat };
  const guestsIn = guests.some((g) => members.includes(g.id));
  const answer = computeSplit(draft);
  const myLine = answer.ok ? answer.result.lines.find((l) => l.memberId === card.myId) : undefined;
  // A custom split keeps its rows, and so its amount boxes, while the sums are wrong: the box to correct is one of them.
  const rows: Array<{ memberId: string; share: number | null }> = answer.ok ? answer.result.lines : mode === "custom" ? members.map((memberId) => ({ memberId, share: null })) : [];
  const payTo: PayTo | null = (() => {
    const e = normalisePhone(number);
    return e ? { kind: "mpesa", number: e } : null;
  })();
  const leftOut = guestsLeftOut(card, paidBy);
  const removedNames = candidates.filter((p) => !members.includes(p.id)).map((p) => p.name);

  const toggle = (id: string) => {
    if (id === paidBy) return;
    setChosen((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const retryGuests = async () => {
    const r = await reloadGuests();
    if (r.kind === "ok") setChosen((cur) => [...cur, ...r.guests.filter((g) => g.state === "in" && !cur.includes(g.id)).map((g) => g.id)]);
  };

  const review = () => {
    setErr(null);
    if (!answer.ok) return setErr(answer.message);
    if (!normalisePhone(number)) return setNumberErr("Type the M-Pesa number to pay, like 0712 345 678.");
    if (!showNumber) return setErr("Turn on \"Post this number in the plan chat\" so the crew can pay you.");
    setConfirm(true);
  };

  const share = async () => {
    // One Square up and one chat post per tap, even on a double tap before the button greys out.
    if (!answer.ok || !payTo || sharing.current) return;
    sharing.current = true;
    setBusy(true);
    setErr(null);
    try {
      const made = await squareUps.create(card.planId, card.myId, [...card.people.map((p) => p.id), ...guests.map((g) => g.id)], {
        collectorName: realNames[card.myId] ?? "The organiser",
        names: realNames,
        venue: card.venue?.name ?? null,
        payTo,
        draft,
      });
      analytics.track("bill_split_started", { mode }, { planId: card.planId });
      setConfirm(false);
      // The crew sees the amounts and the number in the plan chat. If that fails, the collector's
      // view says so and offers "Post again" (and WhatsApp).
      const posted = await api.call("postMessage", { params: { planId: card.planId }, body: { body: messageFor_(made) } }).then(() => true).catch(() => false);
      if (posted) await squareUps.notePosted(card.planId, card.myId).catch(() => undefined);
    } catch (e) {
      setErr(e instanceof SquareUpRefused ? e.message : messageFor(e));
      // "Already has a Square up": it was made (a reply got lost, or on another phone). Show it.
      if (e instanceof ApiCallError && e.status === 409) void squareUps.get(card.planId, card.myId, realNames).catch(() => undefined);
    } finally {
      sharing.current = false;
      setBusy(false);
    }
  };

  return (
    <Screen testID="square-up" bottom={iPaid ? (
      <View style={{ gap: 6 }}>
        <Button full disabled={!answer.ok} onPress={review} testID="review-split">Share the split</Button>
        <Text variant="caption" color="muted" style={{ textAlign: "center" }}>Nobody pays through Plansy. Each person sends their part from their own M-Pesa.</Text>
      </View>
    ) : undefined}>
      <PlanHeader title="Square up" sub={sub} onBack={onBack} />
      <SavedCopyNotice n={n} now={now} />
      {note ? <Notice tone="error">{note}</Notice> : null}
      <Appear>
        <SectionLabel first>Who paid the bill?</SectionLabel>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} aria-label="Who paid the bill">
          {payers.map((p) => (
            <Chip key={p.id} selected={paidBy === p.id} onPress={() => { setPaidBy(p.id); setChosen((cur) => (cur.includes(p.id) ? cur : [...cur, p.id])); }}>{p.me ? "I did" : p.name}</Chip>
          ))}
        </View>
        {!iPaid ? (
          <View style={{ marginTop: 10 }} testID="not-collector">
            <Notice tone="plain">{`Work out your share here. ${names[paidBy]} shares the split and their M-Pesa number in the plan chat; nothing is saved from this screen.`}</Notice>
          </View>
        ) : null}

        <SectionLabel>How to split</SectionLabel>
        <SegmentedControl label="How to split" value={mode} onChange={(v) => setMode(v as SplitMode)}
          options={[{ value: "even", label: "Even" }, { value: "by_item", label: "By item" }, { value: "custom", label: "Custom" }]} />

        {mode !== "by_item" ? (
          <View style={{ marginTop: 12 }}>
            <TextField label="Bill total (KSh)" value={total} onChangeText={setTotal} keyboardType="decimal-pad" placeholder="11,680" outline testID="bill-total" />
          </View>
        ) : (
          <View style={{ marginTop: 12, gap: 12 }} testID="items">
            {items.map((it, i) => (
              <View key={it.id} style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c["surface-2"] }}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ flex: 1.4 }}><TextField label={`Item ${i + 1}`} value={it.label} placeholder="Nyama choma" onChangeText={(t) => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, label: t } : y)))} /></View>
                  <View style={{ flex: 1 }}><TextField label="Price (KSh)" value={it.price} keyboardType="decimal-pad" onChangeText={(t) => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, price: t } : y)))} testID={`item-price-${i}`} /></View>
                  <View style={{ flex: 0.8 }}><TextField label="How many" value={String(it.quantity)} keyboardType="number-pad" maxLength={3} selectTextOnFocus testID={`item-quantity-${i}`}
                    onChangeText={(t) => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, quantity: Math.min(100, Math.max(1, Math.floor(Number(t.replace(/\D/g, ""))) || 1)) } : y)))} /></View>
                </View>
                <Text variant="caption" color="muted">{it.sharedBy.length ? "Shared by" : "Shared by everyone. Tap names to pick."}</Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {members.map((m) => (
                    <Chip key={m} size="sm" selected={it.sharedBy.includes(m)} onPress={() => setItems((x) => x.map((y) => (y.id === it.id ? { ...y, sharedBy: y.sharedBy.includes(m) ? y.sharedBy.filter((z) => z !== m) : [...y.sharedBy, m] } : y)))}>{names[m] ?? "Friend"}</Chip>
                  ))}
                </View>
                {items.length > 1 ? <Button size="xs" variant="ghost" onPress={() => setItems((x) => x.filter((y) => y.id !== it.id))}>Remove</Button> : null}
              </View>
            ))}
            <Button size="sm" variant="secondary" icon="plus" onPress={() => setItems((x) => [...x, newItem()])} testID="add-item">Add an item</Button>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><TextField label="Service charge (KSh)" value={service} onChangeText={setService} keyboardType="decimal-pad" testID="service-charge" /></View>
              <View style={{ flex: 1 }}><TextField label="VAT (KSh)" value={vat} onChangeText={setVat} keyboardType="decimal-pad" testID="vat" /></View>
            </View>
            <Text variant="caption" color="muted">Fill these in only if they are not already in the prices. Each person pays them in proportion to what they had.</Text>
          </View>
        )}

        <SectionLabel>Tip</SectionLabel>
        <View style={{ flexDirection: "row", gap: 8 }} aria-label="Tip">
          {TIP_CHOICES.map((t) => <Chip key={t} selected={tip === t} onPress={() => setTip(t)}>{t === 0 ? "No tip" : `${t}%`}</Chip>)}
        </View>

        <SectionLabel>{`Who's in the split · ${members.length}`}</SectionLabel>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {candidates.map((p) => <Chip key={p.id} selected={members.includes(p.id)} onPress={() => toggle(p.id)}>{p.name}</Chip>)}
        </View>
        {loaded.kind === "error" ? (
          <View style={{ marginTop: 8, gap: 8 }} testID="guests-error">
            <Notice tone="warning">{`Guests who joined by the link didn't load, so they aren't listed. ${loaded.message} Reload this screen to add them.`}</Notice>
            <Button size="sm" variant="secondary" onPress={() => void retryGuests()} testID="reload-guests">Reload</Button>
          </View>
        ) : null}
        {leftOut ? <View style={{ marginTop: 8 }} testID="guests-left-out"><Notice tone="warning">{leftOut}</Notice></View> : null}
        {removedNames.length ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{`${removedNames.join(", ")} ${removedNames.length === 1 ? "isn't" : "aren't"} in the split.`}</Text> : null}

        <SectionLabel>Who pays what</SectionLabel>
        {rows.length ? (
          <View testID="split-lines">
            {rows.map((l) => (
              <View key={l.memberId} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <Text variant="label" style={{ flex: 1 }}>{l.memberId === paidBy ? `${names[l.memberId]} (paid the bill)` : names[l.memberId] ?? "Friend"}</Text>
                {mode === "custom" && l.memberId !== paidBy ? (
                  <View style={{ width: 120 }}>
                    <TextField label={`Fixed amount for ${names[l.memberId]}`} hideLabel value={fixed[l.memberId] ?? ""} placeholder={l.share === null ? "Amount" : String(l.share)} keyboardType="number-pad"
                      onChangeText={(t) => setFixed((f) => ({ ...f, [l.memberId]: t }))} testID={`fixed-${l.memberId}`} />
                  </View>
                ) : null}
                {l.share !== null ? <Text variant="label" testID={`line-${l.memberId}`}>{formatKsh(l.share)}</Text> : null}
              </View>
            ))}
            {answer.ok ? (
              <Text variant="caption" color="muted" style={{ marginTop: 8 }} testID="split-total">
                {`Total ${formatKsh(answer.result.totalShillings)}${answer.result.tipShillings ? `, including a ${formatKsh(answer.result.tipShillings)} tip` : ""}. Rounded up to whole shillings, so the bill is never short.`}
              </Text>
            ) : null}
            {mode === "custom" ? <Text variant="caption" color="muted">Leave an amount blank and that person shares what's left evenly.</Text> : null}
            {!iPaid && myLine ? (
              <Card style={{ padding: 16, marginTop: 14 }}>
                <View style={{ alignItems: "center", gap: 4 }} testID="my-share">
                  <Text variant="caption" color="muted">{`You pay ${names[paidBy]}`}</Text>
                  <Text variant="title-1" heading>{formatKsh(myLine.due)}</Text>
                </View>
              </Card>
            ) : null}
          </View>
        ) : null}
        {answer.ok ? null : <Text variant="body" color={answer.empty ? "muted" : "error"} style={rows.length ? { marginTop: 12 } : undefined} testID="split-problem">{answer.message}</Text>}

        {iPaid ? (
          <>
            <SectionLabel>Where to send it</SectionLabel>
            <TextField label="Your M-Pesa number" value={number} keyboardType="phone-pad" placeholder="0712 345 678" outline error={numberErr ?? undefined}
              onChangeText={(t) => { setNumber(t); setNumberErr(null); }} testID="pay-number" />
            <View style={{ marginTop: 8 }}>
              <Toggle checked={showNumber} onChange={setShowNumber} label="Post this number in the plan chat"
                description={`Everyone in the plan can see it there, with each person's amount, so they can send it to you.${guestsIn ? " Guests in the split see it on the plan link." : ""}`} />
            </View>
          </>
        ) : null}
        {err ? <View style={{ marginTop: 12 }} testID="setup-error"><Notice tone="error">{err}</Notice></View> : null}
      </Appear>

      <Sheet open={confirm} title="Before you share" onClose={() => setConfirm(false)}>
        {answer.ok && payTo ? (
          <View style={{ gap: 10 }} testID="confirm-split">
            {answer.result.lines.filter((l) => l.memberId !== paidBy).map((l) => (
              <View key={l.memberId} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text variant="body">{names[l.memberId] ?? "Friend"}</Text>
                <Text variant="label">{formatKsh(l.due)}</Text>
              </View>
            ))}
            <View style={{ height: 1, backgroundColor: c.line }} />
            <Text variant="body" color="text-2">
              {`They send it to you on M-Pesa: ${formatPhone(payTo.number)}. We post the amounts and this number in the plan chat.${guestsIn ? " Guests don't see the chat: send them the plan link, where they see their amount and this number." : ""} Each person taps "I've paid" and you confirm when it arrives. Plansy never touches the money.`}
            </Text>
            <Button full loading={busy} onPress={() => void share()} testID="share-split">Share in the plan chat</Button>
            <Button full variant="ghost" onPress={() => setConfirm(false)}>Not yet</Button>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );

  function messageFor_(made: SquareUp): string {
    return splitMessage({
      venue: made.venue,
      collector: made.collectorName,
      payTo: formatPhone(made.payTo.number),
      lines: made.result.lines.map((l) => ({ name: made.names[l.memberId] ?? "Friend", amount: l.due, collector: l.memberId === made.collectorId })),
      total: made.result.totalShillings,
    });
  }
}

// The collector's view ---------------------------------------------------------------------------

function useAct(card: NightCard, su: SquareUp) {
  const { squareUps } = useNightPorts();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // One action at a time: a double tap must not send a third reminder or apply a change twice.
  const running = useRef(false);
  const act = async (memberId: string, action: ShareAction, seen?: SeenShare): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(`${memberId}:${action}`);
    setErr(null);
    try {
      await squareUps.act(su.planId, card.myId, memberId, action, seen);
      return true;
    } catch (e) {
      setErr(e instanceof SquareUpRefused ? e.message : messageFor(e));
      // The split moved on without us: show it as it is now.
      if (e instanceof ApiCallError && (e.status === 404 || e.status === 409)) void squareUps.get(su.planId, card.myId).catch(() => undefined);
      return false;
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  return { act, busy, err, clearErr: () => setErr(null) };
}

function payToText(p: PayTo): string {
  return p.number ? formatPhone(p.number) : "their M-Pesa";
}

function Collector({ card, n, su, sub, onBack }: { card: NightCard; n: ReturnType<typeof useNight>; su: SquareUp; sub: string; onBack: () => void }) {
  const c = useTheme().colors;
  const { squareUps, device, now } = useNightPorts();
  const { act, busy, err } = useAct(card, su);
  const [row, setRow] = useState<string | null>(null);
  const [restart, setRestart] = useState(false);
  const [restartErr, setRestartErr] = useState<string | null>(null);
  const [waiving, setWaiving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postErr, setPostErr] = useState<string | null>(null);
  const api = useApi();
  const postAgain = async () => {
    setPosting(true);
    setPostErr(null);
    const ok = await api.call("postMessage", { params: { planId: su.planId }, body: { body: splitMessage({
      venue: su.venue, collector: su.collectorName, payTo: payToText(su.payTo), total: su.result.totalShillings,
      lines: su.shares.map((s) => ({ name: su.names[s.memberId] ?? "Friend", amount: s.state === "owed" || s.state === "marked_paid" ? s.amount : 0, collector: s.memberId === su.collectorId })),
    }) } }).then(() => true).catch(() => false);
    if (ok) await squareUps.notePosted(su.planId, card.myId).catch(() => undefined);
    else setPostErr("Still couldn't reach Plansy. Try again in a moment, or share it on WhatsApp.");
    setPosting(false);
  };
  const owed = outstanding(su);
  // A split kept on this phone carries no `settled`: every share paid or let off says the same.
  const done = su.settled === true || su.shares.every((s) => s.state === "confirmed" || s.state === "waived");
  const leftOpen = su.settled ? null : leftNote(su.shares.map((s) => ({ left: su.leftIds?.includes(s.memberId) === true, state: s.state, due: s.amount })));
  const people = su.result.lines.length;
  const selected = su.shares.find((s) => s.memberId === row) ?? null;
  const name = (id: string) => (id === card.myId ? "You" : su.names[id] ?? "Friend");

  const remind = async (memberId: string) => {
    const share = su.shares.find((s) => s.memberId === memberId);
    if (!share || !su.payTo.number) return;
    if (await act(memberId, "remind")) {
      // From the collector's own WhatsApp: Plansy has no one's number.
      await device.open(whatsappShareUrl(reminderMessage({ name: su.names[memberId] ?? "", amount: share.amount, collector: su.collectorName, payTo: payToText(su.payTo), venue: su.venue })));
    }
  };

  return (
    <Screen testID="square-up">
      <PlanHeader title="Square up" sub={sub} onBack={onBack} />
      <SavedCopyNotice n={n} now={now()} />
      <Appear>
        <View style={{ alignItems: "center", gap: 4, marginTop: 8 }} testID="collector-head">
          <Text variant="caption" color="muted">{owed > 0 ? "You're still owed" : "All squared up"}</Text>
          <Text variant="display" heading testID="owed">{owed > 0 ? formatKsh(owed) : "Done"}</Text>
          <Text variant="caption" color="muted" style={{ textAlign: "center" }}>{modeLine(su.result, people).replace("Your share of", "Bill").replace("What you had of", "Bill")}</Text>
        </View>

        <SectionLabel>Who pays what</SectionLabel>
        {leftOpen ? <View style={{ marginBottom: 8 }} testID="left-note"><Notice tone="warning">{leftOpen}</Notice></View> : null}
        <View testID="shares">
          {su.shares.map((s) => {
            const isCollector = s.memberId === su.collectorId;
            const line = shareLine(s, { collector: isCollector, me: s.memberId === card.myId, collectorName: "you", paidIn: su.paidIn?.[s.memberId] });
            const tappable = !isCollector && s.state !== "confirmed" && s.state !== "waived" && !su.settled;
            const body = (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{`${name(s.memberId)}${su.guestIds?.includes(s.memberId) ? " (guest)" : ""}`}</Text>
                  <Text variant="caption" color={line.tone === "success" ? "success" : line.tone === "warning" ? "warning" : "muted"}>
                    {`${line.text}${s.state === "owed" && s.remindersSent ? ` · reminded ${s.remindersSent} of ${MAX_REMINDERS}` : ""}`}
                  </Text>
                </View>
                <Text variant="label">{formatKsh(s.amount)}</Text>
                {tappable ? <Icon name="caret-right" size={16} color={c["text-muted"]} /> : null}
              </View>
            );
            return tappable ? (
              <Pressable key={s.memberId} feedback="row" role="button" aria-label={`${name(s.memberId)}, ${formatKsh(s.amount)}, ${line.text}`} onPress={() => setRow(s.memberId)} testID={`share-${s.memberId}`}>{body}</Pressable>
            ) : (
              <View key={s.memberId} testID={`share-${s.memberId}`}>{body}</View>
            );
          })}
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{done ? "Everyone is squared up." : `Pay to: ${payToText(su.payTo)}. Tap a name when their money arrives.`}</Text>
        {su.postedAt === null ? (
          <View style={{ marginTop: 10, gap: 8 }} testID="not-posted">
            <Notice tone="warning">Your crew hasn't seen the split yet: it didn't reach the plan chat. Post it again, or share it on WhatsApp.</Notice>
            {postErr ? <Notice tone="error">{postErr}</Notice> : null}
            <Button variant="secondary" size="sm" loading={posting} onPress={() => void postAgain()} testID="post-again">Post in the plan chat</Button>
          </View>
        ) : done ? null : !squareUps.live ? (
          <Text variant="caption" color="muted" style={{ marginTop: 4 }} testID="this-phone">Kept on this phone. Your crew sees the split in the plan chat; mark each payment here as it arrives.</Text>
        ) : (
          <Text variant="caption" color="muted" style={{ marginTop: 4 }} testID="ticks-note">{"When someone taps \"I've paid\", it shows here. Tap their name once the money is in your M-Pesa."}</Text>
        )}
        {err ? <View style={{ marginTop: 10 }}><Notice tone="error">{err}</Notice></View> : null}

        <View style={{ gap: 8, marginTop: 18 }}>
          <Button variant="secondary" icon="whatsapp-logo" onPress={() => void device.open(whatsappShareUrl(splitMessage({
            venue: su.venue, collector: su.collectorName, payTo: payToText(su.payTo), total: su.result.totalShillings,
            lines: su.shares.map((s) => ({ name: su.names[s.memberId] ?? "Friend", amount: s.state === "owed" || s.state === "marked_paid" ? s.amount : 0, collector: s.memberId === su.collectorId })),
          })))} testID="share-again">Share on WhatsApp</Button>
          {!anyonePaid(su) && !su.settled ? <Button variant="ghost" onPress={() => setRestart(true)} testID="start-over">Start over</Button> : null}
        </View>
      </Appear>

      <Sheet open={!!selected} title={selected ? `${name(selected.memberId)} · ${formatKsh(selected.amount)}` : ""} onClose={() => { setRow(null); setWaiving(false); }}>
        {selected ? (
          <View style={{ gap: 10 }} testID="share-actions">
            <Text variant="body" color="text-2">
              {selected.state !== "marked_paid" ? "Check your M-Pesa messages for this payment."
                : su.paidIn?.[selected.memberId] === "cash" ? `${name(selected.memberId)} says they paid you in cash.` : `${name(selected.memberId)} says they've sent it. Check your M-Pesa messages first.`}
            </Text>
            <Button full loading={busy === `${selected.memberId}:confirm`} onPress={() => void act(selected.memberId, "confirm").then((ok) => ok && setRow(null))} testID="confirm-received">{`Got ${formatKsh(selected.amount)}`}</Button>
            <Button full variant="secondary" loading={busy === `${selected.memberId}:paid_cash`} onPress={() => void act(selected.memberId, "paid_cash").then((ok) => ok && setRow(null))} testID="got-cash">Paid me in cash</Button>
            {selected.state === "marked_paid" ? (
              <Button full variant="secondary" onPress={() => void act(selected.memberId, "not_received").then((ok) => ok && setRow(null))} testID="not-received">It hasn't arrived</Button>
            ) : null}
            {selected.state === "owed" && !su.guestIds?.includes(selected.memberId) && !su.leftIds?.includes(selected.memberId) ? (
              <Button full variant="secondary" icon="whatsapp-logo" disabled={!canRemind(selected)} onPress={() => void remind(selected.memberId).then(() => setRow(null))} testID="remind">
                {canRemind(selected) ? `Send a reminder (${MAX_REMINDERS - selected.remindersSent} left)` : "Two reminders sent"}
              </Button>
            ) : null}
            {waiving ? (
              <View style={{ gap: 8 }} testID="waive-confirm">
                <Text variant="body">{`Let ${name(selected.memberId)} off ${formatKsh(selected.amount)}? This can't be undone.`}</Text>
                <Button full variant="danger" onPress={() => void act(selected.memberId, "waive").then((ok) => ok && (setRow(null), setWaiving(false)))} testID="waive-yes">Let them off</Button>
              </View>
            ) : (
              <Button full variant="ghost" onPress={() => setWaiving(true)} testID="waive">Let them off</Button>
            )}
            <Text variant="caption" color="muted">Marking money as received can't be undone, so check M-Pesa first.</Text>
          </View>
        ) : null}
      </Sheet>

      <Sheet open={restart} title="Start over?" onClose={() => setRestart(false)}>
        <View style={{ gap: 10 }}>
          <Text variant="body" color="text-2">This clears the split for everyone in the plan. Tell your crew in the plan chat if you share a new one.</Text>
          {restartErr ? <Notice tone="error">{restartErr}</Notice> : null}
          <Button full variant="danger" onPress={() => void squareUps.discard(su.planId, card.myId).then(() => setRestart(false)).catch((e: unknown) => setRestartErr(e instanceof Error ? e.message : "That didn't work."))} testID="start-over-confirm">Start over</Button>
          <Button full variant="ghost" onPress={() => setRestart(false)}>Keep it</Button>
        </View>
      </Sheet>
    </Screen>
  );
}

// The person who paid is gone --------------------------------------------------------------------

/** pf37a: they left the plan or deleted their account before everyone had paid. Read only; anyone here can start a new one. */
function PayerGone({ card, n, su, sub, onBack, onStartNew }: { card: NightCard; n: ReturnType<typeof useNight>; su: SquareUp; sub: string; onBack: () => void; onStartNew: () => void }) {
  const c = useTheme().colors;
  const { now } = useNightPorts();
  const mine = su.shares.find((s) => s.memberId === card.myId);
  return (
    <Screen testID="square-up">
      <PlanHeader title="Square up" sub={sub} onBack={onBack} />
      <SavedCopyNotice n={n} now={now()} />
      <Appear>
        <View testID="payer-gone">
          <Notice tone="warning">The person who paid this bill left the plan or deleted their account. You can still read it here, but nobody can pay or confirm on it any more.</Notice>
        </View>
        <SectionLabel>Who pays what</SectionLabel>
        <View testID="shares">
          {su.shares.map((s) => (
            <View key={s.memberId} testID={`share-${s.memberId}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <View style={{ flex: 1 }}>
                <Text variant="label">{`${s.memberId === card.myId ? "You" : su.names[s.memberId] ?? "A former member"}${su.guestIds?.includes(s.memberId) ? " (guest)" : ""}`}</Text>
                <Text variant="caption" color="muted">{closedLine(s, su.paidIn?.[s.memberId])}</Text>
              </View>
              <Text variant="label">{formatKsh(s.amount)}</Text>
            </View>
          ))}
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{`Bill ${formatKsh(su.result.totalShillings)}${su.result.tipShillings ? `, with a ${formatKsh(su.result.tipShillings)} tip` : ""}`}</Text>
        <View style={{ gap: 8, marginTop: 18 }}>
          {mine ? <Text variant="label" testID="my-part">{`Your part: ${formatKsh(mine.amount)}. ${closedLine(mine, su.paidIn?.[card.myId])}.`}</Text> : null}
          <Text variant="body" color="text-2">If money is still owed, start a new one. It asks everyone in it to pay again, so check here who has already paid.</Text>
          {su.guestIds?.length && !card.people.find((x) => x.me)?.organiser ? <Text variant="body" color="text-2" testID="guests-organiser-only">Only the organiser can include guests who came by the link. Ask them to start the new one.</Text> : null}
          <Button full onPress={onStartNew} testID="start-new">Start a new one</Button>
        </View>
      </Appear>
    </Screen>
  );
}

// A payer's view ---------------------------------------------------------------------------------

function Payer({ card, n, su, sub, onBack, asking }: { card: NightCard; n: ReturnType<typeof useNight>; su: SquareUp; sub: string; onBack: () => void; asking: Asking }) {
  const c = useTheme().colors;
  const { now } = useNightPorts();
  const mine = su.shares.find((s) => s.memberId === card.myId);
  const name = (id: string) => (id === card.myId ? "You" : su.names[id] ?? "Friend");
  return (
    <Screen testID="square-up">
      <PlanHeader title="Square up" sub={sub} onBack={onBack} />
      <SavedCopyNotice n={n} now={now()} />
      <Appear>
        {mine ? <PayBox card={card} su={su} asking={asking} /> : asking.changed ? <Notice tone="error">{asking.changed}</Notice> : <Notice tone="plain">{`You're not in this split. ${su.collectorName} left you out, so there's nothing to pay.`}</Notice>}
        <SectionLabel>Who pays what</SectionLabel>
        <View testID="shares">
          {su.shares.map((s) => {
            const line = shareLine(s, { collector: paidTheBill(s.memberId, su.collectorId) && su.payTo.kind === "mpesa", me: false, collectorName: su.collectorName, paidIn: su.paidIn?.[s.memberId] });
            return (
              <View key={s.memberId} testID={`share-${s.memberId}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.line }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label">{`${name(s.memberId)}${su.guestIds?.includes(s.memberId) ? " (guest)" : ""}`}</Text>
                  <Text variant="caption" color={line.tone === "success" ? "success" : line.tone === "warning" ? "warning" : "muted"}>{line.text}</Text>
                </View>
                <Text variant="label">{formatKsh(s.amount)}</Text>
              </View>
            );
          })}
        </View>
        <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{modeLine(su.result, su.result.lines.length).replace("Your share of", "Bill").replace("What you had of", "Bill")}</Text>
      </Appear>
    </Screen>
  );
}

/**
 * How the payer said they paid, when the same amount is back to owed: only the collector's "It hasn't arrived" does
 * that. The server keeps no record of it, so the phone that said "I've paid" remembers that it did.
 */
function useRefused(myId: string, su: SquareUp, mine: SquareUp["shares"][number] | undefined): "mpesa" | "cash" | null {
  const { kv } = useShell();
  const [refused, setRefused] = useState<"mpesa" | "cash" | null>(null);
  const state = mine?.state;
  const due = mine?.amount;
  const how = su.paidIn?.[myId] === "cash" ? "cash" : "mpesa";
  useEffect(() => {
    let live = true;
    setRefused(null);
    const key = nightKeys.squareUpSent(myId, su.planId);
    if (state === "marked_paid") {
      void keepForPlan(kv, myId, su.planId, key, JSON.stringify({ id: su.id, due, how })).catch(() => undefined);
    } else if (state === "owed") {
      void kv.get(key).then((raw) => {
        const said = JSON.parse(raw ?? "null") as { id?: string; due?: number; how?: string } | null;
        if (live && said && said.id === su.id && said.due === due) setRefused(said.how === "cash" ? "cash" : "mpesa");
      }).catch(() => undefined);
    }
    return () => { live = false; };
  }, [kv, myId, su.planId, su.id, state, due, how]);
  return refused;
}

/** The payer's own amount, who gets it and what happens next, before any tap. */
function PayBox({ card, su, asking }: { card: NightCard; su: SquareUp; asking: Asking }) {
  const { device } = useNightPorts();
  const { asked, setAsked, changed } = asking;
  const { act, busy, err: failed, clearErr } = useAct(card, su);
  const err = changed ?? failed;
  const sure = changed ? null : asked?.how ?? null;
  const [copied, setCopied] = useState<"number" | "amount" | null>(null);
  const mine = su.shares.find((s) => s.memberId === card.myId);
  const refused = useRefused(card.myId, su, mine);
  if (!mine) return null;
  const amount = formatKsh(mine.amount);
  const ask = (how: Asked["how"]) => {
    clearErr();
    setAsked({ how, seen: { squareUpId: su.id, due: mine.amount } });
  };

  /** Copy where the phone allows it; otherwise the share sheet, which has Copy on every phone. */
  const copy = async (what: "number" | "amount") => {
    // M-Pesa's Send money takes the local form for the number ("0000123456") and plain digits for the amount.
    const text = what === "number" ? (su.payTo.number.startsWith("+254") ? `0${su.payTo.number.slice(4)}` : su.payTo.number) : String(mine.amount);
    if (await device.copy(text)) setCopied(what);
    else await device.share(text, what === "number" ? "M-Pesa number" : "Amount");
  };

  const cash = sure === "paid_cash";
  const markPaid = async () => {
    // One call per tap: the collector sees the tick the next time their screen reads the Square up.
    if (asked && sure && (await act(card.myId, sure, asked.seen))) setAsked(null);
  };

  const head = mine.amount <= 0 && mine.state !== "waived" ? { over: "Nothing to pay", big: formatKsh(0), line: "Your part is already covered." }
    : mine.state === "confirmed" ? { over: "All squared up", big: "Paid", line: `${su.collectorName} confirmed your ${amount}.` }
    : mine.state === "waived" ? { over: `${su.collectorName} let you off`, big: "Nothing to pay", line: "No need to send anything." }
    : mine.state === "marked_paid" ? { over: `Waiting for ${su.collectorName}`, big: amount, line: su.paidIn?.[card.myId] === "cash" ? `You said you paid in cash. ${su.collectorName} confirms it.` : `You said you've sent it. ${su.collectorName} confirms when it arrives.` }
    : { over: `You pay ${su.collectorName}`, big: amount, line: modeLine(su.result, su.result.lines.length) };

  return (
    <View testID="pay-box" style={{ gap: 12 }}>
      <View style={{ alignItems: "center", gap: 4, marginTop: 8 }}>
        <Text variant="caption" color="muted" testID="pay-over">{head.over}</Text>
        <Text variant="display" heading testID="pay-amount">{head.big}</Text>
        <Text variant="caption" color="muted" style={{ textAlign: "center" }}>{head.line}</Text>
      </View>
      {refused ? (
        <View testID="not-arrived">
          <Notice tone="warning">{`${su.collectorName} says it hasn't arrived. ${refused === "cash" ? "Check with them before you pay again." : "Check your M-Pesa message before you send it again."}`}</Notice>
        </View>
      ) : null}
      {mine.state === "owed" && mine.amount > 0 && su.payTo.number ? (
        <Card style={{ padding: 16 }}>
          <View style={{ gap: 8 }} testID="pay-organiser">
            <Text variant="label">{`Send ${amount} to ${su.collectorName}`}</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text variant="title-3" testID="pay-to-number" style={{ flex: 1 }}>{formatPhone(su.payTo.number)}</Text>
              <Button size="sm" variant="secondary" onPress={() => void copy("number")} testID="copy-number">{copied === "number" ? "Copied" : "Copy number"}</Button>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Text variant="title-3" testID="pay-to-amount" style={{ flex: 1 }}>{amount}</Text>
              <Button size="sm" variant="secondary" onPress={() => void copy("amount")} testID="copy-amount">{copied === "amount" ? "Copied" : "Copy amount"}</Button>
            </View>
            <Text variant="caption" color="muted">In M-Pesa: Send money, this number, {amount}. Then come back and tap below. {su.collectorName} confirms when it arrives. Plansy never touches the money and never asks for your PIN.</Text>
            <Button full onPress={() => ask("mark_paid")} testID="ive-paid">{`I've paid ${amount}`}</Button>
            <Button full variant="ghost" onPress={() => ask("paid_cash")} testID="paid-cash">I paid in cash</Button>
          </View>
        </Card>
      ) : null}
      {err ? <Notice tone="error">{err}</Notice> : null}

      <Sheet open={sure !== null} title={cash ? `Paid ${amount} in cash?` : `Sent ${amount}?`} onClose={() => setAsked(null)}>
        <View style={{ gap: 10 }} testID="confirm-paid">
          <Text variant="body" color="text-2">{cash ? `Only tap this after you have handed ${su.collectorName} ${amount} in cash. They'll see it and confirm.` : `Only tap this after M-Pesa confirms you sent ${amount} to ${su.collectorName}. They'll see it and confirm when it arrives.`}</Text>
          {err ? <Notice tone="error">{err}</Notice> : null}
          <Button full loading={busy === `${card.myId}:${sure}`} onPress={() => void markPaid()} testID="ive-paid-confirm">{err ? "Try again" : cash ? "Yes, I paid in cash" : "Yes, I've sent it"}</Button>
          <Button full variant="ghost" onPress={() => setAsked(null)}>Not yet</Button>
        </View>
      </Sheet>
    </View>
  );
}
