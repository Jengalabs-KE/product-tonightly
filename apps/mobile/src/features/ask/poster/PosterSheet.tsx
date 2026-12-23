import { ageLabel, type EventFields, type Submission } from "@tonightly/contracts";
import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { messageFor } from "@/src/shell/api";
import { Button, Chip, ChipRow, Field, Notice, Photo, Sheet, Surface, Switch, Text, TillyBubble, TrustMark, radius, space, useTheme } from "@/src/ui";
import { EAT_MS, localMidnight, whenLabel } from "../model/time";
import { canPick, pickPoster } from "./pick";
import { KeyboardSpace } from "../components/keyboard";
import { NEEDED, splitStart, type PosterPort } from "./posterPort";

/** C-POS v1 (docs/legal/07), with the app's new name. */
export const C_POS = {
  version: "c-pos-1",
  organiserBody: "Can Plansy show this poster on the event's page? You confirm you own it or have the right to share it. You can ask us to take it down at any time.",
  yes: "Yes, show it",
  no: "No, just use the details",
  forwarderThanks: "Thanks! We'll use the details to list the event. We won't show the poster unless the organiser agrees.",
};

type Step = { s: "choose" } | { s: "paste" } | { s: "reading" } | { s: "review"; sub: Submission } | { s: "sent"; sub: Submission; organiser: boolean };

/** The thumbnail beside the details in the review step. */
const THUMB = space[16] + space[2];

const CATS: Array<[NonNullable<EventFields["category"]>, string]> = [["events", "Event"], ["nightlife", "Night out"], ["food", "Food"], ["drinks", "Drinks"], ["family", "Family"], ["culture", "Culture"], ["business", "Business"]];

function days(now: number): Array<{ date: string; label: string }> {
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return Array.from({ length: 21 }, (_, i) => {
    const t = localMidnight(now) + i * 86_400_000 + 12 * 3_600_000;
    const d = new Date(t + EAT_MS);
    return { date: d.toISOString().slice(0, 10), label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : `${WD[d.getUTCDay()]} ${d.getUTCDate()}` };
  });
}

type Props = { open: boolean; onClose: () => void; port: PosterPort; signedIn: boolean; onSignIn: () => void };

/** Mounted only while open, so every opening starts clean. */
export function PosterSheet(p: Props) {
  return p.open ? <PosterBody {...p} /> : null;
}

function PosterBody({ onClose, port, signedIn, onSignIn }: Props) {
  const c = useTheme().colors;
  const [step, setStep] = useState<Step>({ s: "choose" });
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [f, setF] = useState<EventFields>({});
  const [date, setDate] = useState<string | undefined>();
  const [time, setTime] = useState("");
  const [rights, setRights] = useState(false);
  const [organiser, setOrganiser] = useState(false);
  const [reuse, setReuse] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const dayList = useMemo(() => days(now), [now]);

  function review(sub: Submission) {
    const fields = sub.fields as EventFields;
    setF(fields);
    const st = splitStart(fields.startsAt);
    setDate(st.date);
    setTime(st.time ?? "");
    setStep({ s: "review", sub });
  }

  async function run(work: () => Promise<Submission>) {
    setError(null);
    setStep({ s: "reading" });
    try {
      review(await work());
    } catch (e) {
      setError(messageFor(e));
      setStep({ s: "choose" });
    }
  }

  async function choose() {
    const r = await pickPoster().catch(() => ({ kind: "unavailable" as const }));
    if (r.kind === "picked") return run(() => port.readPoster(r.image));
    if (r.kind === "wrong_type") setError("We can't read that kind of photo yet. Choose a JPEG or PNG, or take a screenshot of the poster.");
    else if (r.kind === "too_big") setError("That photo is over 5 MB. Choose a smaller one.");
    else if (r.kind === "unavailable") setError("Choosing photos isn't switched on in this version yet. Paste a link or the message instead.");
  }

  const timeOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const fields: EventFields = { ...f, startsAt: date && timeOk ? `${date}T${time}:00+03:00` : undefined };
  const missing = NEEDED.filter((k) => !fields[k]);
  const canSend = !missing.length && rights && (!organiser || reuse !== null) && !busy;

  async function send(sub: Submission) {
    setBusy(true);
    setError(null);
    try {
      const done = await port.confirm(sub.id, fields, organiser && reuse === true);
      setStep({ s: "sent", sub: done, organiser });
    } catch (e) {
      setError(messageFor(e));
    } finally {
      setBusy(false);
    }
  }

  const title = step.s === "review" ? "Check the details" : step.s === "sent" ? "Sent" : "Send us an event";

  return (
    <Sheet open title={title} onClose={onClose}>
      <View style={{ gap: space[4], padding: space.gutter }} testID={`poster-${step.s}`}>
        {error ? <Notice tone="warning" icon="warning-circle">{error}</Notice> : null}

        {!signedIn && step.s !== "sent" ? (
          <>
            <Text variant="body" color="text-2">Got a poster, a ticket link or a forwarded invite? Sign in and Tilly reads it, then our team checks it before it's listed.</Text>
            <Button full onPress={onSignIn} testID="poster-sign-in">Sign in to send it</Button>
          </>
        ) : step.s === "choose" ? (
          <>
            <Text variant="body" color="text-2">Got a poster, a ticket link or a forwarded invite? Tilly reads it and fills in the details for you to check. A person on our team checks every event before anyone sees it.</Text>
            {canPick ? <Button full icon="cards" onPress={() => void choose()} testID="poster-choose">Choose a poster photo</Button> : null}
            <Button full kind="tinted" icon="link" onPress={() => setStep({ s: "paste" })} testID="poster-paste-open">Paste a link or message</Button>
          </>
        ) : step.s === "paste" ? (
          <>
            <Field label="Link or message" placeholder="Paste a ticket link, or the invite you were sent" value={paste} onChangeText={setPaste} multiline maxLength={2000} testID="poster-paste" autoFocus />
            <Button full disabled={paste.trim().length < 3} onPress={() => {
              const t = paste.trim();
              const link = /^https?:\/\/\S+$/.test(t) ? t : undefined;
              void run(() => port.readText(link ? { link } : { text: t }));
            }} testID="poster-read">Read it</Button>
            <KeyboardSpace />
          </>
        ) : step.s === "reading" ? (
          <View style={{ flexDirection: "row", gap: space[3], alignItems: "center", paddingVertical: space[3] }} role="status" aria-live="polite">
            <ActivityIndicator color={c.primary} />
            <Text variant="body" color="text-2">Tilly is reading it…</Text>
          </View>
        ) : step.s === "review" ? (
          <>
            <View style={{ flexDirection: "row", gap: space[3], alignItems: "center" }}>
              <Photo quiet width={THUMB} height={THUMB} radius={radius.md} />
              <View style={{ flex: 1, gap: space[1] }}>
                <Text variant="headline" heading lines={1}>{fields.title ?? "Untitled event"}</Text>
                <Text variant="footnote" color="text-muted" lines={1}>{[fields.startsAt ? whenLabel(fields.startsAt, now) : null, fields.venueName].filter(Boolean).join(" · ") || "Add the details below"}</Text>
                <TrustMark kind="unconfirmed" />
                {fields.ageLimit ? <Text variant="footnote" color="text-2" weight={600}>{ageLabel(fields.ageLimit)}</Text> : null}
              </View>
            </View>
            <Text variant="footnote" color="text-muted">
              {step.sub.readFrom === "nothing" || step.sub.confidence === null
                ? "Fill in the details below."
                : `Read from your ${step.sub.readFrom === "poster" ? "poster" : step.sub.readFrom === "link" ? "link" : "message"} · ${Math.round(step.sub.confidence * 100)}% sure. Check each one.`}
            </Text>
            <Field label="What's on" value={f.title ?? ""} onChangeText={(v) => setF({ ...f, title: v || undefined })} maxLength={120} testID="poster-title" error={!f.title ? "Add the event's name" : undefined} />
            <View style={{ gap: space[2] }}>
              <Text variant="footnote" color="text-muted" weight={600}>Day</Text>
              {/* The sheet already has the page gutter; the scrolling row brings its own, so step out of it. */}
              <View style={{ marginHorizontal: -space.gutter }}>
                <ChipRow scroll label="Day">
                  {dayList.map((d) => <Chip key={d.date} selected={date === d.date} onPress={() => setDate(d.date)}>{d.label}</Chip>)}
                </ChipRow>
              </View>
              {date ? <Text variant="footnote" color="text-muted">{`Picked: ${fields.startsAt ? whenLabel(fields.startsAt, now).split(" · ")[0] : dayList.find((d) => d.date === date)?.label ?? date}`}</Text> : null}
              {!date ? <Text variant="footnote" color="error" weight={600}>Pick the day</Text> : null}
            </View>
            <Field label="Starts at (24-hour, like 21:00)" value={time} onChangeText={setTime} maxLength={5} keyboardType="numbers-and-punctuation" testID="poster-time" error={time && !timeOk ? "Use 24-hour time, like 21:00" : !time ? "Add the start time" : undefined} />
            <Field label="Where" value={f.venueName ?? ""} onChangeText={(v) => setF({ ...f, venueName: v || undefined })} maxLength={120} testID="poster-venue" error={!f.venueName ? "Add the venue" : undefined} />
            {!f.category ? (
              <ChipRow label="Kind of event">
                {CATS.map(([k, label]) => <Chip key={k} selected={f.category === k} onPress={() => setF({ ...f, category: k })}>{label}</Chip>)}
              </ChipRow>
            ) : null}
            <Switch checked={rights} onChange={setRights} label="I made this, or it's public" description="Only send things you're allowed to share." />
            {step.sub.hasPoster ? (
              <View style={{ gap: space[3] }}>
                <Switch checked={organiser} onChange={(v) => { setOrganiser(v); setReuse(null); }} label="I'm the organiser" />
                {organiser ? (
                  <Surface flat raised style={{ padding: space[4], gap: space[3] }} testID="consent-poster_reuse">
                    <Text variant="body" color="text-2">{C_POS.organiserBody}</Text>
                    {/* Equal choices; the picked one is announced as selected. */}
                    <ChipRow label="Show the poster?">
                      <Chip selected={reuse === true} onPress={() => setReuse(true)}>{C_POS.yes}</Chip>
                      <Chip selected={reuse === false} onPress={() => setReuse(false)}>{C_POS.no}</Chip>
                    </ChipRow>
                  </Surface>
                ) : null}
              </View>
            ) : null}
            <Button full disabled={!canSend} loading={busy} onPress={() => void send(step.sub)} testID="poster-send">Send to our team</Button>
            {missing.length ? <Text variant="footnote" color="text-muted" style={{ textAlign: "center" }}>{`Still needed: ${missing.map((k) => ({ title: "name", startsAt: "day and time", venueName: "venue", category: "kind of event" } as Record<string, string>)[k]).join(", ")}.`}</Text> : null}
            <KeyboardSpace />
          </>
        ) : (
          <>
            <TillyBubble>{step.organiser || !step.sub.hasPoster ? "Thanks! A person on our team checks it, and we'll tell you when it's live." : C_POS.forwarderThanks}</TillyBubble>
            <Text variant="footnote" color="text-muted">A person on our team checks every event before anyone sees it. You'll get a notification when they decide.</Text>
            <Button full kind="tinted" onPress={onClose} testID="poster-done">Done</Button>
          </>
        )}
      </View>
    </Sheet>
  );
}
