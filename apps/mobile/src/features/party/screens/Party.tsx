/**
 * One party in the app (screen 38): for the host, the share link, counts and the address; for a
 * guest who answered in the app, their RSVP and, once accepted, the address. Reads getMyParty.
 */
import { Badge, Button, Card, ErrorState, Icon, IconButton, Notice, Text, useTheme } from "@tonightly/ui-native";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Linking, Share, View } from "react-native";
import { isNetworkError, messageFor } from "@/src/shell/api";
import { Screen } from "@/src/shell/Screen";
import { useApi, useSession } from "@/src/shell/Shell";
import { Appear, Skeleton } from "@/src/ui";
import { dayText, windowText } from "../../plan/logic/time";
import { SectionLabel, useBack } from "../../plan/ui/parts";
import { partyInvite, partyLink, partyTypeLabel, partyWhatsapp, statusLine, type PartyView } from "../logic/party";
import { PartyHeader, tappedRow } from "../ui/shared";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type State = { kind: "loading" } | { kind: "ready"; view: PartyView } | { kind: "error"; text: string; offline: boolean } | { kind: "missing" };

export function PartyScreen() {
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

  const load = useCallback(() => {
    if (!planId) return;
    api.call("getMyParty", { params: { planId }, query: {} }).then(
      (view) => setState({ kind: "ready", view }),
      (e) => setState((e as { status?: number }).status === 404 ? { kind: "missing" } : { kind: "error", text: messageFor(e), offline: isNetworkError(e) }),
    );
  }, [api, planId]);
  useEffect(load, [load]);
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
  const msg = host ? partyInvite({ host: p.hostFirstName, title: p.title, planDate: p.planDate, window: p.window }, host.linkCode) : "";
  const shareWhatsApp = () => Linking.openURL(partyWhatsapp(msg)).catch(() => setShareErr("WhatsApp didn't open. Use Share instead."));
  const shareOther = () => Share.share({ message: msg }).catch(() => undefined);

  return page("party", p.title, `${partyTypeLabel(p.type)} · ${dayText(p.planDate)}, ${windowText(p.window, p.planDate)}`, (
    <Appear>
        {params.new === "1" && isHost ? <Notice tone="success">Your party is ready. Share the link so guests can RSVP.</Notice> : null}
        <View style={{ flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          <View testID="party-status"><Badge tone={p.status === "open" ? "live" : "dusk"}>{statusLine(p.status, host?.counts)}</Badge></View>
          {p.adultsOnly ? <Badge tone="glow">18+, bring ID</Badge> : null}
          {p.plusOnesAllowed ? <Badge tone="dusk">{`Plus-ones: up to ${p.plusOnesAllowed}`}</Badge> : null}
        </View>

        {isHost && host ? (
          <>
            <SectionLabel>Invite guests</SectionLabel>
            {p.status !== "open" ? (
              <Notice tone="warning">{p.status === "cancelled" ? "You called this party off. The link no longer takes RSVPs." : "This party is over."}</Notice>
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
              {([["Going", host.counts.going + host.counts.plusOnes], ["Maybe", host.counts.maybe], ["Can't", host.counts.cant], ["Waiting", host.counts.waiting]] as const).map(([k, n]) => (
                <View key={k} style={{ alignItems: "center", flex: 1 }}>
                  <Text variant="title-2">{String(n)}</Text>
                  <Text variant="caption" color="muted">{k}</Text>
                </View>
              ))}
            </Card></View>
          </>
        ) : (
          <>
            <SectionLabel>Your RSVP</SectionLabel>
            <View testID="party-my-rsvp"><Card flat style={{ padding: 16 }}>
              <Text variant="label">
                {!rsvp ? "You haven't answered yet." : rsvp.answer === "cant" ? "You can't make it" : `${rsvp.answer === "going" ? "Going" : "Maybe"}${rsvp.plusOnes ? ` + ${rsvp.plusOnes}` : ""}`}
              </Text>
              {rsvp && rsvp.answer !== "cant" ? (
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
            {isHost && address ? <Text variant="caption" color="muted">Only guests you let in see this.</Text> : null}
          </View>
        </Card></View>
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
