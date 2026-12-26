/** The place and event pages' sheets: how to book, pitch to a plan, and report a problem. */
import {
  LISTING_NOTE_MAX, LISTING_REPORT_REASONS, VENUE_TERMS, VENUE_TERMS_NOT_FINAL, VENUE_TERMS_VERSION, webLink,
  type ListingKind, type ListingReportReason, type PageClaimRole, type ResponseOf,
} from "@tonightly/contracts";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { Button, Chip, ChipRow, Field, Notice, Sheet, Switch, Text, space } from "@/src/ui";
import { isMissingRoute } from "../explore/hub/call";
import { bookingWords, brandWords } from "../explore/hub/words";
import { planDay } from "../explore/hub/time";
import { useBookingWords } from "../plan/booking/words";
import { ReportFields } from "./ReportFields";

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
  const words = useBookingWords();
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
      <View style={{ gap: space[3], padding: space.gutter }}>
        {place.bookingMethod === "walk_in" ? (
          <Notice tone="plain" icon="info">This place doesn't take bookings. Walk in, or contact them below.</Notice>
        ) : how ? (
          <Text variant="body" color="text-2">{`${how}. You book with the venue directly; Plansy doesn't take a fee or a deposit here.`}</Text>
        ) : null}
        {place.whatsapp ? <Button kind="tinted" icon="whatsapp-logo" full onPress={() => void go(waLink(place.whatsapp!, msg), "phone_call" /* no "whatsapp" kind in the tracking plan yet: B32 request */)}>Message on WhatsApp</Button> : null}
        {place.phone ? <Button kind="tinted" full onPress={() => void go(`tel:${place.phone!.replace(/[^\d+]/g, "")}`, "phone_call")}>{`Call ${phoneWords(place.phone)}`}</Button> : null}
        {place.website ? <Button kind="tinted" full onPress={() => void go(place.website!, "venue_site")}>Open their website</Button> : null}
        {instagram ? <Button kind="tinted" full onPress={() => void go(`https://www.instagram.com/${instagram}/`, "venue_site")}>Message them on Instagram</Button> : null}
        {!hasAny ? <Notice tone="warning" icon="warning">We don't have a way to book this place yet. Try calling on the day, or plan with friends and pick another spot.</Notice> : null}
        {failed ? <Notice tone="error" icon="warning-circle">That link didn't open on this phone.</Notice> : null}
        <Text variant="headline" heading style={{ marginTop: space[3] }}>Going with friends?</Text>
        <Text variant="body" color="text-2">{words.withFriends}</Text>
        <Button icon="users-three" full onPress={onPlan}>Plan this with friends</Button>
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
  target: { placeId: string } | { eventId: string } | { activityId: string };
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
      <View style={{ gap: space[3], padding: space.gutter }}>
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
              <Button key={p.id} kind="tinted" full loading={busy === p.id} disabled={!!busy} onPress={() => void pitch(p.id)} testID={`pitch-to-${p.id}`}>
                {`${p.title ?? "Your plan"} · ${p.planDate ? planDay(p.planDate) : "day to agree"} · ${p.memberCount} in`}
              </Button>
            ))}
            <Text variant="headline" heading style={{ marginTop: space[2] }}>Or a different night?</Text>
            <Button kind="plain" icon="users-three" full disabled={!!busy} onPress={() => { close(); router.push(`/crew/pick/new-plan?${Object.entries(target)[0]!.join("=")}` as never); }} testID="start-new-plan">
              Start a new plan with this
            </Button>
            {error ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
          </>
        )}
      </View>
    </Sheet>
  );
}

/** Reporting and claiming need an account: the same ask in both sheets. */
function SignInFirst({ why, close }: { why: string; close: () => void }) {
  const router = useRouter();
  return (
    <>
      <Text variant="body" color="text-2">{why}</Text>
      <Button full onPress={() => { close(); router.push("/welcome"); }}>Sign in</Button>
    </>
  );
}

/** "Report a problem" (C11): bottom of the place and event pages. A person checks every report. */
export function ReportSheet({ open, onClose, target, name }: { open: boolean; onClose: () => void; target: { kind: ListingKind; id: string }; name: string }) {
  const api = useApi();
  const session = useSession();
  const [reason, setReason] = useState<ListingReportReason | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "already" | "checked" | "not_yet" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (!reason) return;
    setState("sending");
    try {
      const r = await api.call("reportListing", { body: { kind: target.kind, id: target.id, reason, ...(note.trim() ? { note: note.trim() } : {}) } });
      setState(r.checked ? "checked" : r.repeat ? "already" : "sent");
    } catch (e) {
      // An older server without this route: say so plainly.
      if (isMissingRoute(e)) setState("not_yet");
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
      <View style={{ gap: space[3], padding: space.gutter }}>
        {session.status !== "signedIn" ? (
          <SignInFirst why="Sign in to report a problem." close={close} />
        ) : state === "sent" || state === "already" || state === "checked" ? (
          <Notice tone="success" icon="check-circle">{state === "checked" ? "We checked your last report on this page. You can send another a day after that one." : state === "already" ? "We already have your report on this page. A person on our team will check it." : "Thanks. A person on our team checks every report."}</Notice>
        ) : state === "not_yet" ? (
          <Notice tone="plain" icon="info">We couldn't send this yet. Nothing was sent.</Notice>
        ) : (
          <>
            <Text variant="body" color="text-2">{`What's wrong with ${name}?`}</Text>
            <ReportFields
              choices={{ label: "What's wrong", options: LISTING_REPORT_REASONS[target.kind], selected: reason, onSelect: setReason }}
              note={{ label: "Tell us more (optional)", value: note, onChange: setNote, max: LISTING_NOTE_MAX, testID: "report-note" }}
              hint="Don't include phone numbers or anyone's personal details."
              error={state === "error" ? error : null}
              send={{ label: "Send report", busy: state === "sending", disabled: !reason, onSend: () => void send(), testID: "report-send" }}
            />
          </>
        )}
      </View>
    </Sheet>
  );
}

/** A bare "saffron.co.ke" is what people type: read it as https. */
const withScheme = (s: string) => (!s || /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);

/** "Claim this page" (a place not claimed yet). Sends a request a person checks; it gives no access. */
export function ClaimSheet({ open, onClose, placeId, name }: { open: boolean; onClose: () => void; placeId: string; name: string }) {
  const api = useApi();
  const session = useSession();
  const [role, setRole] = useState<PageClaimRole>("owner");
  const [link, setLink] = useState("");
  const [terms, setTerms] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "already" | "not_yet" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const full = withScheme(link.trim());
  const good = webLink(full) !== null;
  const web = process.env.EXPO_PUBLIC_WEB_URL;
  const send = async () => {
    setState("sending");
    try {
      const r = await api.call("requestPageClaim", { params: { placeId }, body: { role, link: full, termsVersion: VENUE_TERMS_VERSION } });
      setState(r.repeat ? "already" : "sent");
    } catch (e) {
      if (isMissingRoute(e)) setState("not_yet");
      else {
        setError(brandWords(messageFor(e)));
        setState("error");
      }
    }
  };
  const close = () => {
    setState("idle");
    setRole("owner");
    setLink("");
    setTerms(false);
    onClose();
  };
  return (
    <Sheet open={open} title={`Claim ${name}`} onClose={close}>
      <View style={{ gap: space[3], padding: space.gutter }}>
        {session.status !== "signedIn" ? (
          <SignInFirst why="Sign in with your own phone number to ask for this page." close={close} />
        ) : !VENUE_TERMS.final ? (
          <>
            <Notice tone="plain" icon="info">{VENUE_TERMS_NOT_FINAL}</Notice>
            {web ? (
              <Button kind="plain" full onPress={() => void Linking.openURL(`${web.replace(/\/$/, "")}/venues/terms`).catch(() => undefined)}>Read the venue terms</Button>
            ) : (
              <Text variant="footnote" color="text-muted">The venue terms are on our website, under Venues.</Text>
            )}
          </>
        ) : state === "sent" || state === "already" ? (
          <Notice tone="success" icon="check-circle">{state === "already" ? "Your request is already waiting. A person checks it before anything changes." : "Request received. A person checks it before anything changes."}</Notice>
        ) : state === "not_yet" ? (
          <Notice tone="plain" icon="info">We couldn't send this yet. Nothing was sent.</Notice>
        ) : (
          <>
            <Text variant="body" color="text-2">Claiming is free. Show us a page that links you to this place. A person checks every request, and you get no access until they say yes.</Text>
            <ChipRow label="Your role">
              <Chip selected={role === "owner"} onPress={() => setRole("owner")}>Owner</Chip>
              <Chip selected={role === "manager"} onPress={() => setRole("manager")}>Manager</Chip>
            </ChipRow>
            <Field label="Website or social page of the place" value={link} onChangeText={setLink} autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={480}
              error={link.trim() && !good ? "That doesn't look like a web address." : undefined} testID="claim-link" />
            <Switch label="I accept the venue terms" checked={terms} onChange={setTerms} />
            {web ? (
              <Button kind="plain" full onPress={() => void Linking.openURL(`${web.replace(/\/$/, "")}/venues/terms`).catch(() => undefined)}>Read the venue terms</Button>
            ) : (
              <Text variant="footnote" color="text-muted">The venue terms are on our website, under Venues.</Text>
            )}
            {state === "error" && error ? <Notice tone="error" icon="warning-circle">{error}</Notice> : null}
            <Button full disabled={!good || !terms} loading={state === "sending"} onPress={() => void send()} testID="claim-send">Send request</Button>
          </>
        )}
      </View>
    </Sheet>
  );
}
