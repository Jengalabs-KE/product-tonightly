/**
 * The booking form as a full screen (screen 31): exact details, the route, and the one tap (plan/03 8.1).
 * Moved out of `screens/Booking.tsx` as it was; the state and the taps are in `useBookingForm.ts`, which
 * the booking sheet (`Sheet.tsx`) shares. Calm and exact: numbers first, every detail before the tap.
 */
import { placeShutNotice, tableSizeOf } from "@tonightly/contracts";
import { Badge, Card, Chip, ChipRow, Notice, Text, TextField, TillyBubble, formatClock, useTheme } from "@tonightly/ui-native";
import { Button, HALF, PAIR } from "../ui/Button";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { Screen } from "@/src/shell/Screen";
import { useSession } from "@/src/shell/Shell";
import { callScript, selfRequest, tillyRequest } from "../logic/invite";
import { dayText, windowText } from "../logic/time";
import type { Pitch, Place } from "../logic/types";
import { useBookings } from "../data/bookingPort";
import { type UsePlan, type PlanBundle } from "../data/usePlan";
import { CantMakeIt, PlanHeader, Row, SectionLabel, Stepper, nameOf, useBack } from "../ui/parts";
import { otherSite } from "./logic";
import { bookingWay, friendLines, noFormLine } from "./takes";
import { Reach } from "./Reach";
import { useBookingForm } from "./useBookingForm";
import { useBookingWords } from "./words";
import { BookingSkeleton } from "../ui/skeletons";
import { Swap } from "../ui/swap";
import { liveOnWeb, SAVING } from "../ui/say";

/** The booking form: exact details, the route, and the one tap (plan/03 8.1). */
export function BeforeIBook({ q, d, pitch, place, self, onSent, sub }: { q: UsePlan; d: PlanBundle; pitch: Pitch; place: Place | null; self: boolean; onSent: () => void; sub: string }) {
  const s = useSession();
  const c = useTheme().colors;
  const back = useBack(`/plan/${d.plan.id}/result`);
  const words = useBookingWords();
  const plan = d.plan;
  const day = plan.planDate ?? "";
  const window = plan.agreedWindow ?? plan.proposedWindow;
  const me = s.status === "signedIn" ? s.user : null;
  const iOrganise = plan.myRole === "organiser";
  const venue = pitch.target?.name ?? place?.name ?? "the venue";
  const f = useBookingForm({
    place, venue, day, window, planId: plan.id, pitchId: pitch.id, decision: d.result?.lockedAt ?? null,
    size0: tableSizeOf(plan), name0: me?.firstName ?? plan.members.find((m) => m.userId === q.myId)?.firstName ?? "", self, onSent,
  });
  const { details, route, why, size, time, name, notes, times, busy, err, opened, ready } = f;
  const clock = formatClock;
  const [saving, setSaving] = useState(false);
  const [siteFailed, setSiteFailed] = useState(false);
  // The last organiser deleted their account while a request was ready: say that it is this one's now (pxL2).
  const port = useBookings();
  const [newName, setNewName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // Only a note: without an answer the form is as it always is.
    if (iOrganise) port.newNameLine?.(plan.id).then((line) => live && setNewName(line), () => undefined);
    return () => {
      live = false;
    };
  }, [port, plan.id, iOrganise]);

  // pt4: a real place in the friends' test can be saved and planned, never booked.
  if (place?.bookingNote) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Notice tone="plain">{place.bookingNote}</Notice>
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  // A place we have as shut: the result page's warning, and no message or call. A table already held can be saved.
  const host = plan.members.find((m) => m.role === "organiser");
  const closed = placeShutNotice(venue, pitch.target?.placeStatus ?? place?.status, iOrganise ? undefined : host ? nameOf(host) : "the organiser");

  // A link straight here offers no form for a place that takes no bookings of this kind (`takes.ts`).
  const noForm = closed ? null : noFormLine(place, venue);

  if (!closed && !noForm && !f.routeKnown) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <Swap k="checking"><BookingSkeleton label={`Checking how ${venue} takes bookings`} /></Swap>
      </Screen>
    );
  }

  const warning = closed ? <View testID="place-closed" style={{ marginBottom: 12 }}><Notice tone="warning">{closed}</Notice></View> : null;
  // Switch off and no number: no message or call to offer, so only a table got another way can be saved.
  const noNumber = closed || noForm || route !== "none" ? null : words.noNumber(venue);

  if (!iOrganise) {
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        {warning}
        {/* The place's own sentence first: nobody calls a place that takes no bookings. */}
        <View style={{ gap: 12 }} testID="friend-booking">{(closed ? [words.organiserBooks] : friendLines(place, venue, words.organiserBooks)).map((l) => <Notice key={l} tone="plain">{l}</Notice>)}</View>
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  if (noForm && !saving) {
    const site = bookingWay(place?.bookingMethod) === "own_site" ? otherSite(place?.website) : null;
    return (
      <Screen testID="plan-booking">
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        <View testID="no-form" style={{ gap: 12 }}>
          <Notice tone="plain">{noForm}</Notice>
          {site ? <Button full onPress={() => void Linking.openURL(site).catch(() => setSiteFailed(true))} testID="own-site">Open their website</Button> : null}
          {siteFailed ? <Notice tone="error">That link didn't open on this phone.</Notice> : null}
          {place ? <Reach place={place} without={site ? "site" : undefined} /> : null}
          <Button variant="secondary" full onPress={() => setSaving(true)} testID="have-table">Booked it? Save it here</Button>
        </View>
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  if (closed || noNumber || noForm) {
    return (
      <Screen testID="plan-booking" bottom={<Button full disabled={!ready} loading={busy} onPress={() => void f.save()} testID="save-booked">Booked it? Save it here</Button>}>
        <PlanHeader title="Booking" sub={sub} onBack={back} />
        {warning}
        {noNumber || noForm ? <View style={{ marginBottom: 12 }}><Notice tone="plain">{(noNumber ?? noForm)!}</Notice></View> : null}
        {noNumber && place ? <View style={{ marginBottom: 12 }}><Reach place={place} /></View> : null}
        <SectionLabel>The table you booked</SectionLabel>
        <Text variant="label">Time</Text>
        <View style={{ marginTop: 8 }}>
          <ChipRow scroll label="Time">
            {times.map((t) => <Chip key={t} size="sm" selected={t === time} onPress={() => f.setTime(t)}>{clock(t)}</Chip>)}
          </ChipRow>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14, minHeight: 48 }}>
          <Text variant="label" style={{ flex: 1 }}>Party size</Text>
          <Stepper value={size} min={1} max={40} onChange={f.setSize} noun="person" testID="party-size" />
        </View>
        <TextField label="Name on the booking" value={name} onChangeText={f.setName} maxLength={40} testID="booking-name" error={name.trim() ? undefined : "Add a name for the table."} />
        {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
        <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
      </Screen>
    );
  }

  const bottom = route === "whatsapp" ? (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Button variant="ghost" onPress={back}>Not now</Button>
      <Button style={{ flex: 1 }} icon="whatsapp-logo" disabled={!ready} loading={busy} onPress={() => void f.send()} testID="send-request">Send request</Button>
    </View>
  ) : route === "self_whatsapp" || route === "call_self" ? (
    opened ? (
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button variant="secondary" style={{ flex: 1 }} loading={busy} onPress={() => void f.own("no")} testID="they-said-no">They said no</Button>
        <Button style={{ flex: 1 }} loading={busy} onPress={() => void f.own("yes")} testID="they-said-yes">They said yes</Button>
      </View>
    ) : place?.phone && place.whatsapp ? (
      // Both ways when we have both. The one the text above is written for is the filled one.
      <View style={PAIR}>
        <Button style={HALF} variant={route === "call_self" ? "primary" : "secondary"} icon="device-mobile" disabled={!ready} onPress={() => void f.call()} testID="call-venue">Call them</Button>
        <Button style={HALF} variant={route === "call_self" ? "secondary" : "whatsapp"} icon="whatsapp-logo" disabled={!ready} onPress={() => void f.openWhatsApp()} testID="message-venue">WhatsApp them</Button>
      </View>
    ) : route === "self_whatsapp" ? (
      <Button full variant="whatsapp" icon="whatsapp-logo" disabled={!ready} onPress={() => void f.openWhatsApp()} testID="message-venue">Message them on WhatsApp</Button>
    ) : (
      <Button full icon="device-mobile" disabled={!ready} onPress={() => void f.call()} testID="call-venue">Call them</Button>
    )
  ) : undefined;

  const tillyLine = route === "whatsapp"
    ? `Before I book: ${size} ${size === 1 ? "person" : "people"}, ${dayText(day)} at ${clock(time)}, ${venue}. I'll send them this on WhatsApp:`
    : route === "self_whatsapp"
      ? why === "self" ? `Here's a message for ${venue}, ready for your WhatsApp:`
        : why === "soon" ? "It's too close to the time for me to ask on WhatsApp. Send this from yours:"
        : words.fromYourWhatsApp(venue)
      : route === "call_self"
        ? why === "soon" ? "It's too close to the time for me to ask on WhatsApp. Call them. Here's what to say:" : `${venue} books by phone. Here's what to say:`
        : `We don't have a number for ${venue}. Try the runner-up, or walk in.`;

  return (
    <Screen testID="plan-booking" bottom={bottom}>
      <PlanHeader title="Booking" sub={sub} onBack={back} />
      <Swap k="form">
      {f.testMode ? <View style={{ marginBottom: 10 }}><Badge tone="warning" icon="info">Test mode: nothing is sent</Badge></View> : null}
      {newName ? <View testID="new-name" style={{ marginBottom: 10 }}><Notice tone="plain">{newName}</Notice></View> : null}
      <TillyBubble tint showName={false}>{tillyLine}</TillyBubble>

      {route === "whatsapp" || route === "self_whatsapp" ? (
        <Card style={{ marginTop: 14, overflow: "hidden" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c["surface-2"] }}>
            <Text variant="caption" weight={700}>{route === "whatsapp" ? `To ${venue} (their WhatsApp)` : `From you to ${venue}`}</Text>
          </View>
          <View style={{ padding: 14 }}>
            <View style={{ backgroundColor: c["success-soft"], borderRadius: 16, borderTopLeftRadius: 6, padding: 12 }}>
              <Text variant="body" testID="request-text">{route === "whatsapp" ? tillyRequest(details) : selfRequest(details)}</Text>
            </View>
          </View>
        </Card>
      ) : null}
      {route === "call_self" ? (
        <View testID="call-script"><Card flat style={{ marginTop: 14, padding: 16, gap: 8 }}>
          <Text variant="label">{place?.phone ?? ""}</Text>
          {callScript(details).map((l, i) => (
            <Text key={i} variant="body">{`${i + 1}. ${l}`}</Text>
          ))}
        </Card></View>
      ) : null}

      <SectionLabel>The details</SectionLabel>
      <Text variant="label">Time</Text>
      <View style={{ marginTop: 8 }}>
        <ChipRow scroll label="Time">
          {times.map((t) => <Chip key={t} size="sm" selected={t === time} onPress={() => f.setTime(t)}>{clock(t)}</Chip>)}
        </ChipRow>
      </View>
      {window ? <Text variant="caption" color="muted" style={{ marginTop: 4 }}>{`Inside your window, ${windowText(window, day)}.`}</Text> : null}
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14, minHeight: 48 }}>
        <Text variant="label" style={{ flex: 1 }}>Party size</Text>
        <Stepper value={size} min={1} max={40} onChange={f.setSize} noun="person" testID="party-size" />
      </View>
      <View style={{ marginTop: 8, gap: 10 }}>
        <TextField label="Name on the booking" value={name} onChangeText={f.setName} maxLength={40} testID="booking-name" error={name.trim() ? undefined : "Add a name for the table."} />
        <TextField label="Notes for the venue (optional)" value={notes} onChangeText={f.setNotes} maxLength={140} placeholder="Birthday, a high chair, a quiet table" />
      </View>
      <Card flat style={{ marginTop: 14, paddingHorizontal: 16, paddingVertical: 4 }}>
        {[
          ["Party size", `${size} ${size === 1 ? "person" : "people"}`],
          ["Time", `${clock(time)}${window ? ` (window ${windowText(window, day)})` : ""}`],
          ["Deposit", route === "whatsapp" ? "None asked. If they ask for one, I check with you first." : "Ask them when you book"],
          ["Name on booking", details.name || "Not set"],
        ].map(([k, v]) => <Row key={k} title={v!} detail={k} />)}
      </Card>
      <View style={{ marginTop: 12 }}>
        <Notice tone="plain" icon="arrow-counter-clockwise">You can cancel any time before they confirm. Nothing is charged.</Notice>
      </View>
      {/* The tap shows at once; "booked" waits for the server (M8-04). */}
      {busy && opened && route !== "whatsapp" ? <Text variant="caption" color="muted" style={{ marginTop: 10 }} testID="booking-sending" aria-live={liveOnWeb()}>{SAVING}</Text> : null}
      {err ? <View style={{ marginTop: 12 }}><Notice tone="error">{err}</Notice></View> : null}
      {opened ? <Text variant="caption" color="muted" style={{ marginTop: 10 }}>When they answer, tap how it went so your crew knows.</Text> : null}
      </Swap>
      <CantMakeIt plan={plan} onChanged={() => void q.refresh()} />
    </Screen>
  );
}
