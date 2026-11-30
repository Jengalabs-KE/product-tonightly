/**
 * Square up (docs/product/11 screen 34; prototype "Square up"). A calculator at launch (founder
 * decision 3, plan/03 9.2): the person who paid the bill splits it (even, by item or custom, with a
 * tip), shares each person's amount and their own M-Pesa number, and confirms as money arrives.
 * Each payer sends it from their own M-Pesa and taps "I've paid". Plansy never holds the money.
 *
 * Money screens show the amount, who gets it and what happens next before any tap, with no jokes,
 * no bounce and no confetti (DESIGN-NOTES principle 4). The STK Push screens (V1) show only when
 * the flag is on and the venue has a partner till.
 */
import { Button, Card, Chip, Icon, Notice, SegmentedControl, Sheet, Text, TextField, Toggle, formatClock, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi } from "@/src/shell/Shell";
import { formatPhone, normalisePhone } from "@/src/shell/phone";
import { whatsappShareUrl } from "../../plan/logic/invite";
import { dayText } from "../../plan/logic/time";
import type { NightCard } from "../logic/card";
import {
  MAX_REMINDERS,
  TIP_CHOICES,
  canRemind,
  computeSplit,
  formatKsh,
  maskPhone,
  modeLine,
  reminderMessage,
  shareLine,
  splitMessage,
  type DraftItem,
  type SplitDraft,
  type SplitMode,
  type TipPercent,
} from "../logic/split";
import { useNightPorts, useSquareUp } from "../data/ports";
import { SquareUpRefused, anyonePaid, outstanding, type PayTo, type ShareAction, type SquareUp } from "../data/squareUp";
import { CHECK_PHONE_SECONDS, waitingWords, type PaySheet, type StkStatus } from "../data/stk";
import { useNight } from "../data/useNight";
import { NightFrame, PlanHeader, SavedCopyNotice, SectionLabel, useBack } from "../ui/parts";

export function SquareUpScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>();
  const { now } = useNightPorts();
  const n = useNight(planId, { now });
  return (
    <NightFrame n={n} back={`/plan/${planId}/directions`} title="Square up" testID="square-up">
      {(card) => <SquareUpView card={card} n={n} />}
    </NightFrame>
  );
}

function SquareUpView({ card, n }: { card: NightCard; n: ReturnType<typeof useNight> }) {
  const { su } = useSquareUp(card.planId, card.myId);
  const { now } = useNightPorts();
  const goBack = useBack(`/plan/${card.planId}/directions`);
  const sub = [card.venue?.name, card.title].filter(Boolean).join(" · ");
  return (
    <>
      {su === undefined ? (
        <Screen testID="square-up">
          <PlanHeader title="Square up" sub={sub} onBack={goBack} />
          <View style={{ paddingTop: 60, alignItems: "center" }} accessible aria-label="Loading"><ActivityIndicator /></View>
        </Screen>
      ) : su === null ? (
        <Setup card={card} n={n} sub={sub} onBack={goBack} now={now()} />
      ) : su.collectorId === card.myId ? (
        <Collector card={card} n={n} su={su} sub={sub} onBack={goBack} />
      ) : (
        <Payer card={card} n={n} su={su} sub={sub} onBack={goBack} />
      )}
    </>
  );
}

// Setup: the calculator --------------------------------------------------------------------------

let itemSeq = 0;
const newItem = (): DraftItem => ({ id: `i${++itemSeq}`, label: "", price: "", quantity: 1, sharedBy: [] });

function Setup({ card, n, sub, onBack, now }: { card: NightCard; n: ReturnType<typeof useNight>; sub: string; onBack: () => void; now: number }) {
  const c = useTheme().colors;
  const api = useApi();
  const analytics = useAnalytics();
  const { squareUps, stk, venueTill } = useNightPorts();
  const names = useMemo(() => Object.fromEntries(card.people.map((p) => [p.id, p.me ? "You" : p.name])), [card.people]);
  const realNames = useMemo(() => Object.fromEntries(card.people.map((p) => [p.id, p.name])), [card.people]);
  const candidates = card.people.filter((p) => p.state === "in" || p.state === "maybe" || p.me);
  const [paidBy, setPaidBy] = useState<string>(card.myId);
  const [chosen, setChosen] = useState<string[]>(() => candidates.filter((p) => p.state === "in" || p.me).map((p) => p.id));
  const [mode, setMode] = useState<SplitMode>("even");
  const [total, setTotal] = useState("");
  const [tip, setTip] = useState<TipPercent>(0);
  const [fixed, setFixed] = useState<Record<string, string>>({});
  const [items, setItems] = useState<DraftItem[]>(() => [newItem()]);
  const [number, setNumber] = useState("");
  const [numberErr, setNumberErr] = useState<string | null>(null);
  const [showNumber, setShowNumber] = useState(false);
  const [payKind, setPayKind] = useState<"mpesa" | "till">("mpesa");
  const [till, setTill] = useState<{ registeredName: string; till: string } | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const sharing = useRef(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!stk || !card.venue?.placeId) return;
    let live = true;
    void venueTill(card.venue.placeId).then((t) => live && setTill(t)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [stk, venueTill, card.venue?.placeId]);

  const iPaid = paidBy === card.myId;
  // The person who paid comes first (B23: rounding ties go to the earliest).
  const members = [paidBy, ...chosen.filter((m) => m !== paidBy)].filter((m) => chosen.includes(m) || m === paidBy);
  // The person who paid has no fixed-amount field (they share what is left), so an amount typed for
  // them while someone else was picked as the payer never counts unseen.
  const fixedShown = useMemo(() => Object.fromEntries(Object.entries(fixed).filter(([m]) => m !== paidBy)), [fixed, paidBy]);
  const draft: SplitDraft = { mode, total, tip, members, fixed: fixedShown, items };
  const answer = computeSplit(draft);
  const myLine = answer.ok ? answer.result.lines.find((l) => l.memberId === card.myId) : undefined;
  const payTo: PayTo | null = payKind === "till" && till ? { kind: "till", ...till } : (() => {
    const e = normalisePhone(number);
    return e ? { kind: "mpesa", number: e } : null;
  })();
  const removedNames = candidates.filter((p) => !members.includes(p.id)).map((p) => (p.me ? "You" : p.name));

  const toggle = (id: string) => {
    if (id === paidBy) return;
    setChosen((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  };

  const review = () => {
    setErr(null);
    if (!answer.ok) return setErr(answer.message);
    if (payKind === "mpesa") {
      if (!normalisePhone(number)) return setNumberErr("Type the M-Pesa number to pay, like 0712 345 678.");
      if (!showNumber) return setErr("Turn on \"Post this number in the plan chat\" so the crew can pay you.");
    }
    setConfirm(true);
  };

  const share = async () => {
    // One Square up and one chat post per tap, even on a double tap before the button greys out.
    if (!answer.ok || !payTo || sharing.current) return;
    sharing.current = true;
    setBusy(true);
    setErr(null);
    try {
      const made = await squareUps.create(card.planId, card.myId, card.people.map((p) => p.id), {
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

      <SectionLabel first>{payKind === "till" ? "Who's sharing the split?" : "Who paid the bill?"}</SectionLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} aria-label="Who paid the bill">
        {candidates.map((p) => (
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
          <Text variant="caption" color="muted">Service charge or VAT not in the prices? Add it as an item shared by everyone.</Text>
        </View>
      )}

      <SectionLabel>Tip</SectionLabel>
      <View style={{ flexDirection: "row", gap: 8 }} aria-label="Tip">
        {TIP_CHOICES.map((t) => <Chip key={t} selected={tip === t} onPress={() => setTip(t)}>{t === 0 ? "No tip" : `${t}%`}</Chip>)}
      </View>

      <SectionLabel>{`Who's in the split · ${members.length}`}</SectionLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {candidates.map((p) => <Chip key={p.id} selected={members.includes(p.id)} onPress={() => toggle(p.id)}>{p.me ? "You" : p.name}</Chip>)}
      </View>
      {removedNames.length ? <Text variant="caption" color="muted" style={{ marginTop: 6 }}>{`${removedNames.join(", ")} ${removedNames.length === 1 ? "isn't" : "aren't"} in the split.`}</Text> : null}

      <SectionLabel>Who pays what</SectionLabel>
      {answer.ok ? (
        <View testID="split-lines">
          {answer.result.lines.map((l) => (
            <View key={l.memberId} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <Text variant="label" style={{ flex: 1 }}>{l.memberId === paidBy ? `${names[l.memberId]} (paid the bill)` : names[l.memberId] ?? "Friend"}</Text>
              {mode === "custom" && l.memberId !== paidBy ? (
                <View style={{ width: 120 }}>
                  <TextField label={`Fixed amount for ${names[l.memberId]}`} hideLabel value={fixed[l.memberId] ?? ""} placeholder={String(l.share)} keyboardType="number-pad"
                    onChangeText={(t) => setFixed((f) => ({ ...f, [l.memberId]: t }))} testID={`fixed-${l.memberId}`} />
                </View>
              ) : null}
              <Text variant="label" testID={`line-${l.memberId}`}>{formatKsh(l.share)}</Text>
            </View>
          ))}
          <Text variant="caption" color="muted" style={{ marginTop: 8 }} testID="split-total">
            {`Total ${formatKsh(answer.result.totalShillings)}${answer.result.tipShillings ? `, including a ${formatKsh(answer.result.tipShillings)} tip` : ""}. Rounded up to whole shillings, so the bill is never short.`}
          </Text>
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
      ) : (
        <Text variant="body" color={answer.empty ? "muted" : "error"} testID="split-problem">{answer.message}</Text>
      )}

      {iPaid ? (
        <>
          {stk && till ? (
            <>
              <SectionLabel>How does everyone pay?</SectionLabel>
              <SegmentedControl label="How does everyone pay" value={payKind} onChange={(v) => setPayKind(v as "mpesa" | "till")}
                options={[{ value: "mpesa", label: "Pay me back" }, { value: "till", label: `Pay ${card.venue?.name ?? "the venue"}` }]} />
            </>
          ) : null}
          {payKind === "mpesa" ? (
            <>
              <SectionLabel>Where to send it</SectionLabel>
              <TextField label="Your M-Pesa number" value={number} keyboardType="phone-pad" placeholder="0712 345 678" outline error={numberErr ?? undefined}
                onChangeText={(t) => { setNumber(t); setNumberErr(null); }} testID="pay-number" />
              <View style={{ marginTop: 8 }}>
                <Toggle checked={showNumber} onChange={setShowNumber} label="Post this number in the plan chat"
                  description="Everyone in the plan can see it there, with each person's amount, so they can send it to you." />
              </View>
            </>
          ) : (
            <Notice tone="plain">{`Each person pays their own part to ${till?.registeredName} (till ${till?.till}) with an M-Pesa prompt on their phone. Plansy never holds the money.`}</Notice>
          )}
        </>
      ) : null}
      {err ? <View style={{ marginTop: 12 }} testID="setup-error"><Notice tone="error">{err}</Notice></View> : null}

      <Sheet open={confirm} title="Before you share" onClose={() => setConfirm(false)}>
        {answer.ok && payTo ? (
          <View style={{ gap: 10 }} testID="confirm-split">
            {answer.result.lines.filter((l) => payTo.kind === "till" || l.memberId !== paidBy).map((l) => (
              <View key={l.memberId} style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text variant="body">{names[l.memberId] ?? "Friend"}</Text>
                <Text variant="label">{formatKsh(l.due)}</Text>
              </View>
            ))}
            <View style={{ height: 1, backgroundColor: c.line }} />
            <Text variant="body" color="text-2">
              {payTo.kind === "mpesa"
                ? `They send it to you on M-Pesa: ${formatPhone(payTo.number)}. We post the amounts and this number in the plan chat. Each person taps "I've paid" and you confirm when it arrives. Plansy never touches the money.`
                : `Each person gets an M-Pesa prompt to pay ${payTo.registeredName} (till ${payTo.till}). We post the amounts in the plan chat.`}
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
      payTo: made.payTo.kind === "mpesa" ? formatPhone(made.payTo.number) : `${made.payTo.registeredName} till ${made.payTo.till}`,
      lines: made.result.lines.map((l) => ({ name: realNames[l.memberId] ?? "Friend", amount: l.due, collector: made.payTo.kind === "mpesa" && l.memberId === made.collectorId })),
      total: made.result.totalShillings,
      till: made.payTo.kind === "till",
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
  const act = async (memberId: string, action: ShareAction): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(`${memberId}:${action}`);
    setErr(null);
    try {
      await squareUps.act(su.planId, card.myId, memberId, action);
      return true;
    } catch (e) {
      setErr(e instanceof SquareUpRefused ? e.message : messageFor(e));
      return false;
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  return { act, busy, err };
}

function payToText(p: PayTo): string {
  return p.kind === "mpesa" ? formatPhone(p.number) : `${p.registeredName}, till ${p.till}`;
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
      venue: su.venue, collector: su.collectorName, payTo: payToText(su.payTo), total: su.result.totalShillings, till: su.payTo.kind === "till",
      lines: su.shares.map((s) => ({ name: su.names[s.memberId] ?? "Friend", amount: s.state === "owed" || s.state === "marked_paid" ? s.amount : 0, collector: s.memberId === su.collectorId && su.payTo.kind === "mpesa" })),
    }) } }).then(() => true).catch(() => false);
    if (ok) await squareUps.notePosted(su.planId, card.myId).catch(() => undefined);
    else setPostErr("Still couldn't reach Plansy. Try again in a moment, or share it on WhatsApp.");
    setPosting(false);
  };
  const owed = outstanding(su);
  const people = su.result.lines.length;
  const selected = su.shares.find((s) => s.memberId === row) ?? null;
  const name = (id: string) => (id === card.myId ? "You" : su.names[id] ?? "Friend");
  const mine = su.shares.find((s) => s.memberId === card.myId);

  const remind = async (memberId: string) => {
    const share = su.shares.find((s) => s.memberId === memberId);
    if (!share || su.payTo.kind !== "mpesa") return;
    if (await act(memberId, "remind")) {
      // From the collector's own WhatsApp: Plansy has no one's number.
      await device.open(whatsappShareUrl(reminderMessage({ name: su.names[memberId] ?? "", amount: share.amount, collector: su.collectorName, payTo: payToText(su.payTo), venue: su.venue })));
    }
  };

  return (
    <Screen testID="square-up">
      <PlanHeader title="Square up" sub={sub} onBack={onBack} />
      <SavedCopyNotice n={n} now={now()} />
      <View style={{ alignItems: "center", gap: 4, marginTop: 8 }} testID="collector-head">
        <Text variant="caption" color="muted">{owed > 0 ? (su.payTo.kind === "till" ? `Still to pay ${su.payTo.registeredName}` : "You're still owed") : "All squared up"}</Text>
        <Text variant="display" heading testID="owed">{owed > 0 ? formatKsh(owed) : "Done"}</Text>
        <Text variant="caption" color="muted" style={{ textAlign: "center" }}>{modeLine(su.result, people).replace("Your share of", "Bill").replace("What you had of", "Bill")}</Text>
      </View>

      {su.payTo.kind === "till" && mine && mine.state === "owed" ? <PayBox card={card} su={su} /> : null}

      <SectionLabel>Who pays what</SectionLabel>
      <View testID="shares">
        {su.shares.map((s) => {
          const isCollector = s.memberId === su.collectorId && su.payTo.kind === "mpesa";
          const line = shareLine(s, { collector: isCollector, me: s.memberId === card.myId, collectorName: "you" });
          const tappable = !isCollector && s.state !== "confirmed" && s.state !== "waived" && su.payTo.kind === "mpesa";
          const body = (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <View style={{ flex: 1 }}>
                <Text variant="label">{name(s.memberId)}</Text>
                <Text variant="caption" color={line.tone === "success" ? "success" : line.tone === "warning" ? "warning" : "muted"}>
                  {`${line.text}${s.state === "owed" && s.remindersSent ? ` · reminded ${s.remindersSent} of ${MAX_REMINDERS}` : ""}`}
                </Text>
              </View>
              <Text variant="label">{formatKsh(s.amount)}</Text>
              {tappable ? <Icon name="caret-right" size={16} color={c["text-muted"]} /> : null}
            </View>
          );
          return tappable ? (
            <Pressable key={s.memberId} role="button" aria-label={`${name(s.memberId)}, ${formatKsh(s.amount)}, ${line.text}`} onPress={() => setRow(s.memberId)} testID={`share-${s.memberId}`}>{body}</Pressable>
          ) : (
            <View key={s.memberId} testID={`share-${s.memberId}`}>{body}</View>
          );
        })}
      </View>
      <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{`Pay to: ${payToText(su.payTo)}. Tap a name when their money arrives.`}</Text>
      {su.postedAt === null ? (
        <View style={{ marginTop: 10, gap: 8 }} testID="not-posted">
          <Notice tone="warning">Your crew hasn't seen the split yet: it didn't reach the plan chat. Post it again, or share it on WhatsApp.</Notice>
          {postErr ? <Notice tone="error">{postErr}</Notice> : null}
          <Button variant="secondary" size="sm" loading={posting} onPress={() => void postAgain()} testID="post-again">Post in the plan chat</Button>
        </View>
      ) : !squareUps.live ? (
        <Text variant="caption" color="muted" style={{ marginTop: 4 }} testID="this-phone">Kept on this phone. Your crew sees the split in the plan chat; mark each payment here as it arrives.</Text>
      ) : null}
      {err ? <View style={{ marginTop: 10 }}><Notice tone="error">{err}</Notice></View> : null}

      <View style={{ gap: 8, marginTop: 18 }}>
        <Button variant="secondary" icon="whatsapp-logo" onPress={() => void device.open(whatsappShareUrl(splitMessage({
          venue: su.venue, collector: su.collectorName, payTo: payToText(su.payTo), total: su.result.totalShillings, till: su.payTo.kind === "till",
          lines: su.shares.map((s) => ({ name: su.names[s.memberId] ?? "Friend", amount: s.state === "owed" || s.state === "marked_paid" ? s.amount : 0, collector: s.memberId === su.collectorId && su.payTo.kind === "mpesa" })),
        })))} testID="share-again">Share on WhatsApp</Button>
        {!anyonePaid(su) ? <Button variant="ghost" onPress={() => setRestart(true)} testID="start-over">Start over</Button> : null}
      </View>

      <Sheet open={!!selected} title={selected ? `${name(selected.memberId)} · ${formatKsh(selected.amount)}` : ""} onClose={() => { setRow(null); setWaiving(false); }}>
        {selected ? (
          <View style={{ gap: 10 }} testID="share-actions">
            <Text variant="body" color="text-2">
              {selected.state === "marked_paid" ? `${name(selected.memberId)} says they've sent it. Check your M-Pesa messages first.` : "Check your M-Pesa messages for this payment."}
            </Text>
            <Button full loading={busy === `${selected.memberId}:confirm`} onPress={() => void act(selected.memberId, "confirm").then((ok) => ok && setRow(null))} testID="confirm-received">{`Got ${formatKsh(selected.amount)}`}</Button>
            {selected.state === "marked_paid" ? (
              <Button full variant="secondary" onPress={() => void act(selected.memberId, "not_received").then((ok) => ok && setRow(null))} testID="not-received">It hasn't arrived</Button>
            ) : null}
            {selected.state === "owed" ? (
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
          <Text variant="body" color="text-2">This clears the split on this phone. Tell your crew in the plan chat if you share a new one.</Text>
          {restartErr ? <Notice tone="error">{restartErr}</Notice> : null}
          <Button full variant="danger" onPress={() => void squareUps.discard(su.planId, card.myId).then(() => setRestart(false)).catch((e: unknown) => setRestartErr(e instanceof Error ? e.message : "That didn't work."))} testID="start-over-confirm">Start over</Button>
          <Button full variant="ghost" onPress={() => setRestart(false)}>Keep it</Button>
        </View>
      </Sheet>
    </Screen>
  );
}

// A payer's view ---------------------------------------------------------------------------------

function Payer({ card, n, su, sub, onBack }: { card: NightCard; n: ReturnType<typeof useNight>; su: SquareUp; sub: string; onBack: () => void }) {
  const c = useTheme().colors;
  const { now } = useNightPorts();
  const mine = su.shares.find((s) => s.memberId === card.myId);
  const name = (id: string) => (id === card.myId ? "You" : su.names[id] ?? "Friend");
  return (
    <Screen testID="square-up">
      <PlanHeader title="Square up" sub={sub} onBack={onBack} />
      <SavedCopyNotice n={n} now={now()} />
      {mine ? <PayBox card={card} su={su} /> : <Notice tone="plain">{`You're not in this split. ${su.collectorName} left you out, so there's nothing to pay.`}</Notice>}
      <SectionLabel>Who pays what</SectionLabel>
      <View testID="shares">
        {su.shares.map((s) => {
          const line = shareLine(s, { collector: s.memberId === su.collectorId && su.payTo.kind === "mpesa", me: false, collectorName: su.collectorName });
          return (
            <View key={s.memberId} testID={`share-${s.memberId}`} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <View style={{ flex: 1 }}>
                <Text variant="label">{name(s.memberId)}</Text>
                <Text variant="caption" color={line.tone === "success" ? "success" : line.tone === "warning" ? "warning" : "muted"}>{line.text}</Text>
              </View>
              <Text variant="label">{formatKsh(s.amount)}</Text>
            </View>
          );
        })}
      </View>
      <Text variant="caption" color="muted" style={{ marginTop: 8 }}>{modeLine(su.result, su.result.lines.length).replace("Your share of", "Bill").replace("What you had of", "Bill")}</Text>
    </Screen>
  );
}

/** The payer's own amount, who gets it and what happens next, before any tap. */
function PayBox({ card, su }: { card: NightCard; su: SquareUp }) {
  const api = useApi();
  const { squareUps, stk } = useNightPorts();
  const { act, busy, err } = useAct(card, su);
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const { device } = useNightPorts();
  /** Copy where the phone allows it; otherwise the share sheet, which has Copy on every phone. */
  const copyNumber = async (num: string) => {
    // M-Pesa's Send money takes the local form: "0000123456".
    const local = num.startsWith("+254") ? `0${num.slice(4)}` : num;
    if (await device.copy(local)) setCopied(true);
    else await device.share(local, "M-Pesa number");
  };
  const [paying, setPaying] = useState(false);
  const mine = su.shares.find((s) => s.memberId === card.myId);
  const onPaid = useCallback(() => act(card.myId, "mark_paid"), [act, card.myId]);
  const pay = useStkPayment(su.planId, su.id, card.myId, mine?.amount ?? 0, !mine || mine.state !== "owed", onPaid);
  if (!mine) return null;
  const amount = formatKsh(mine.amount);
  const toWho = su.payTo.kind === "mpesa" ? su.collectorName : su.payTo.registeredName;

  const markPaid = async () => {
    if (await act(card.myId, "mark_paid")) {
      setSure(false);
      // On this phone only, the collector learns from the plan chat.
      if (!squareUps.live) await api.call("postMessage", { params: { planId: su.planId }, body: { body: `I've sent my ${amount} to ${su.collectorName} on M-Pesa.` } }).catch(() => undefined);
    }
  };

  const head = mine.amount <= 0 && mine.state !== "waived" ? { over: "Nothing to pay", big: formatKsh(0), line: "Your part is already covered." }
    : mine.state === "confirmed" ? { over: "All squared up", big: "Paid", line: `${su.payTo.kind === "mpesa" ? su.collectorName : "The venue"} confirmed your ${amount}.` }
    : mine.state === "waived" ? { over: `${su.collectorName} let you off`, big: "Nothing to pay", line: "No need to send anything." }
    : mine.state === "marked_paid" ? { over: `Waiting for ${su.collectorName}`, big: amount, line: `You said you've sent it. ${su.collectorName} confirms when it arrives.` }
    : { over: `You pay ${toWho}`, big: amount, line: modeLine(su.result, su.result.lines.length) };

  return (
    <View testID="pay-box" style={{ gap: 12 }}>
      <View style={{ alignItems: "center", gap: 4, marginTop: 8 }}>
        <Text variant="caption" color="muted" testID="pay-over">{head.over}</Text>
        <Text variant="display" heading testID="pay-amount">{head.big}</Text>
        <Text variant="caption" color="muted" style={{ textAlign: "center" }}>{head.line}</Text>
      </View>
      {mine.state === "owed" && mine.amount > 0 ? (
        su.payTo.kind === "mpesa" ? (
          <Card style={{ padding: 16 }}>
            <View style={{ gap: 8 }} testID="pay-organiser">
              <Text variant="label">{`Send ${amount} to ${su.collectorName}`}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Text variant="title-3" testID="pay-to-number" style={{ flex: 1 }}>{formatPhone(su.payTo.number)}</Text>
                <Button size="sm" variant="secondary" onPress={() => void copyNumber(su.payTo.kind === "mpesa" ? su.payTo.number : "")} testID="copy-number">{copied ? "Copied" : "Copy"}</Button>
              </View>
              <Text variant="caption" color="muted">In M-Pesa: Send money, this number, {amount}. Then come back and tap below. {su.collectorName} confirms when it arrives. Plansy never touches the money.</Text>
              <Button full onPress={() => setSure(true)} testID="ive-paid">{`I've paid ${amount}`}</Button>
            </View>
          </Card>
        ) : stk ? (
          pay.paidUnsettled ? (
            <View style={{ gap: 8 }} testID="stk-paid-unsettled">
              <Notice tone={pay.saveFailed ? "error" : "success"}>{pay.saveFailed ? `M-Pesa says you paid ${amount}, but we couldn't save it yet. Don't pay again.` : `M-Pesa says you paid ${amount}. Saving it…`}</Notice>
              {pay.saveFailed ? <Button full variant="secondary" onPress={() => void pay.retrySave()} testID="stk-save-again">Try saving again</Button> : null}
            </View>
          ) : pay.waiting ? (
            <Button full variant="secondary" onPress={() => setPaying(true)} testID="stk-in-progress">Payment in progress: see M-Pesa</Button>
          ) : (
            <View style={{ gap: 8 }}>
              {pay.earlier ? (
                <View testID="stk-earlier-split">
                  <Notice tone="warning">{`M-Pesa says you paid ${formatKsh(pay.earlier.amount)} for an earlier split. That payment doesn't count for this one. Talk to ${su.collectorName} before you pay again.`}</Notice>
                </View>
              ) : null}
              <Button full onPress={() => setPaying(true)} testID="stk-pay">{`Pay ${amount}`}</Button>
            </View>
          )
        ) : (
          <Notice tone="plain">{`Pay ${su.payTo.registeredName} at the venue (till ${su.payTo.till}).`}</Notice>
        )
      ) : null}
      {err ? <Notice tone="error">{err}</Notice> : null}

      <Sheet open={sure} title={`Sent ${amount}?`} onClose={() => setSure(false)}>
        <View style={{ gap: 10 }} testID="confirm-paid">
          <Text variant="body" color="text-2">{`Only tap this after M-Pesa confirms you sent ${amount} to ${su.collectorName}. They'll see it and confirm when it arrives.`}</Text>
          <Button full loading={busy === `${card.myId}:mark_paid`} onPress={() => void markPaid()} testID="ive-paid-confirm">Yes, I've sent it</Button>
          <Button full variant="ghost" onPress={() => setSure(false)}>Not yet</Button>
        </View>
      </Sheet>

      {paying && su.payTo.kind === "till" && stk ? (
        <StkPay card={card} su={su} amount={mine.amount} st={pay.st} setSt={pay.setSt} onClose={() => setPaying(false)} />
      ) : null}
    </View>
  );
}

// STK Push (V1, behind the flag) ----------------------------------------------------------------

const FINAL: readonly StkStatus["state"][] = ["succeeded", "failed"];

/**
 * The payment in progress lives in PayBox, not in the sheet: closing the sheet while M-Pesa is still
 * answering keeps checking, and the screen never offers "Pay" again until the result is final (D5, D6).
 */
function useStkPayment(planId: string, squareUpId: string, memberId: string, amount: number, settled: boolean, onPaid: () => Promise<boolean>) {
  const { stk } = useNightPorts();
  const [st, setSt] = useState<StkStatus | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const tried = useRef<string | null>(null);
  useEffect(() => {
    if (!stk) return;
    let live = true;
    void stk.latest(planId, memberId).then((p) => live && setSt(p)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [stk, planId, memberId]);
  useEffect(() => {
    if (!stk || !st || FINAL.includes(st.state)) return;
    const id = setInterval(() => void stk.status(st.intentId).then(setSt).catch(() => undefined), 2000);
    return () => clearInterval(id);
  }, [stk, st]);
  // Only a payment for this split, at this share's amount, can settle it. One made before the
  // collector started over (another split, maybe another amount) never does.
  const forThis = !!st && st.squareUpId === squareUpId && st.amount === amount;
  // A success settles this share once (also one that arrived while the screen was closed).
  const settle = useCallback(async () => {
    setSaveFailed(!(await onPaid()));
  }, [onPaid]);
  useEffect(() => {
    if (st?.state === "succeeded" && forThis && !settled && tried.current !== st.intentId) {
      tried.current = st.intentId;
      void settle();
    }
  }, [st, forThis, settled, settle]);
  return {
    st: forThis || (st && !FINAL.includes(st.state)) ? st : null,
    setSt,
    waiting: !!st && !FINAL.includes(st.state),
    /** Paid with M-Pesa, but the share isn't settled yet: never offer "Pay" again. */
    paidUnsettled: st?.state === "succeeded" && forThis && !settled,
    /** A success for an earlier split: shown, never counted. */
    earlier: st?.state === "succeeded" && !forThis ? st : null,
    saveFailed,
    retrySave: settle,
  };
}

/** "Dinner at Saffron Yard, Sat 5 Dec, 8:00pm, table for 5" (D2: venue, date, time, party size). */
function forWhatText(card: NightCard): string {
  const parts = [[card.title, card.venue?.name].filter(Boolean).join(" at ")];
  if (card.planDate) parts.push(dayText(card.planDate));
  if (card.startMin !== null) parts.push(formatClock(card.startMin));
  if (card.booking?.confirmed) parts.push(`table for ${card.booking.partySize}`);
  return `Your share of ${parts.join(", ")}`;
}

function StkPay({ card, su, amount, st, setSt, onClose }: { card: NightCard; su: SquareUp; amount: number; st: StkStatus | null; setSt: (s: StkStatus) => void; onClose: () => void }) {
  const { stk, now } = useNightPorts();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const payTo = su.payTo.kind === "till" ? su.payTo : null;
  const e164 = normalisePhone(phone);
  const forWhat = forWhatText(card);
  const refundRule = "Bill shares go straight to the venue. Ask the venue about any refund.";
  const sheet: PaySheet | null = payTo && e164 ? { planId: su.planId, squareUpId: su.id, memberId: card.myId, amount, payeeName: payTo.registeredName, till: payTo.till, forWhat, refundRule, fee: 0, phone: e164, phoneMasked: maskPhone(e164) } : null;

  if (!stk || !payTo) return null;
  const pay = async () => {
    if (!sheet) return setErr("Type the M-Pesa number that should get the PIN prompt.");
    setBusy(true);
    setErr(null);
    try {
      // The tap on this exact sheet is the approval (D3); the start is refused without it.
      const { approvalId } = await stk.approve(sheet);
      setSt(await stk.start(sheet, approvalId));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  };
  const w = st ? waitingWords(st, now()) : null;
  return (
    <Sheet open title={st && st.state !== "failed" ? "M-Pesa" : "Before you pay"} onClose={onClose}>
      {!st || st.state === "failed" ? (
        <View style={{ gap: 8 }} testID="stk-sheet">
          {st?.state === "failed" ? <Notice tone="error">{`Not paid. ${st.reason ?? ""} Nothing left your M-Pesa.`}</Notice> : null}
          {[["Amount", formatKsh(amount)], ["To", `${payTo.registeredName}, till ${payTo.till}`], ["For", forWhat], ["Fee", "No fee"], ["PIN prompt on", sheet ? sheet.phoneMasked : "Type your number below"]].map(([k, v]) => (
            <View key={k} style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
              <Text variant="caption" color="muted">{k}</Text>
              <Text variant="label" style={{ flex: 1, textAlign: "right" }}>{v}</Text>
            </View>
          ))}
          <Text variant="caption" color="muted">{refundRule}</Text>
          <TextField label="M-Pesa number for the PIN prompt" value={phone} onChangeText={(t) => { setPhone(t); setErr(null); }} keyboardType="phone-pad" outline testID="stk-phone" />
          {err ? <Notice tone="error">{err}</Notice> : null}
          <Button full loading={busy} disabled={!sheet} onPress={() => void pay()} testID="stk-confirm">{st?.state === "failed" ? "Try again" : `Pay ${formatKsh(amount)}`}</Button>
          <Text variant="caption" color="muted" style={{ textAlign: "center" }}>Sandbox only: no real money moves in this version.</Text>
        </View>
      ) : st.state === "succeeded" ? (
        <View style={{ gap: 8 }} testID="stk-done">
          <Notice tone="success">{`Paid ${formatKsh(amount)} to ${payTo.registeredName}.`}</Notice>
          {st.receipt ? <Text variant="caption" color="muted">{`M-Pesa receipt ${st.receipt}`}</Text> : null}
          <Button full onPress={onClose} testID="stk-close">Done</Button>
        </View>
      ) : (
        <View style={{ gap: 8, alignItems: "center" }} testID="stk-waiting">
          <ActivityIndicator />
          <Text variant="title-3">{w?.title}</Text>
          <Text variant="body" color="text-2" style={{ textAlign: "center" }}>{w?.body}</Text>
          <Text variant="caption" color="muted">{`We wait up to ${CHECK_PHONE_SECONDS} seconds for M-Pesa, then keep checking, even if you close this.`}</Text>
        </View>
      )}
    </Sheet>
  );
}
