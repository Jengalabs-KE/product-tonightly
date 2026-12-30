/** Invite and who's coming (screen 22): WhatsApp share, link, keycode, crews and recents, contacts. */
import { Avatar, Card, Icon, IconButton, Notice, Sheet, Text, useTheme, AppIcon } from "@tonightly/ui-native";
import { Button } from "../ui/Button";
import { Pressable, useHaptics } from "@tonightly/ui-native/v2";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Linking, Share, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { contextFor } from "@/src/features/ask/anywhere";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useShell } from "@/src/shell/Shell";
import { comingGuests, comingOf, comingText, peopleLine, remindLimitFor } from "@tonightly/contracts";
import { PeopleLimitLine, PeopleLimitSheet } from "@/src/features/plus";
import { inviteMessage, planLink, voteIsOpen, voteReminderMessage, whatsappShareUrl } from "../logic/invite";
import { isOpen } from "../logic/rules";
import { markRemindSheetSeen, remindSheetSeen } from "../data/remindSheet";
import { usePlan } from "../data/usePlan";
import type { PlanMember } from "../logic/types";
import { candidates, type Candidate } from "../data/people";
import { OPENS_SOON } from "../../settings/consents";
import { CantMakeIt, IconTile, MemberRow, NoteLine, PlanFrame, PlanHeader, Row, SectionLabel, nameOf, useBack } from "../ui/parts";
import { NotifyAsk } from "../ui/NotifyAsk";
import { HideVotesToggle, SeatsCard } from "../ui/Seats";
import { planTitle } from "./Plans";
import { useReasons } from "../ui/reasons";
import { StillSending } from "../ui/stillSending";
import { Swap } from "../ui/swap";
import { RowsSkeleton } from "../ui/skeletons";

export function PlanMembersScreen() {
  const { planId, new: isNew } = useLocalSearchParams<{ planId: string; new?: string }>();
  const q = usePlan(planId);
  return (
    <PlanFrame q={q} back={`/plan/${planId}`} title="Invite your crew" testID="plan-members">
      {(d) => <Members q={q} d={d} isNew={isNew === "1"} />}
    </PlanFrame>
  );
}

function Members({ q, d, isNew }: { q: ReturnType<typeof usePlan>; d: NonNullable<ReturnType<typeof usePlan>["data"]>; isNew: boolean }) {
  const api = useApi();
  const analytics = useAnalytics();
  const router = useRouter();
  const c = useTheme().colors;
  const back = useBack(`/plan/${d.plan.id}`);
  const plan = d.plan;
  const organiser = plan.members.find((m) => m.role === "organiser");
  const iOrganise = plan.myRole === "organiser";
  const open = isOpen(plan.status);
  const msg = inviteMessage({ organiser: organiser?.firstName ?? null, occasion: plan.occasion, planDate: plan.planDate, window: plan.agreedWindow ?? plan.proposedWindow, linkCode: plan.linkCode, keycode: plan.keycode });
  // Only while votes can still come in. Nothing is sent by the app: it opens WhatsApp with the words ready.
  const reminder = plan.linkCode && voteIsOpen(plan.status)
    ? voteReminderMessage({ occasion: plan.occasion, planDate: plan.planDate, window: plan.agreedWindow ?? plan.proposedWindow, linkCode: plan.linkCode })
    : null;
  const answers = useMemo(() => new Map((d.availability?.answers ?? []).map((a) => [a.userId, a])), [d.availability]);
  const [addOpen, setAddOpen] = useState(false);
  const [people, setPeople] = useState<Candidate[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [contactsOpen, setContactsOpen] = useState(false);
  const inPlan = useMemo(() => new Set(plan.members.map((m) => m.userId)), [plan.members]);
  // Crews and recents, without duplicates.
  const listed = useMemo(() => {
    const seen = new Set<string>();
    const out: Candidate[] = [];
    for (const p of people ?? []) {
      if (seen.has(p.userId) || inPlan.has(p.userId)) continue;
      seen.add(p.userId);
      out.push(p);
    }
    return out;
  }, [people, inPlan]);

  useEffect(() => {
    if (!addOpen || people || !q.myId) return;
    candidates(api, q.myId, inPlan).then(setPeople).catch(() => setPeople([]));
  }, [addOpen, people, api, q.myId, inPlan]);

  const shareWhatsApp = async () => {
    analytics.track("invite_sent", { channel: "whatsapp" }, { planId: plan.id });
    await Linking.openURL(whatsappShareUrl(msg)).catch(() => setErr("WhatsApp didn't open. Use Share instead."));
  };
  const remindWhatsApp = async () => {
    if (!reminder) return;
    await Linking.openURL(whatsappShareUrl(reminder)).catch(() => setErr("WhatsApp didn't open. Try again."));
  };
  const shareOther = async () => {
    analytics.track("invite_sent", { channel: "link" }, { planId: plan.id });
    await Share.share({ message: msg }).catch(() => undefined);
  };

  // pb2b: the first time an add takes a free plan past the people Tilly reminds, a sheet says who
  // is past it, once per plan. "Add" always adds; nobody is ever blocked.
  const { kv } = useShell();
  // Counted as the reminder rule counts (services/notify facts.ts): let in, and not "out".
  const counted = plan.members.filter((m) => m.joinApproved && m.state !== "out").length;
  const coming = comingOf(plan);
  const [limitFor, setLimitFor] = useState<string | null>(null);
  const tryAdd = async () => {
    const limit = remindLimitFor("free");
    const before = counted;
    const crosses = before <= limit && before + picked.size > limit;
    if (crosses && !(q.myId && (await remindSheetSeen(kv, q.myId, plan.id)))) {
      // The first person past the limit, in the order they were picked. The add sheet closes first:
      // two sheets at once do not show on iOS.
      const past = [...picked][limit - before];
      setAddOpen(false);
      setLimitFor(listed.find((p) => p.userId === past)?.name ?? "This person");
      return;
    }
    await addPicked();
  };
  // Shown once per plan: spent only when the organiser goes ahead and adds.
  const addPastLimit = async () => {
    if (q.myId) await markRemindSheetSeen(kv, q.myId, plan.id);
    await addPicked();
  };

  const addPicked = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.call("addPlanMembers", { params: { planId: plan.id }, body: { userIds: [...picked] } });
      analytics.track("invite_sent", { channel: "in_app", count: picked.size }, { planId: plan.id });
      q.patch((b) => ({ ...b, plan: r.plan }));
      setPicked(new Set());
      setPeople(null);
      setAddOpen(false);
    } catch (e) {
      setErr(messageFor(e));
      // Also after the people-limit sheet, which closed this one.
      setAddOpen(true);
    } finally {
      setBusy(false);
    }
  };

  // Removing, or saying no to someone waiting: asked first, as it cannot be taken back with one tap.
  const [dropping, setDropping] = useState<PlanMember | null>(null);
  const [droppingBusy, setDroppingBusy] = useState(false);
  const drop = async () => {
    if (!dropping || droppingBusy) return;
    setDroppingBusy(true);
    setErr(null);
    try {
      await api.call("removeMember", { params: { planId: plan.id, userId: dropping.userId } });
      await q.refresh();
    } catch (e) {
      setErr(messageFor(e));
    } finally {
      setDroppingBusy(false);
      setDropping(null);
    }
  };

  // Shown as let in at the tap; put back, with why, if the server says no (M8-04).
  const play = useHaptics();
  const why = useReasons();
  // Per person: whether the server has still to answer.
  const [approving, setApproving] = useState<ReadonlyMap<string, boolean>>(new Map());
  const approve = async (userId: string) => {
    if (approving.has(userId)) return;
    setErr(null);
    why.clear();
    setApproving((s) => new Map(s).set(userId, true));
    const who = plan.members.find((m) => m.userId === userId);
    const name = who ? nameOf(who) : "Someone";
    const about = `in:${userId}`;
    const r = await q.ask({
      about, lost: `${name} wasn't let in.`, unsure: `We couldn't check if ${name} was let in.`,
      held: (b) => b.plan.members.some((m) => m.userId === userId && m.joinApproved),
      onHeld: () => why.takeBack(about),
    }, () => api.call("approveMember", { params: { planId: plan.id, userId } }));
    setApproving((s) => new Map(s).set(userId, false));
    if (r.ok) {
      q.patch((b) => ({ ...b, plan: { ...b.plan, members: b.plan.members.map((m) => (m.userId === userId ? { ...m, joinApproved: true } : m)) } }));
      await q.settle();
    } else if (r.here) {
      why.say(about, r);
      play("error");
    }
    setApproving((s) => new Map([...s].filter(([x]) => x !== userId)));
  };

  const toggle = (id: string) => setPicked((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  // What went wrong has one place, above the button (M9-04).
  const bottom = (
    <View style={{ gap: 8 }}>
      {err ? <Notice tone="error">{err}</Notice> : null}
      {why.text ? <Notice tone="error">{why.text}</Notice> : null}
      <Button full onPress={() => router.replace(`/plan/${plan.id}` as never)} testID="open-plan">Open the plan</Button>
    </View>
  );
  return (
    <Screen testID="plan-members" tilly={contextFor("crew", { id: plan.id })} bottom={bottom}>
      <PlanHeader title={isNew ? "Invite your crew" : "Who's coming"} sub={planTitle(plan)} onBack={back} />
      <NoteLine q={q} />
      {isNew ? <NotifyAsk surface="plan_create" /> : null}
      <Swap k={open ? "open" : "closed"}>
      {open && plan.linkCode ? (
        <>
          <Text variant="body" color="text-2" style={{ marginTop: 8 }}>Friends without the app can still vote from the link.</Text>
          <Card style={{ marginTop: 14, overflow: "hidden" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c["surface-2"] }}>
              <Icon name="whatsapp-logo" size={18} weight="fill" color={c.success} />
              <Text variant="caption" weight={700}>Preview in WhatsApp</Text>
            </View>
            <View style={{ padding: 14, gap: 12 }}>
              <Text variant="body" testID="invite-text">{msg}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c["surface-2"] }}>
                <View accessible role="img" aria-label="Plansy app icon"><View aria-hidden><AppIcon size={44} /></View></View>
                <View style={{ flex: 1 }}>
                  <Text variant="label" truncate>{planTitle(plan)}</Text>
                  <Text variant="caption" color="muted" truncate>{planLink(plan.linkCode).replace(/^https?:\/\//, "")}</Text>
                </View>
              </View>
            </View>
          </Card>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Button variant="whatsapp" full icon="whatsapp-logo" onPress={() => void shareWhatsApp()} testID="share-whatsapp">Share on WhatsApp</Button>
            </View>
            <IconButton icon="share-fat" label="Share another way" size={52} onPress={() => void shareOther()} />
          </View>
          {reminder ? (
            <View style={{ marginTop: 8 }}>
              <Button variant="secondary" full icon="whatsapp-logo" onPress={() => void remindWhatsApp()} testID="remind-whatsapp">Remind them to vote</Button>
            </View>
          ) : null}
          {plan.keycode ? (
            <View style={{ marginTop: 12 }} testID="keycode">
              <Notice tone="dusk" icon="hand-fist">{`Next to them? Say the code ${plan.keycode.split("").join(" ")}. They tap Plans, then Join with a code.`}</Notice>
            </View>
          ) : null}
        </>
      ) : null}
      </Swap>

      <SectionLabel>{`In the plan · ${comingText(coming)}`}</SectionLabel>
      {iOrganise ? <PeopleLimitLine line={peopleLine(counted, "free")} /> : null}
      {plan.members.map((m) => (
        <MemberRow key={m.userId} m={approving.has(m.userId) ? { ...m, joinApproved: true } : m} me={m.userId === q.myId} availability={answers.get(m.userId)}
          right={approving.has(m.userId) ? <StillSending on={!!approving.get(m.userId)} /> : !iOrganise || m.userId === q.myId ? null : !m.joinApproved ? (
            <View style={{ gap: 4 }}>
              <Button size="xs" onPress={() => void approve(m.userId)}>{`Let ${nameOf(m)} in`}</Button>
              <Button size="xs" variant="ghost" onPress={() => setDropping(m)} testID={`say-no-${m.userId}`}>Say no</Button>
            </View>
          ) : <Button size="xs" variant="ghost" onPress={() => setDropping(m)} testID={`remove-${m.userId}`}>Remove</Button>} />
      ))}
      {comingGuests(coming).map((name, i) => (
        <Row key={`guest-${i}`} left={<Avatar name={name} size={38} />} title={name} detail="In · guest, no app" detailTone="success" testID={`guest-${i}`} />
      ))}
      {open && iOrganise ? (
        <Row left={<IconTile icon="users-three" />} title="Add from crews and recent plans" detail="People you've planned with before" onPress={() => { setErr(null); setAddOpen(true); }} testID="add-people" right={<Icon name="caret-right" size={18} />} />
      ) : null}
      {open && iOrganise ? (
        <Row left={<IconTile icon="device-mobile" />} title="Add from contacts" detail="Opens soon" onPress={() => setContactsOpen(true)} testID="add-contacts" right={<Icon name="caret-right" size={18} />} />
      ) : null}
      <SeatsCard plan={plan} onChanged={() => void q.refresh()} />
      <HideVotesToggle plan={plan} onChanged={() => void q.refresh()} />
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />

      <Sheet open={addOpen} title="Add people" onClose={() => setAddOpen(false)}>
        <View style={{ gap: 4 }}>
          {people === null ? <RowsSkeleton label="Looking for people" testID="people-skeleton" lead={36} round /> : null}
          {people && listed.length === 0 ? <Text variant="body" color="text-2">Nobody else to add from your crews or recent plans. Share the link instead.</Text> : null}
          {listed.map((p) => (
            <Pressable key={p.userId} role="checkbox" aria-checked={picked.has(p.userId)} aria-label={`${p.name}, from ${p.from}`} feedback="row" haptic="selection" onPress={() => toggle(p.userId)} testID={`cand-${p.userId}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: c.line }}>
              <Avatar name={p.name} size={36} decorative />
              <View style={{ flex: 1 }}>
                <Text variant="label">{p.name}</Text>
                <Text variant="caption" color="muted">{p.from}</Text>
              </View>
              <Icon name={picked.has(p.userId) ? "check-circle" : "plus"} size={22} weight={picked.has(p.userId) ? "fill" : "regular"} color={picked.has(p.userId) ? c.success : c["text-muted"]} />
            </Pressable>
          ))}
          {err ? <View style={{ marginTop: 12 }} testID="add-error"><Notice tone="error">{err}</Notice></View> : null}
          <View style={{ marginTop: 12 }}>
            <Button full disabled={picked.size === 0} loading={busy} onPress={() => void tryAdd()} testID="add-picked">{picked.size ? `Add ${picked.size}` : "Pick people to add"}</Button>
          </View>
        </View>
      </Sheet>

      <Sheet open={contactsOpen} title="Add from contacts" onClose={() => setContactsOpen(false)}>
        <View style={{ gap: 12 }}>
          {/* No contact matching yet: no yes is asked and nothing is read. */}
          <View testID="contacts-not-ready">
            <Notice tone="dusk">{`${OPENS_SOON.contacts} Share the link for now.`}</Notice>
          </View>
          <Button variant="whatsapp" full icon="whatsapp-logo" onPress={() => void shareWhatsApp()}>Share on WhatsApp</Button>
        </View>
      </Sheet>
      <Sheet open={dropping !== null} title={dropping ? (dropping.joinApproved ? `Remove ${nameOf(dropping)}?` : `Say no to ${nameOf(dropping)}?`) : ""} onClose={() => setDropping(null)}>
        <View style={{ gap: 12 }}>
          <Text variant="body" color="text-2">
            {dropping?.joinApproved
              ? `They leave the plan${open ? ", and any places they suggested are taken off" : ""}. They can't join again with the link or code.`
              : "They won't be let in, and can't ask again with the link or code."}
          </Text>
          <Button variant="danger" full loading={droppingBusy} onPress={() => void drop()} testID="remove-confirm">{dropping?.joinApproved ? "Remove" : "Say no"}</Button>
          <Button variant="ghost" full onPress={() => setDropping(null)}>{dropping?.joinApproved ? "Keep them in" : "Not now"}</Button>
        </View>
      </Sheet>
      <PeopleLimitSheet open={limitFor !== null} name={limitFor ?? ""} onAdd={() => void addPastLimit()} onClose={() => setLimitFor(null)} />
    </Screen>
  );
}
