/**
 * A poster or screenshot in the Tilly sheet (UI plan 2.4, screen T10). Kit parts only.
 * "Reading the poster…", then "Check what we read" (name, day, time, place and price, each one editable) and
 * "Send to Plansy". If nothing can read the image: "I can't read images yet." and an empty form to type into (no made-up field).
 * With no port at all there is nothing to send to, and the card says so.
 * It uses the poster flow that exists: its port reads and sends, and its fields are the ones the team needs.
 * Nothing is sent to the team before the tap on "Send to Plansy".
 */
import type { EventFields, Submission } from "@tonightly/contracts";
import { Button, Chip, ChipRow, Field, Notice, Switch, Text } from "@tonightly/ui-native/v2";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Appear } from "@/src/ui";
import { PosterFormSkeleton } from "../../components/skeletons";
import type { PickedImage } from "../../poster/pick.types";
import { C_POS } from "../../poster/PosterSheet";
import { splitStart, type PosterPort } from "../../poster/posterPort";
import { CATEGORIES, TIME_OK, confirmedFields, dayChips, missingFields, priceMinor, readPosterImage, type PosterReading } from "./posters";

/** The words of this card. */
export const POSTER_WORDS = {
  reading: "Reading the poster…",
  cantRead: "I can't read images yet. Add the details and a person on our team will check them.",
  noPort: "I can't read images yet, and sending isn't switched on in this version.",
  failed: "I couldn't read that photo. Try again.",
  anotherPhoto: "Choose another photo",
  signIn: "Sign in and Tilly reads your poster. A person on our team checks every event before anyone sees it.",
  signInButton: "Sign in",
  check: "Check what we read",
  checkHelp: "Read from your poster. Check each one.",
  send: "Send to Plansy",
  thanks: "Thanks! A person on our team checks it, and we'll tell you when it's live.",
} as const;

type Props = {
  /** The image the person picked. It is read once, when the card first shows. */
  image: PickedImage;
  /** The poster port. Null: nothing is switched on to read images. */
  port: PosterPort | null;
  signedIn: boolean;
  onSignIn: () => void;
  /** "Choose another photo" after a failed read: opens the photo picker. */
  onPickAgain: () => void;
  now?: () => number;
};

/** One poster. Signed out, it asks for sign-in first and reads nothing. */
export function PosterCard({ image, port, signedIn, onSignIn, onPickAgain, now = Date.now }: Props) {
  if (!signedIn) return <PosterSignIn onSignIn={onSignIn} />;
  return <PosterRead image={image} port={port} onPickAgain={onPickAgain} now={now} />;
}

/** Signed out: the card says so and has one button. It stands alone, with no image. */
export function PosterSignIn({ onSignIn }: { onSignIn: () => void }) {
  return (
    <View style={{ gap: 8 }} testID="poster-sign-in">
      <Notice tone="tilly">{POSTER_WORDS.signIn}</Notice>
      <Button kind="tinted" size="sm" onPress={onSignIn}>{POSTER_WORDS.signInButton}</Button>
    </View>
  );
}

function PosterRead({ image, port, onPickAgain, now }: { image: PickedImage; port: PosterPort | null; onPickAgain: () => void; now: () => number }) {
  const [reading, setReading] = useState<PosterReading | null>(null);
  useEffect(() => {
    let live = true;
    void readPosterImage(port, image).then((r) => {
      if (live) setReading(r);
    });
    return () => {
      live = false;
    };
    // One read per card: the image and the port are fixed for a card's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!reading) return <Reading />;
  if (reading.status === "unavailable") {
    // A port that answered gave an empty draft: the person types the details and sends them. No port, nothing to send to.
    if (reading.submission && port) return <Appear rise={0}><Check submission={reading.submission} port={port} now={now} unread /></Appear>;
    return (
      <View testID="poster-cant-read" role="status" aria-live="polite">
        <Notice tone="tilly">{POSTER_WORDS.noPort}</Notice>
      </View>
    );
  }
  if (reading.status === "failed") {
    return (
      <View style={{ gap: 8 }} testID="poster-failed">
        <Notice tone="warning" icon="warning-circle">{POSTER_WORDS.failed}</Notice>
        <Button kind="tinted" size="sm" icon="camera" onPress={onPickAgain}>{POSTER_WORDS.anotherPhoto}</Button>
      </View>
    );
  }
  return <Appear rise={0}><Check submission={reading.submission} port={port!} now={now} /></Appear>;
}

function Reading() {
  return (
    <View style={{ gap: 12 }}>
      <View testID="poster-reading" role="status" aria-live="polite">
        <Notice tone="tilly">
          <Text variant="footnote" color="text-2">{POSTER_WORDS.reading}</Text>
        </Notice>
      </View>
      <PosterFormSkeleton />
    </View>
  );
}

function Check({ submission, port, now, unread = false }: { submission: Submission; port: PosterPort; now: () => number; unread?: boolean }) {
  const read = submission.fields as EventFields;
  const start = useMemo(() => splitStart(read.startsAt), [read.startsAt]);
  const [title, setTitle] = useState(read.title ?? "");
  const [venue, setVenue] = useState(read.venueName ?? "");
  const [date, setDate] = useState<string | undefined>(start.date);
  const [time, setTime] = useState(start.time ?? "");
  const [price, setPrice] = useState(read.priceFromMinor !== undefined ? String(Math.round(read.priceFromMinor / 100)) : "");
  const [category, setCategory] = useState<EventFields["category"]>(read.category);
  const [rights, setRights] = useState(false);
  const [organiser, setOrganiser] = useState(false);
  const [reuse, setReuse] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Submission | null>(null);
  const [today] = useState(() => now());
  const days = useMemo(() => dayChips(today, start.date), [today, start.date]);

  const fields = confirmedFields(read, { title, venue, date, time, price, category });
  const missing = missingFields(fields);
  const priceBad = priceMinor(price) === null;
  const canSend = !missing.length && !priceBad && rights && (!organiser || reuse !== null) && !busy;

  async function send() {
    setBusy(true);
    setError(null);
    try {
      setSent(await port.confirm(submission.id, fields, organiser && reuse === true));
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <View testID="poster-sent" role="status" aria-live="polite">
        <Notice tone="success">{organiser || !submission.hasPoster ? POSTER_WORDS.thanks : C_POS.forwarderThanks}</Notice>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }} testID="poster-check">
      <Notice tone="tilly">
        <Text variant="headline" heading>{POSTER_WORDS.check}</Text>
        {unread ? null : <Text variant="footnote" color="text-2">{POSTER_WORDS.checkHelp}</Text>}
      </Notice>
      {unread ? <View testID="poster-cant-read" role="status" aria-live="polite"><Notice tone="tilly">{POSTER_WORDS.cantRead}</Notice></View> : null}
      {error ? <Notice tone="warning" icon="warning-circle">{error}</Notice> : null}
      <Field label="Name" value={title} onChangeText={setTitle} maxLength={120} testID="poster-title" error={!title.trim() ? "Add the event's name" : undefined} />
      <View style={{ gap: 6 }}>
        <Text variant="footnote" color="text-2" weight={600}>Day</Text>
        <ChipRow scroll label="Day">
          {days.map((d) => <Chip key={d.date} size="sm" selected={date === d.date} onPress={() => setDate(d.date)}>{d.label}</Chip>)}
        </ChipRow>
        {!date ? <Text variant="footnote" color="error-text" weight={600}>Pick the day</Text> : null}
      </View>
      <Field label="Starts at (24-hour, like 21:00)" value={time} onChangeText={setTime} maxLength={5} keyboardType="numbers-and-punctuation" testID="poster-time"
        error={time && !TIME_OK.test(time) ? "Use 24-hour time, like 21:00" : !time ? "Add the start time" : undefined} />
      <Field label="Place" value={venue} onChangeText={setVenue} maxLength={120} testID="poster-venue" error={!venue.trim() ? "Add the venue" : undefined} />
      <Field label="Price from (KES)" hint="Leave it empty if it's free or the poster shows no price." value={price} onChangeText={setPrice} maxLength={6} keyboardType="number-pad" testID="poster-price"
        error={priceBad ? "Use whole shillings, like 1500" : undefined} />
      {!read.category ? (
        <ChipRow label="Kind of event">
          {CATEGORIES.map(([k, label]) => <Chip key={k} size="sm" selected={category === k} onPress={() => setCategory(k)}>{label}</Chip>)}
        </ChipRow>
      ) : null}
      <Switch checked={rights} onChange={setRights} label="I made this, or it's public" description="Only send things you're allowed to share." testID="poster-rights" />
      {submission.hasPoster ? (
        <View style={{ gap: 8 }}>
          <Switch checked={organiser} onChange={(v) => { setOrganiser(v); setReuse(null); }} label="I'm the organiser" testID="poster-organiser" />
          {organiser ? (
            <View style={{ gap: 8 }} testID="consent-poster_reuse">
              <Notice tone="plain">{C_POS.organiserBody}</Notice>
              <ChipRow label="Show the poster?">
                <Chip selected={reuse === true} onPress={() => setReuse(true)}>{C_POS.yes}</Chip>
                <Chip selected={reuse === false} onPress={() => setReuse(false)}>{C_POS.no}</Chip>
              </ChipRow>
            </View>
          ) : null}
        </View>
      ) : null}
      <Button full disabled={!canSend} onPress={() => void send()}>{POSTER_WORDS.send}</Button>
    </View>
  );
}
