/**
 * One party in the app (screen 38): for the host, the share link, counts and the address; for a
 * guest who answered in the app, their RSVP and, once accepted, the address. Reads getMyParty.
 * The host also has the guest list, lets each guest in or not, and calls the party off (cancelParty).
 * The page reads itself again while it is open, so an address that is no longer the guest's goes.
 */
import { Badge, Button, Card, ErrorState, Icon, IconButton, Notice, Sheet, Text, useTheme } from "@tonightly/ui-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Share, View } from "react-native";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { Appear, Pressable, Skeleton } from "@/src/ui";
import { dayText, windowText } from "../../plan/logic/time";
import { SectionLabel, useBack } from "../../plan/ui/parts";
import { partyInvite, partyLink, partyTypeLabel, partyWhatsapp, statusLine, type PartyView } from "../logic/party";
import { afterCallOff, beforeCallOff, countsOf } from "../logic/guests";
import { useGuests } from "../logic/useGuests";
import { GuestList } from "../ui/GuestList";
import { PartyHeader, tappedRow } from "../ui/shared";

/** How often an open page reads the party again. */
const POLL_MS = 15_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State = { kind: "loading" } | { kind: "ready"; view: PartyView } | { kind: "error"; text: string; offline: boolean } | { kind: "missing" };

export function PartyScreen({ pollMs = POLL_MS }: { pollMs?: number }) {
  const api = useApi();
  const c = useTheme().colors;
  const back = useBack("/parties");
  const params = useLocalSearchParams<{ planId?: string; new?: string }>();
  const planId = params.planId && UUID.test(params.planId) ? params.planId : null;
  const [state, setState] = useState<State>(planId ? { kind: "loading" } : { kind: "missing" });
  const [shareErr, setShareErr] = useState<string | null>(null);
  const session = useSession();
  // The row this page was opened from: its title and day draw at once, so the title can move here.
  const row = tappedRow(session.status === "signedIn" ? session.user.id : null, planId);

  const [callOff, setCallOff] = useState<{ open: boolean; busy: boolean; error: string | null }>({ open: false, busy: false, error: null });
  /** Goes up with every read and with calling it off, so an older answer never draws over a newer one. */
  const turn = useRef(0);

  /** `quiet`: a read of a page that already shows the party. No connection leaves it as it is; "not yours" does not. */
  const load = useCallback((quiet = false) => {
    if (!planId) return;
    const mine = ++turn.current;
    api.call("getMyParty", { params: { planId }, query: {} }).then(
      (view) => { if (mine === turn.current) setState({ kind: "ready", view }); },
      (e) => {
        if (mine !== turn.current) return;
        if ((e as { status?: number }).status === 404) setState({ kind: "missing" });
        else if (!quiet) setState({ kind: "error", text: messageFor(e), offline: isNetworkError(e) });
      },
    );
  }, [api, planId]);
  useEffect(() => load(), [load]);

  const hosting = state.kind === "ready" && state.view.role === "host";
  const list = useGuests(planId, () => load(true));
  const loadGuests = list.load;
  useEffect(() => { if (hosting) void loadGuests(); }, [hosting, loadGuests]);

  // Again and again while the page is in view, and at once when the person comes back to it.
  const ready = state.kind === "ready";
  useFocusEffect(useCallback(() => {
    if (!ready) return;
    const again = () => {
      if (AppState.currentState !== "active") return;
      load(true);
      if (hosting) void loadGuests();
    };
    const t = setInterval(again, pollMs);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") again(); });
    return () => {
      clearInterval(t);
      sub.remove();
    };
  }, [ready, hosting, load, loadGuests, pollMs]));

  const callItOff = async () => {
    if (!planId || callOff.busy) return;
    turn.current++;
    setCallOff({ open: true, busy: true, error: null });
    try {
      const view = await api.call("cancelParty", { params: { planId } });
      turn.current++;
      setState({ kind: "ready", view });
      setCallOff({ open: false, busy: false, error: null });
    } catch (e) {
      setCallOff({ open: true, busy: false, error: messageFor(e) });
      load(true);
    }
    void loadGuests();
  };
  const retry = () => {
    setState({ kind: "loading" });
    load();
  };

  // One header in one place for every state, so the title stays put while the page fills in.
  const page = (testID: string, title: string, sub: string | null, body: ReactNode) => (
    <Screen testID={testID}>
      <PartyHeader planId={planId} title={title} sub={sub} onBack={back} />
      {body}
    </Screen>
  );
  const soFar = row ? `${dayText(row.planDate)}, ${windowText(row.window, row.planDate)}` : null;

  if (state.kind === "loading") return page("party-loading", row?.title ?? "Party", soFar, <PartySkeleton />);
  if (state.kind === "missing")
    return page("party-missing", "Party", null, <Notice tone="warning">We can't find this party. It may have been removed, or it isn't yours to see.</Notice>);
  if (state.kind === "error")
    return page("party-error", row?.title ?? "Party", soFar, <ErrorState kind={state.offline ? "network" : "broke"} onAction={retry} />);

  const { party: p, role, rsvp, address, host } = state.view;
  const isHost = role === "host";
  const counts = host ? (list.guests ? countsOf(list.guests) : host.counts) : null;
  const msg = host ? partyInvite({ host: p.hostFirstName, title: p.title, planDate: p.planDate, window: p.window }, host.linkCode) : "";
  const shareWhatsApp = () => Linking.openURL(partyWhatsapp(msg)).catch(() => setShareErr("WhatsApp didn't open. Use Share instead."));
  const shareOther = () => Share.share({ message: msg }).catch(() => undefined);

  return page("party", p.title, `${partyTypeLabel(p.type)} · ${dayText(p.planDate)}, ${windowText(p.window, p.planDate)}`, (
    <Appear>
        {params.new === "1" && isHost ? <Notice tone="success">Your party is ready. Share the link so guests can RSVP.</Notice> : null}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          <View testID="party-status"><Badge tone={p.status === "open" ? "live" : "dusk"}>{statusLine(p.status, counts)}</Badge></View>
          {p.adultsOnly ? <Badge tone="glow">18+, bring ID</Badge> : null}
          {p.plusOnesAllowed ? <Badge tone="dusk">{`Plus-ones: up to ${p.plusOnesAllowed}`}</Badge> : null}
        </View>

        {isHost && host && counts ? (
          <>
            <SectionLabel>Invite guests</SectionLabel>
            {p.status !== "open" ? (
              <View testID="party-ended"><Notice tone="warning">{p.status === "cancelled" ? `${afterCallOff(list.guests)} The link no longer takes RSVPs.` : "This party is over."}</Notice></View>
            ) : !host.linkOn ? (
              <Notice tone="warning">The link is off. People who answered keep their place.</Notice>
            ) : (
              <Card flat style={{ padding: 16, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Icon name="link" size={18} color={c["text-muted"]} />
                  <Text variant="caption" color="muted" truncate style={{ flex: 1 }} testID="party-link">{partyLink(host.linkCode).replace(/^https?:\/\//, "")}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Button variant="whatsapp" full icon="whatsapp-logo" onPress={() => void shareWhatsApp()} testID="party-share-whatsapp">Share on WhatsApp</Button>
                  </View>
                  <IconButton icon="share-fat" label="Share another way" size={52} onPress={() => void shareOther()} />
                </View>
                {shareErr ? <Text variant="caption" color="warning">{shareErr}</Text> : null}
              </Card>
            )}
            <SectionLabel>Answers so far</SectionLabel>
            <View testID="party-counts"><Card flat style={{ padding: 16, flexDirection: "row", justifyContent: "space-between" }}>
              {([["Going", counts.going + counts.plusOnes], ["Maybe", counts.maybe], ["Can't", counts.cant], ["Waiting", counts.waiting]] as const).map(([k, n]) => (
                <View key={k} style={{ alignItems: "center", flex: 1 }}>
                  <Text variant="title-2">{String(n)}</Text>
                  <Text variant="caption" color="muted">{k}</Text>
                </View>
              ))}
            </Card></View>
            <SectionLabel>Guests</SectionLabel>
            <GuestList q={list} questions={p.questions} open={p.status === "open"} />
          </>
        ) : (
          <>
            {p.status === "cancelled" ? <View testID="party-ended" style={{ marginTop: 14 }}><Notice tone="warning">{`${p.hostFirstName ?? "The host"} called this party off.`}</Notice></View> : null}
            <SectionLabel>Your RSVP</SectionLabel>
            <View testID="party-my-rsvp"><Card flat style={{ padding: 16 }}>
              <Text variant="label">
                {!rsvp ? "You haven't answered yet." : rsvp.answer === "cant" ? "You can't make it" : `${rsvp.answer === "going" ? "Going" : "Maybe"}${rsvp.plusOnes ? ` + ${rsvp.plusOnes}` : ""}`}
              </Text>
              {rsvp && rsvp.answer !== "cant" && p.status !== "cancelled" ? (
                <Text variant="caption" color="muted">{rsvp.declined ? "The host said no this time." : rsvp.accepted ? "You're on the list." : "Waiting for the host to let you in."}</Text>
              ) : null}
            </Card></View>
          </>
        )}

        <SectionLabel>Where</SectionLabel>
        <View testID="party-where"><Card flat style={{ padding: 16, flexDirection: "row", gap: 12 }}>
          <Icon name="map-pin" size={20} color={c["text-muted"]} />
          <View style={{ flex: 1 }}>
            <Text variant="label">{address ?? state.view.venue?.name ?? p.areaName ?? (isHost ? "No address yet" : state.view.rsvp?.declined || p.status === "cancelled" ? "No address for this one" : "Shown once the host lets you in")}</Text>
            {isHost && address && p.status !== "cancelled" ? <Text variant="caption" color="muted">Shown only to guests you let in.</Text> : null}
          </View>
        </Card></View>

        {isHost && p.status === "open" ? (
          <Pressable role="button" feedback="dim" haptic="warning" onPress={() => setCallOff({ open: true, busy: false, error: null })} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 14 }} testID="party-call-off">
            <Text variant="label" color="error">Call the party off</Text>
          </Pressable>
        ) : null}
        {/* Gone once the page reads that the party is off, also when the answer to this very tap was lost. */}
        <Sheet open={callOff.open && p.status === "open"} title="Call the party off?" onClose={() => setCallOff({ open: false, busy: callOff.busy, error: null })}>
          <View style={{ gap: 12 }}>
            <Text variant="body" color="text-2">{beforeCallOff(list.guests)}</Text>
            {callOff.error ? <Notice tone="warning">{callOff.error}</Notice> : null}
            <Button variant="danger" full loading={callOff.busy} onPress={() => void callItOff()} testID="party-call-off-confirm">Call it off</Button>
            <Button variant="ghost" full onPress={() => setCallOff({ open: false, busy: callOff.busy, error: null })}>Keep the party</Button>
          </View>
        </Sheet>
    </Appear>
  ));
}

/** The badges, the first card and "Where", in the shape they land (M9-05). */
function PartySkeleton() {
  return (
    <View accessible role="progressbar" aria-label="Opening the party" aria-busy aria-live="polite">
      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
        <Skeleton width={120} height={26} radius={13} />
        <Skeleton width={56} height={26} radius={13} />
      </View>
      <View style={{ marginTop: 22, marginBottom: 10 }}><Skeleton width={110} height={12} radius={4} /></View>
      <Skeleton height={108} radius={16} />
      <View style={{ marginTop: 22, marginBottom: 10 }}><Skeleton width={70} height={12} radius={4} /></View>
      <Skeleton height={60} radius={16} />
    </View>
  );
}
