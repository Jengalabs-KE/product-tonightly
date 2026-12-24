"use client";
/**
 * V7: Takes about your venue, with one public reply each (B30, live). A reply can be edited for 48
 * hours from the first one. No phone numbers, emails or offers for a changed review (B30 checks).
 */
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Notice, SegmentedControl, TakeCard, Text } from "@tonightly/ui-web";
import { errorText } from "../../_lib/errors";
import { ago, dueIn } from "../../_lib/format";
import { useVenueSession } from "../../_lib/session";
import type { ReportReason, Take } from "../../_lib/types";
import { useVenueArea } from "../VenueArea";
import { Loading, Section, Select, Status, TextArea } from "../ui";

type Filter = "all" | "open";
const LIMIT = 1000;
const CRITERIA: Record<string, string> = { food: "Food", drinks: "Drinks", service: "Service", vibe: "Vibe", value: "Value", performance: "Performance", crowd: "Crowd", venue: "Venue", experience: "Experience", authenticity: "Authenticity" };

export function TakesPage() {
  const { venue } = useVenueSession();
  const { placeId } = useVenueArea();
  const [takes, setTakes] = useState<Take[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [more, setMore] = useState(false);

  const fetchPage = useCallback((before?: string) => venue("listPlaceTakes", { params: { placeId }, query: { limit: 20, ...(before ? { before } : {}) } }), [venue, placeId]);

  useEffect(() => {
    let live = true;
    fetchPage()
      .then((r) => {
        if (!live) return;
        setTakes(r.takes);
        setNext(r.nextBefore);
      })
      .catch((e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [fetchPage]);

  async function loadMore() {
    if (!next) return;
    setMore(true);
    try {
      const r = await fetchPage(next);
      setTakes((t) => [...(t ?? []), ...r.takes]);
      setNext(r.nextBefore);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setMore(false);
    }
  }

  const setOne = (t: Take) => setTakes((ts) => (ts ?? []).map((x) => (x.id === t.id ? t : x)));
  const open = (takes ?? []).filter((t) => !t.reply).length;
  const shown = (takes ?? []).filter((t) => (filter === "open" ? !t.reply : true));

  return (
    <div className="v-stack">
      <Section title="Takes about you" aside={takes?.length ? <div className="v-seg"><SegmentedControl label="Which Takes" value={filter} onChange={(v) => setFilter(v as Filter)} options={[{ value: "all", label: `All ${takes.length}` }, { value: "open", label: `No reply ${open}` }]} /></div> : null}
        intro="Reply once to each Take, in public. Be polite, never share a guest's details, and never offer anything for a changed review.">
        {error ? <Notice tone="error">{error}</Notice> : null}
        {takes === null && !error ? <Loading shape="rows" label="Loading Takes" /> : null}
        {takes && takes.length === 0 ? <Text variant="body" color="text-2" as="p">No Takes yet. They appear here when guests review you on Plansy.</Text> : null}
      </Section>
      {shown.map((t) => <TakeItem key={t.id} take={t} onChange={setOne} />)}
      {filter === "open" && takes?.length && !shown.length ? <Text variant="body" color="text-2" as="p">You&apos;ve replied to every Take loaded here.</Text> : null}
      {next ? <Button variant="ghost" size="sm" loading={more} onClick={() => void loadMore()}>Show older Takes</Button> : null}
    </div>
  );
}

/** Added when the public page could not be refreshed: its Takes are cached for 5 minutes. */
const LATE = " It can take up to 5 minutes to show on your public page.";

function TakeItem({ take, onChange }: { take: Take; onChange: (t: Take) => void }) {
  const { venue, refreshPublicPage } = useVenueSession();
  const { placeId, canEdit, name } = useVenueArea();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(take.reply?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string }>({ kind: "idle" });
  const [reporting, setReporting] = useState(false);
  const [now] = useState(() => Date.now());
  const [confirmDown, setConfirmDown] = useState(false);
  /** A reply taken down here after its 48 hours: B30 refuses a new one, so no form is shown. */
  const [shutAfterDown, setShutAfterDown] = useState(false);
  const r = take.reply;
  const windowShut = !r && shutAfterDown;
  const editable = !!r && !!r.editableUntil && Date.parse(r.editableUntil) > now;
  const author = take.formerUser ? "Former member" : take.author?.firstName ?? take.author?.handle ?? "A guest";
  const criteria = Object.entries(take.criteria).map(([k, v]) => `${CRITERIA[k] ?? k} ${v}`).join(" · ");

  async function post() {
    const body = text.trim();
    if (!body) return setState({ kind: "error", text: "Write your reply first." });
    if (body.length > LIMIT) return setState({ kind: "error", text: `Keep it under ${LIMIT.toLocaleString("en-KE")} characters.` });
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const res = await venue("putVenueReply", { params: { takeId: take.id }, body: { body } });
      onChange({ ...take, reply: res.reply });
      setEditing(false);
      const late = (await refreshPublicPage(placeId)) ? "" : LATE;
      setState({ kind: "saved", text: (r ? "Reply updated." : "Reply posted. The guest gets a notification.") + late });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setConfirmDown(false);
    try {
      await venue("deleteVenueReply", { params: { takeId: take.id } });
      setShutAfterDown(!r?.editableUntil || Date.parse(r.editableUntil) <= Date.now());
      onChange({ ...take, reply: null });
      setText("");
      setState({ kind: "saved", text: "Reply taken down." + ((await refreshPublicPage(placeId)) ? "" : LATE) });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="v-take">
      <TakeCard author={author} context={`${ago(take.createdAt)}${take.editedAt ? " · edited" : ""}`} verifiedVisit={take.verification.level !== "v0"}
        rating={take.overall} criteria={criteria || undefined} text={take.text ?? "(No words, just a rating.)"} />
      {take.isSafetyReport ? <Notice tone="warning">This is marked as a safety report. Our team checks it within 24 hours.</Notice> : null}
      <div className="v-reply">
        {r && !editing ? (
          <div className="v-reply-shown">
            <Text variant="label" as="p">Your reply · {name}</Text>
            <Text variant="body" as="p">{r.body}</Text>
            <Text variant="caption" color="muted" as="p">{ago(r.createdAt)}{editable ? ` · you can edit it ${dueIn(r.editableUntil!)}` : ""}</Text>
            {canEdit ? (
              <div className="v-actions">
                {confirmDown ? (
                  <>
                    <Text variant="caption" as="span">{editable ? "Take your reply down? You can post a new one until the 48 hours are up." : "Take your reply down? The 48 hours are up, so you can't post a new one."}</Text>
                    <Button variant="danger" size="xs" loading={busy} onClick={() => void remove()}>Yes, take it down</Button>
                    <Button variant="ghost" size="xs" onClick={() => setConfirmDown(false)}>Keep it</Button>
                  </>
                ) : (
                  <>
                    {editable ? <Button variant="secondary" size="xs" onClick={() => { setText(r.body); setEditing(true); }}>Edit</Button> : null}
                    <Button variant="ghost" size="xs" onClick={() => setConfirmDown(true)}>Take it down</Button>
                  </>
                )}
              </div>
            ) : null}
          </div>
        ) : canEdit && windowShut ? (
          <Text variant="caption" color="muted" as="p">You took your reply down after the 48 hours, so you can&apos;t reply to this Take again.</Text>
        ) : canEdit ? (
          <div className="v-reply-form">
            <TextArea label={r ? "Edit your reply" : "Reply in public"} rows={3} max={LIMIT} value={text} onChange={(e) => setText(e.target.value)}
              placeholder="Thanks for coming. We're sorry the wait was long on Friday: we've added a second host." hint="One reply per Take. You can edit it for 48 hours." />
            <div className="v-actions">
              <Button size="sm" loading={busy} onClick={() => void post()}>{r ? "Save reply" : "Post reply"}</Button>
              {editing ? <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>Cancel</Button> : null}
            </div>
          </div>
        ) : (
          <Badge tone="promo">No reply yet</Badge>
        )}
        <Status state={state} />
        {canEdit ? (reporting ? <Report takeId={take.id} onDone={() => setReporting(false)} /> : <Button variant="ghost" size="xs" onClick={() => setReporting(true)}>Report this Take</Button>) : null}
      </div>
    </article>
  );
}

const REASONS: Array<{ v: ReportReason; label: string }> = [
  { v: "venue_dispute", label: "They weren't here, or it's about another place" },
  { v: "fake", label: "It looks fake" },
  { v: "personal_data", label: "It shares someone's personal details" },
  { v: "hate", label: "Hate or abuse" },
  { v: "threat", label: "A threat" },
  { v: "off_topic", label: "Not about the venue" },
  { v: "other", label: "Something else" },
];

function Report({ takeId, onDone }: { takeId: string; onDone: () => void }) {
  const { venue } = useVenueSession();
  const [reason, setReason] = useState<ReportReason>("venue_dispute");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string }>({ kind: "idle" });
  async function send() {
    setBusy(true);
    try {
      await venue("createReport", { body: { targetType: "take", targetId: takeId, reason, ...(note.trim() ? { note: note.trim() } : {}) } });
      setState({ kind: "saved", text: "Thanks. Our moderators look at it. We don't remove a Take just because it's negative." });
      setTimeout(onDone, 4000);
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="v-report">
      <Select label="What's wrong with it?" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
        {REASONS.map((r) => <option key={r.v} value={r.v}>{r.label}</option>)}
      </Select>
      <TextArea label="Anything we should know (optional)" rows={2} max={500} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="v-actions">
        <Button variant="secondary" size="sm" loading={busy} disabled={state.kind === "saved"} onClick={() => void send()}>Send report</Button>
        <Button variant="ghost" size="sm" onClick={onDone}>Cancel</Button>
      </div>
      <Status state={state} />
    </div>
  );
}
