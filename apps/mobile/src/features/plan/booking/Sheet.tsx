/**
 * The booking sheet (UI plan 2.6, rows B1 to B3, B13 and B14). It opens filled in from a place page, Tilly's
 * answer, It's on and the weekend plan, shows what the venue will read, and sends only on "Send request".
 *
 * - The card of what you are booking shows the same reasons the card showed (at most 2).
 * - "How the ask is sent" (GD-18): Tilly on WhatsApp only to a number our team confirmed by phone; any other
 *   venue gets "Send it from my WhatsApp" or "Call them", with the words written.
 * - A place that takes no bookings of this kind (walk-ins, tickets, its own site, or not known) gets no form,
 *   whoever opened the sheet: one line says how it is (`takes.ts`).
 * - Refused before sending, with the reason and a way that still works: too close to the time, outside the
 *   desk's hours, no number the desk confirmed. A late request says "We'll send at 9:00am."
 * - Offline: "You're offline. Nothing was sent." The button waits, and nothing is kept to send later.
 * - After a self route: "They said yes" / "They said no" (built, kept).
 *
 * It shares its state with the built full screen through `useBookingForm.ts`.
 */
import { isMadeUpVenueName, MADE_UP_VENUE } from "@tonightly/contracts";
import { Illustration, formatClock } from "@tonightly/ui-native";
import { Button, Chip, ChipRow, Field, GroupedList, Icon, Notice, Sheet, Stepper, Text, useTheme } from "@tonightly/ui-native/v2";
import { useRouter } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { openOut } from "@/src/features/place/sheets";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { artFor } from "../logic/huddle";
import { addDays, dayChoices, dayOf, dayText, minutesOf } from "../logic/time";
import type { Place } from "../logic/types";
import { closeBookingSheet, registerBookingHost, useBookingSnap, visibleReasons, type BookingItem } from "./item";
import { BOOKING_RULES, QUEUED_TEXT, hasAnyChannel, type BookingRules } from "./logic";
import { reachWays } from "./Reach";
import { useBookingForm, type BookingForm } from "./useBookingForm";
import { bookingWay, friendLines, noFormLine } from "./takes";
import { useBookingWords } from "./words";
import { Swap } from "../ui/swap";
import { FieldsSkeleton } from "../ui/skeletons";
import { liveOnWeb, SAVING } from "../ui/say";

/** Every half hour from 5:00pm to 10:30pm, for a booking made outside a plan (no window to stay inside). */
const SOLO_TIMES = Array.from({ length: 12 }, (_, i) => 17 * 60 + i * 30);

/** Tonight until 6:00pm, then tomorrow: the day a booking from a place page starts on. */
function startDay(now: number): string {
  const today = dayOf(new Date(now));
  return minutesOf(new Date(now).toISOString(), today) >= 18 * 60 ? addDays(today, 1) : today;
}

/** Put once on each screen that can open the sheet. The newest one draws it. */
export function BookingSheetHost({ rules }: { rules?: BookingRules }) {
  const snap = useBookingSnap();
  const [id] = useState(() => Symbol("booking-host"));
  useEffect(() => registerBookingHost(id), [id]);
  if (!snap.item || snap.top !== id) return null;
  return <BookingSheet key={snap.seq} item={snap.item} rules={rules} onClose={closeBookingSheet} />;
}

export function BookingSheet({ item, onClose, rules = BOOKING_RULES }: { item: BookingItem; onClose: () => void; rules?: BookingRules }) {
  const api = useApi();
  const words = useBookingWords();
  const [loaded, setLoaded] = useState<{ id: string; place: Place | null } | null>(null);
  useEffect(() => {
    if (item.place !== undefined || !item.placeId) return;
    const id = item.placeId;
    let live = true;
    api.call("getPlace", { params: { placeId: id } }).then((r) => live && setLoaded({ id, place: r.place })).catch(() => live && setLoaded({ id, place: null }));
    return () => {
      live = false;
    };
  }, [api, item.place, item.placeId]);
  const place: Place | null | undefined = item.place !== undefined ? item.place : !item.placeId ? null : loaded?.id === item.placeId ? loaded.place : undefined;
  return (
    <Sheet open title="Booking" detent="large" grouped onClose={onClose}>
      <View testID="plan-booking" style={{ paddingBottom: 12 }}>
        <Swap k={place === undefined ? "checking" : "known"}>
        {place === undefined ? (
          <View style={{ padding: 16 }}><FieldsSkeleton label={`Checking how ${item.venue} takes bookings`} testID="booking-checking" /></View>
        ) : item.plan && !item.plan.organiser ? (
          <View style={{ padding: 16, gap: 12 }}>
            {(place?.bookingNote ? [place.bookingNote] : friendLines(place, item.venue, words.organiserBooks)).map((l) => <Notice key={l} tone="plain">{l}</Notice>)}
          </View>
        ) : (
          <Body item={item} place={place} rules={rules} onClose={onClose} />
        )}
        </Swap>
      </View>
    </Sheet>
  );
}

function Body({ item, place, rules, onClose }: { item: BookingItem; place: Place | null; rules: BookingRules; onClose: () => void }) {
  const router = useRouter();
  const s = useSession();
  const [done, setDone] = useState<"yes" | "no" | null>(null);
  const plan = item.plan ?? null;
  const me = s.status === "signedIn" ? s.user : null;
  const [today] = useState(() => startDay(Date.now()));
  const day = plan?.day ?? item.day ?? today;
  const f = useBookingForm({
    place, venue: item.venue, day, window: plan?.window ?? null, planId: plan?.id ?? null, pitchId: plan?.pitchId ?? null, decision: plan?.decision ?? null,
    size0: plan?.size ?? item.size ?? 2, name0: plan?.name ?? item.name ?? me?.firstName ?? "", self: !!item.self,
    times: plan?.window ? undefined : SOLO_TIMES, time0: item.time ?? null, strict: true, rules,
    onSent: () => {
      onClose();
      if (plan) router.push(`/plan/${plan.id}/booking` as never);
    },
    onOwn: setDone,
  });

  // One block at a time, faded in when it changes (M6-06).
  const view = () => {
    // pt4: a real place in the friends' test can be saved and planned, never booked.
    if (place?.bookingNote) return { k: "not-in-test", body: <NotInTest item={item} note={place.bookingNote} onClose={onClose} /> };
    const noForm = noFormLine(place, item.venue);
    if (place && noForm) return { k: "no-form", body: <NoForm item={item} place={place} line={noForm} onClose={onClose} /> };
    if (!f.routeKnown) return { k: "checking", body: <View style={{ padding: 16 }}><FieldsSkeleton label={`Checking how ${item.venue} takes bookings`} testID="booking-checking" /></View> };
    if (done) return { k: "done", body: <Done outcome={done} venue={item.venue} item={item} onClose={onClose} /> };
    // The venue's way of taking bookings could not be read, or there is none: say so and give the ways that work.
    if (!place || f.optInFailed || f.route === "none") return { k: "cant", body: <CantBook item={item} place={place} f={f} onClose={onClose} /> };
    return { k: "form", body: <Form item={item} place={place} f={f} onClose={onClose} /> };
  };
  const { k, body } = view();
  return <Swap k={k}>{body}</Swap>;
}

/* ---------------- the venue card with its reasons ---------------- */

function VenueCard({ item }: { item: BookingItem }) {
  const art = artFor(item.category, item.placeId ?? item.venue);
  const reasons = visibleReasons(item);
  const c = useTheme().colors;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 8, padding: 12, borderRadius: 16, backgroundColor: c["sheet-row"], flexDirection: "row", gap: 12, alignItems: "center" }} testID="booking-venue">
      <Illustration kind={art.kind} variant={art.variant} style={{ width: 56, height: 56, borderRadius: 12 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{item.venue}</Text>
        {isMadeUpVenueName(item.venue) ? <Text variant="footnote" color="text-2">{MADE_UP_VENUE}</Text> : null}
        {reasons.map((r) => (
          <View key={r} style={{ flexDirection: "row", gap: 6, alignItems: "center" }} testID="booking-reason">
            <Icon name="check-circle" size={14} fill color={c.success} />
            <Text variant="footnote" color="text-2" style={{ flex: 1 }}>{r}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const Head = ({ children }: { children: string }) => (
  <View style={{ paddingHorizontal: 32, paddingTop: 20, paddingBottom: 6 }}><Text variant="footnote" color="text-muted" weight={600}>{children}</Text></View>
);

function RowBox({ children }: { children: ReactNode }) {
  return <View style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>{children}</View>;
}

/* ---------------- the form ---------------- */

function Form({ item, place, f, onClose }: { item: BookingItem; place: Place; f: BookingForm; onClose: () => void }) {
  const { route, size, time, times, day, name } = f;
  const hasPlan = f.hasPlan;
  const words = useBookingWords();
  const venue = item.venue;
  const refusal = hasPlan && route !== "whatsapp" ? words.planRefusal(f.block, venue) : null;
  const note = hasPlan ? words.planNote(venue) : null;
  const how = route === "whatsapp"
    ? { title: `Tilly sends it on WhatsApp to ${venue}`, sub: "Our team confirmed their number by phone." }
    : route === "self_whatsapp"
      ? { title: "Send it from my WhatsApp", sub: "Tilly writes it, you tap send." }
      : { title: `Call ${venue}`, sub: "Tilly writes what to say." };
  const ways = otherWays(place);

  return (
    <View>
      <VenueCard item={item} />
      {f.testMode ? <View style={{ marginHorizontal: 16, marginTop: 12 }}><Notice tone="warning" icon="info">Test mode: nothing is sent</Notice></View> : null}

      <View style={{ marginTop: 16 }}>
        <GroupedList inset={16}>
          <RowBox>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Text variant="body-lg" style={{ flex: 1 }}>Party size</Text>
              <Stepper value={size} min={1} max={40} onChange={f.setSize} label="Party size" format={(n) => `${n} ${n === 1 ? "person" : "people"}`} />
            </View>
          </RowBox>
          {!hasPlan ? (
            <RowBox>
              <Text variant="body-lg">Day</Text>
              <ChipRow label="Day">
                {dayChoices(new Date()).map((o) => <Chip key={o.day} size="sm" selected={o.day === day} onPress={() => f.setDay(o.day)}>{o.label}</Chip>)}
              </ChipRow>
            </RowBox>
          ) : null}
          <RowBox>
            <Text variant="body-lg">{`Time, ${dayText(day)}`}</Text>
            <ChipRow scroll={hasPlan} label="Time">
              {times.map((t) => <Chip key={t} size="sm" selected={t === time} onPress={() => f.setTime(t)}>{formatClock(t)}</Chip>)}
            </ChipRow>
          </RowBox>
          <RowBox>
            <Field label="Name on the booking" value={name} onChangeText={f.setName} maxLength={40} testID="booking-name" error={name.trim() ? undefined : "Add a name for the table."} />
          </RowBox>
          <RowBox>
            <Field label="Notes for the venue (optional)" value={f.notes} onChangeText={f.setNotes} maxLength={140} placeholder="Birthday, a high chair, a quiet table" />
          </RowBox>
        </GroupedList>
      </View>

      <Head>{words.howHeading}</Head>
      <View style={{ marginHorizontal: 16, gap: 8 }}>
        <GroupedList inset={16}>
          <RowBox>
            <View testID="how-sent"><Text variant="headline">{how.title}</Text></View>
            <Text variant="footnote" color="text-2">{how.sub}</Text>
          </RowBox>
        </GroupedList>
        {!hasPlan ? (
          <Notice tone="plain">{words.soloNote(venue)}</Notice>
        ) : refusal ? (
          <View testID="refusal"><Notice tone="warning">{refusal}</Notice></View>
        ) : note ? (
          <Notice tone="plain">{note}</Notice>
        ) : null}
        {hasPlan && route === "whatsapp" && f.queued ? (
          <View testID="queued"><Notice tone="info" icon="clock">{`It's late. We'll send at ${QUEUED_TEXT}.`}</Notice></View>
        ) : null}
      </View>

      <Head>{`What ${venue} reads`}</Head>
      <View style={{ marginHorizontal: 16 }}>
        <GroupedList inset={16}>
          <RowBox>
            {f.text ? <View testID="request-text"><Text variant="body-lg">{f.text}</Text></View> : null}
            {f.script ? (
              <View testID="call-script" style={{ gap: 6 }}>
                {place.phone ? <Text variant="headline">{place.phone}</Text> : null}
                {f.script.map((l, i) => <Text key={i} variant="body-lg">{`${i + 1}. ${l}`}</Text>)}
              </View>
            ) : null}
          </RowBox>
        </GroupedList>
      </View>

      <View style={{ marginHorizontal: 16, marginTop: 16, gap: 8 }}>
        <Notice tone="plain" icon="info">Nothing is charged. You can cancel any time before they confirm.</Notice>
        {f.busy && f.opened && route !== "whatsapp" ? <View testID="booking-sending" aria-live={liveOnWeb()}><Text variant="footnote" color="text-muted">{SAVING}</Text></View> : null}
        {f.offline ? <View testID="offline"><Notice tone="warning" icon="wifi-slash">You're offline. Nothing was sent.</Notice></View> : null}
        {f.err ? <Notice tone="error">{f.err}</Notice> : null}
        {f.opened && words.afterOwn(hasPlan) ? <Text variant="footnote" color="text-muted">{words.afterOwn(hasPlan)}</Text> : null}
      </View>

      <Dock item={item} f={f} onClose={onClose} />
      {ways.length ? <OtherWays place={place} /> : null}
      {!hasPlan && item.onPlan ? (
        <View style={{ marginHorizontal: 16, marginTop: 16, gap: 8 }}>
          <Text variant="headline">Going with friends?</Text>
          <Text variant="footnote" color="text-2">{words.withFriends}</Text>
          <Button kind="tinted" icon="users-three" full onPress={() => { onClose(); item.onPlan?.(); }}>Plan this with friends</Button>
        </View>
      ) : null}
    </View>
  );
}

/** The one action, by route: Send request, or the venue's own channel and then "They said yes / no". */
function Dock({ f, onClose }: { item: BookingItem; f: BookingForm; onClose: () => void }) {
  const { route, ready, busy, opened } = f;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 16, gap: 8 }}>
      {route === "whatsapp" ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <Button kind="plain" onPress={onClose}>Not now</Button>
          <View style={{ flex: 1 }} testID="send-request">
            <Button full icon="paper-plane-tilt" disabled={!ready || busy || f.offline} onPress={() => void f.send()}>{busy ? "Sending…" : "Send request"}</Button>
          </View>
        </View>
      ) : opened ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }} testID="they-said-no"><Button kind="tinted" full disabled={busy} onPress={() => void f.own("no")}>They said no</Button></View>
          <View style={{ flex: 1 }} testID="they-said-yes"><Button full disabled={busy} onPress={() => void f.own("yes")}>They said yes</Button></View>
        </View>
      ) : route === "self_whatsapp" ? (
        <View testID="message-venue"><Button full icon="chat-circle-text" disabled={!ready} onPress={() => void f.openWhatsApp()}>Message them on WhatsApp</Button></View>
      ) : (
        <View testID="call-venue"><Button full disabled={!ready} onPress={() => void f.call()}>Call them</Button></View>
      )}
    </View>
  );
}

/* ---------------- the venue's other channels ---------------- */

function igHandle(place: Place): string {
  return (place.instagram ?? "").replace(/^@/, "").replace(/[^A-Za-z0-9._]/g, "");
}

function otherWays(place: Place): Array<{ label: string; url: string }> {
  const out: Array<{ label: string; url: string }> = [];
  if (place.website) out.push({ label: "Open their website", url: place.website });
  if (igHandle(place)) out.push({ label: "Message them on Instagram", url: `https://www.instagram.com/${igHandle(place)}/` });
  return out;
}

function OtherWays({ place }: { place: Place }) {
  const analytics = useAnalytics();
  const [failed, setFailed] = useState(false);
  const track = (kind: "venue_site") => analytics.track("outbound_link_tapped", { kind, affiliate: false }, { placeId: place.id });
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, gap: 8 }}>
      {otherWays(place).map((w) => (
        <Button key={w.label} kind="tinted" full onPress={() => void openOut(w.url, "venue_site", track).then((ok) => setFailed(!ok))}>{w.label}</Button>
      ))}
      {failed ? <Notice tone="error">That link didn't open on this phone.</Notice> : null}
    </View>
  );
}

/* ---------------- can't book through Plansy ---------------- */

function NotInTest({ item, note, onClose }: { item: BookingItem; note: string; onClose: () => void }) {
  return (
    <View style={{ gap: 12, padding: 16 }} testID="not-in-test">
      <Notice tone="plain" icon="info">{note}</Notice>
      {item.onPlan ? <Button kind="tinted" icon="users-three" full onPress={() => { onClose(); item.onPlan?.(); }}>Plan this with friends</Button> : null}
    </View>
  );
}

/** A place with no form of ours: what is so, then only the ways that are real for it. */
function NoForm({ item, place, line, onClose }: { item: BookingItem; place: Place; line: string; onClose: () => void }) {
  const router = useRouter();
  const analytics = useAnalytics();
  const [failed, setFailed] = useState(false);
  const plan = item.plan ?? null;
  const way = bookingWay(place.bookingMethod);
  // Every way we have, whatever way it books: a walk-in place can be asked how full it is (`Reach.tsx` has the rule).
  const ways = reachWays(place);
  const links = ways.filter((w) => w.key === "site" || w.key === "instagram");
  const track = (kind: "venue_site" | "phone_call") => analytics.track("outbound_link_tapped", { kind, affiliate: false }, { placeId: place.id });
  const go = (url: string, kind: "venue_site" | "phone_call") => void openOut(url, kind, () => track(kind)).then((ok) => setFailed(!ok));
  return (
    <View style={{ gap: 12, padding: 16 }} testID="no-form">
      <VenueCardInline item={item} />
      <Notice tone="plain" icon="info">{line}</Notice>
      {way === "own_site" && !place.website ? <Text variant="footnote" color="text-2">We don't have the link to it yet.</Text> : null}
      {ways.filter((w) => w.key === "call" || w.key === "whatsapp").map((w) => <Button key={w.key} kind="tinted" full onPress={() => go(w.url, "phone_call")}>{w.label}</Button>)}
      {links.map((w, i) => (
        <Button key={w.label} kind={way === "own_site" && i === 0 && place.website ? undefined : "tinted"} full onPress={() => go(w.url, "venue_site")}>{w.label}</Button>
      ))}
      {failed ? <Notice tone="error">That didn't open on this phone.</Notice> : null}
      {/* A table got another way is still the plan's: it is saved on the booking page. */}
      {plan ? <View testID="save-booked"><Button kind="tinted" full onPress={() => { onClose(); router.push(`/plan/${plan.id}/booking` as never); }}>Booked it? Save it here</Button></View> : null}
      {item.onPlan ? <Button kind="tinted" icon="users-three" full onPress={() => { onClose(); item.onPlan?.(); }}>Plan this with friends</Button> : null}
    </View>
  );
}

function CantBook({ item, place, f, onClose }: { item: BookingItem; place: Place | null; f: BookingForm; onClose: () => void }) {
  const analytics = useAnalytics();
  const [failed, setFailed] = useState(false);
  const venue = item.venue;
  const router = useRouter();
  const words = useBookingWords();
  const plan = item.plan ?? null;
  const noNumber = place && !place.whatsapp && !place.phone ? words.noNumber(venue) : null;
  const noChannel = words.noChannel(!!plan);
  const track = (kind: "venue_site" | "phone_call") => analytics.track("outbound_link_tapped", { kind, affiliate: false }, place ? { placeId: place.id } : undefined);
  const any = hasAnyChannel(place);
  return (
    <View style={{ gap: 12, padding: 16 }} testID="cant-book">
      <VenueCardInline item={item} />
      <Notice tone="warning">{noNumber ?? `We can't book ${venue} through Plansy yet. Call them or message them yourself.`}</Notice>
      {place?.whatsapp ? <Button full icon="chat-circle-text" onPress={() => void f.openWhatsApp()}>Message them on WhatsApp</Button> : null}
      {place?.phone ? <Button kind="tinted" full onPress={() => void f.call()}>Call them</Button> : null}
      {place ? otherWays(place).map((w) => (
        <Button key={w.label} kind="tinted" full onPress={() => void openOut(w.url, "venue_site", track).then((ok) => setFailed(!ok))}>{w.label}</Button>
      )) : null}
      {!any && noChannel ? <Notice tone="plain">{noChannel}</Notice> : null}
      {/* A table got another way is saved on the booking step, as for a place that is shut. */}
      {plan && words.noNumber(venue) && f.route === "none" ? (
        <View testID="save-booked"><Button full onPress={() => { onClose(); router.push(`/plan/${plan.id}/booking` as never); }}>Booked it? Save it here</Button></View>
      ) : null}
      {failed ? <Notice tone="error">That link didn't open on this phone.</Notice> : null}
      {f.err ? <Notice tone="error">{f.err}</Notice> : null}
      {item.onPlan ? <Button kind="tinted" icon="users-three" full onPress={() => { onClose(); item.onPlan?.(); }}>Plan this with friends</Button> : null}
    </View>
  );
}

function VenueCardInline({ item }: { item: BookingItem }) {
  return <View style={{ marginHorizontal: -16, marginTop: -8 }}><VenueCard item={item} /></View>;
}

/* ---------------- after a self route with no plan to record it in ---------------- */

function Done({ outcome, venue, item, onClose }: { outcome: "yes" | "no"; venue: string; item: BookingItem; onClose: () => void }) {
  return (
    <View style={{ gap: 12, padding: 16 }} testID="booking-done">
      <Notice tone={outcome === "yes" ? "success" : "plain"}>
        {outcome === "yes"
          ? `Good news. Plansy keeps a booking only inside a plan, so this one isn't saved here. Tell your crew the table at ${venue} is sorted.`
          : `That's fine. ${venue} can't take it, so try another place.`}
      </Notice>
      {item.onPlan ? <Button kind="tinted" icon="users-three" full onPress={() => { onClose(); item.onPlan?.(); }}>Plan this with friends</Button> : null}
      <Button full onPress={onClose}>Done</Button>
    </View>
  );
}
