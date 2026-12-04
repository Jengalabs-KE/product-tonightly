/** The place and event pages' sheets: how to book, pitch to a plan, and report a problem. */
import type { Client, ResponseOf } from "@tonightly/contracts";
import { Button, Chip, ChipRow, Notice, Sheet, Text, TextField } from "@tonightly/ui-native";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { isMissingRoute } from "../explore/hub/call";
import type { ListingReportReason } from "../explore/hub/routes";
import { useHubSource } from "../explore/hub/useHub";
import { bookingWords, brandWords } from "../explore/hub/words";
import { planDay } from "../explore/hub/time";

type Place = ResponseOf<"getPlace">["place"];
type PlanSummary = ResponseOf<"listPlans">["plans"][number];

/** "+254 712 345 678" for a Kenyan number; other numbers as given. */
export function phoneWords(phone: string): string {
  const d = phone.replace(/[^\d+]/g, "");
  const m = /^\+254(\d{3})(\d{3})(\d{3})$/.exec(d);
  return m ? `+254 ${m[1]} ${m[2]} ${m[3]}` : phone;
}

/** wa.me wants digits only. */
export function waLink(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(text)}`;
}

/** Opens an outside link and tracks it (outbound_link_tapped). Only http(s), tel and the map apps. */
export type Outbound = "ticket" | "venue_site" | "menu" | "directions" | "ride" | "phone_call";

export async function openOut<K extends Outbound>(url: string, kind: K, track: (k: K) => void): Promise<boolean> {
  if (!/^(https?:|tel:|geo:|maps:)/i.test(url)) return false;
  track(kind);
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}

export function directionsUrl(lat: number, lng: number, name: string, os: string): string {
  const q = `${lat},${lng}`;
  if (os === "ios") return `maps:?daddr=${q}&q=${encodeURIComponent(name)}`;
  if (os === "android") return `geo:${q}?q=${q}(${encodeURIComponent(name)})`;
  return `https://www.openstreetmap.org/directions?to=${q}`;
}

/**
 * Book (F-3 step 4). Tilly books for a group inside a plan (B29). From a place page, the person
 * books with the venue directly: we show the venue's own channels, and say who does what.
 */
export function BookSheet({ open, onClose, place, onPlan }: { open: boolean; onClose: () => void; place: Place; onPlan: () => void }) {
  const analytics = useAnalytics();
  const [failed, setFailed] = useState(false);
  // The place's ID rides on the event: Trending now counts a tap only for an item it can name.
  const track = (kind: "venue_site" | "phone_call") => analytics.track("outbound_link_tapped", { kind, affiliate: false }, { placeId: place.id });
  const how = bookingWords(place.bookingMethod);
  const msg = `Hi ${place.name}, I found you on Plansy. Do you have a table for `;
  const go = async (url: string, kind: "venue_site" | "phone_call") => setFailed(!(await openOut(url, kind, track)));
  const instagram = (place.instagram ?? "").replace(/^@/, "").replace(/[^A-Za-z0-9._]/g, "");
  const hasAny = place.whatsapp || place.phone || place.website || instagram;
  return (
    <Sheet open={open} title={`Book ${place.name}`} onClose={onClose}>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        {place.bookingMethod === "walk_in" ? (
          <Notice tone="plain" icon="info">This place doesn't take bookings. Walk in, or contact them below.</Notice>
        ) : how ? (
          <Text variant="body" color="text-2">{`${how}. You book with the venue directly; Plansy doesn't take a fee or a deposit here.`}</Text>
        ) : null}
        {place.whatsapp ? <Button variant="whatsapp" icon="whatsapp-logo" full onPress={() => void go(waLink(place.whatsapp!, msg), "phone_call" /* no "whatsapp" kind in the tracking plan yet: B32 request */)}>Message on WhatsApp</Button> : null}
        {place.phone ? <Button variant="secondary" full onPress={() => void go(`tel:${place.phone!.replace(/[^\d+]/g, "")}`, "phone_call")}>{`Call ${phoneWords(place.phone)}`}</Button> : null}
        {place.website ? <Button variant="secondary" full onPress={() => void go(place.website!, "venue_site")}>Open their website</Button> : null}
        {instagram ? <Button variant="secondary" full onPress={() => void go(`https://www.instagram.com/${instagram}/`, "venue_site")}>Message them on Instagram</Button> : null}
        {!hasAny ? <Notice tone="warning" icon="warning">We don't have a way to book this place yet. Try calling on the day, or plan with friends and pick another spot.</Notice> : null}
        {failed ? <Notice tone="error" icon="warning-circle">That link didn't open on this phone.</Notice> : null}
        <View style={{ height: 1, marginVertical: 4 }} />
        <Text variant="label" heading>Going with friends?</Text>
        <Text variant="body" color="text-2">Start a plan: your crew votes, and Tilly asks the venue for the table when it's decided.</Text>
        <Button variant="glow" icon="users-three" full onPress={onPlan}>Plan this with friends</Button>
      </View>
    </Sheet>
  );
}

const OPEN = new Set(["gathering", "voting"]);

/** Plans the person can pitch into now. */
export function pitchablePlans(plans: readonly PlanSummary[]): PlanSummary[] {
  return plans.filter((p) => OPEN.has(p.status) && p.myState !== "out");
}

/** Pitch to a live plan (F-3 step 4, "Suggest to plan"). The warning is private to the pitcher. */
export function PitchSheet({ open, onClose, plans, target, name, source }: {
  open: boolean;
  onClose: () => void;
  plans: PlanSummary[];
  target: { placeId: string } | { eventId: string };
  name: string;
  source: "search" | "feed" | "right_now" | "saved" | "link_paste";
}) {
  const api = useApi();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<{ planId: string; warning: string | null; left: number | null; replaced: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setDone(null);
    setError(null);
    onClose();
  };
  const pitch = async (planId: string) => {
    setBusy(planId);
    setError(null);
    try {
      const r = await api.call("createPitch", { params: { planId }, body: { ...target, source } });
      setDone({ planId, warning: r.warning ? brandWords(r.warning) : null, left: r.allowance.left, replaced: !!r.replacedPitchId });
    } catch (e) {
      setError(brandWords(messageFor(e)));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet open={open} title={`Pitch ${name}`} onClose={close}>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        {done ? (
          <>
            <Notice tone="success" icon="check-circle">{`Pitched. Your crew can vote on it now.${done.left !== null ? ` ${done.left} pitch${done.left === 1 ? "" : "es"} left.` : ""}`}</Notice>
            {done.replaced ? <Notice tone="plain" icon="info">Your oldest pitch in this plan was taken off to make room.</Notice> : null}
            {done.warning ? <Notice tone="warning" icon="warning">{`Only you see this: ${done.warning}`}</Notice> : null}
            <Button full onPress={() => { onClose(); router.push(`/plan/${done.planId}` as never); }}>Open the plan</Button>
          </>
        ) : (
          <>
            <Text variant="body" color="text-2">Pick the plan. Everyone in it sees the pitch; your private needs stay private.</Text>
            {plans.map((p) => (
              <Button key={p.id} variant="secondary" full loading={busy === p.id} disabled={!!busy} onPress={() => void pitch(p.id)} testID={`pitch-to-${p.id}`}>
                {`${p.title ?? "Your plan"} · ${p.planDate ? planDay(p.planDate) : "day to agree"} · ${p.memberCount} in`}
              </Button>
            ))}
            <Text variant="label" heading style={{ marginTop: 6 }}>Or a different night?</Text>
            <Button variant="ghost" icon="users-three" full disabled={!!busy} onPress={() => { close(); router.push(`/plans?${"placeId" in target ? `placeId=${target.placeId}` : `eventId=${target.eventId}`}` as never); }} testID="start-new-plan">
              Start a new plan with this
            </Button>
            {error ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

const REASONS: Array<{ key: ListingReportReason; label: string }> = [
  { key: "wrong_info", label: "Wrong hours, price or details" },
  { key: "closed", label: "Closed for good" },
  { key: "duplicate", label: "Listed twice" },
  { key: "unsafe", label: "Not safe" },
  { key: "offensive", label: "Offensive or fake" },
  { key: "other", label: "Something else" },
];

/** B30's report reasons, until reports take a place or event (B13 request). */
const AS_REASON: Record<ListingReportReason, string> = { wrong_info: "other", closed: "other", duplicate: "spam", unsafe: "safety", offensive: "fake", other: "other" };

/** "Report a problem" (C11): bottom of the place and event pages. */
export function ReportSheet({ open, onClose, target, name }: { open: boolean; onClose: () => void; target: { kind: "place" | "event"; id: string }; name: string }) {
  const src = useHubSource();
  const session = useSession();
  const router = useRouter();
  const [reason, setReason] = useState<ListingReportReason | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "not_yet" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!reason) return;
    setState("sending");
    try {
      await src.hub("createReport", { body: { targetType: target.kind, targetId: target.id, reason: AS_REASON[reason], note: [`listing:${reason}`, note.trim()].filter(Boolean).join(" · ").slice(0, 500) } });
      setState("sent");
    } catch (e) {
      // Reports take Takes, comments and people today; places and events are asked for (B30).
      if (isMissingRoute(e) || (e as { status?: number }).status === 400) setState("not_yet");
      else {
        setError(brandWords(messageFor(e)));
        setState("error");
      }
    }
  };
  const close = () => {
    setState("idle");
    setReason(null);
    setNote("");
    onClose();
  };
  return (
    <Sheet open={open} title="Report a problem" onClose={close}>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        {session.status !== "signedIn" ? (
          <>
            <Text variant="body" color="text-2">Sign in to report a problem, so our team can ask you about it if needed.</Text>
            <Button full onPress={() => { close(); router.push("/welcome"); }}>Sign in</Button>
          </>
        ) : state === "sent" ? (
          <Notice tone="success" icon="check-circle">Thanks. Our team checks every report, usually within a day.</Notice>
        ) : state === "not_yet" ? (
          <Notice tone="plain" icon="info">{`We couldn't send this yet: reports about ${target.kind === "place" ? "places" : "events"} open soon. Nothing was sent.`}</Notice>
        ) : (
          <>
            <Notice tone="plain" icon="info">{`Reports about ${target.kind === "place" ? "places" : "events"} are being switched on. If yours can't be sent yet, we'll say so straight away and nothing is kept.`}</Notice>
            <Text variant="body" color="text-2">{`What's wrong with ${name}?`}</Text>
            <ChipRow label="What's wrong">
              {REASONS.map((r) => <Chip key={r.key} selected={reason === r.key} onPress={() => setReason(r.key)}>{r.label}</Chip>)}
            </ChipRow>
            <TextField label="Anything to add? (optional)" value={note} onChangeText={setNote} maxLength={400} multiline placeholder="For example: closes at 10pm on Sundays now" />
            <Text variant="caption" color="muted">Don't include phone numbers or anyone's personal details.</Text>
            {state === "error" && error ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
            <Button full disabled={!reason} loading={state === "sending"} onPress={() => void send()} testID="report-send">Send report</Button>
          </>
        )}
      </View>
    </Sheet>
  );
}

export type { Place, PlanSummary, Client };
