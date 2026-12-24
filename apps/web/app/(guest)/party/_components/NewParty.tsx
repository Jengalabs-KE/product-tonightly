"use client";
// Host a party on the web (screen 37, flow F-8): name, kind, day and time, address, guests. Then the
// link to share. Calls B31's createParty as the signed-in member (the consumer web session).
import { useMemo, useState } from "react";
import { Button, Chip, ChipRow, Notice, Text, TextField, Toggle } from "@tonightly/ui-web";
import { useSiteUrl } from "@/src/consumer/lib/useSiteUrl";
import { cityDate } from "@/src/consumer/lib/time";
import { RequireSignIn } from "@/src/consumer/session/RequireSignIn";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { HostFormSkeleton } from "../../_components/Skeleton";
import { formatWhen } from "../../_lib/format";
import { createBody, draftProblem, fromClocks, newDraft, PARTY_TYPES, partyInvite, partyLink, toClock, withQuestion, type PartyDraft } from "../_lib/create";

type Created = { planId: string; title: string; linkCode: string; when: string; host: string | null };

/** The sign-in check, with the form's shape while it runs, then the form for a member. */
export function HostParty() {
  const { state } = useSession();
  if (state.status === "loading") return <HostFormSkeleton />;
  return (
    <RequireSignIn title="Sign in to host a party" body="Guests RSVP from a link, no app needed. You just need a phone number to host one.">
      <NewParty />
    </RequireSignIn>
  );
}

export function NewParty({ site: given }: { site?: string }) {
  const here = useSiteUrl();
  const site = given ?? here;
  const { api } = useSession();
  const now = useMemo(() => new Date(), []);
  const [d, setD] = useState<PartyDraft>(() => newDraft(cityDate(now, 1)));
  const [start, setStart] = useState(toClock(d.window[0]));
  const [end, setEnd] = useState(toClock(d.window[1]));
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [copied, setCopied] = useState(false);
  const set = (patch: Partial<PartyDraft>) => {
    setD((x) => ({ ...x, ...patch }));
    setError(null);
  };

  const create = async () => {
    const window = fromClocks(start, end);
    if (!window) return setError("Pick a start and end time.");
    const draft = { ...d, window };
    const problem = draftProblem(draft, new Date());
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const v = await api.call("createParty", { body: createBody(draft) });
      if (!v.host) throw new Error("no link");
      setCreated({ planId: v.party.planId, title: v.party.title, linkCode: v.host.linkCode, when: formatWhen(v.party.planDate, v.party.window), host: v.party.hostFirstName });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    const link = partyLink(site, created.linkCode);
    const text = partyInvite(created.host, created.title, created.when, link);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    };
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "1.5rem", maxWidth: 640 }} data-testid="party-created">
        <Text variant="overline" color="primary" as="p">Your party is ready</Text>
        <Text variant="title-1" as="h1">{created.title}</Text>
        <Text variant="body" color="text-2" as="p">{created.when}. Share the link: guests RSVP in their browser, no app needed. They see the address only once you let them in.</Text>
        <div className="c-panel-flat c-stack">
          <label className="c-label" htmlFor="party-link">Party link</label>
          <input id="party-link" className="c-select" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
          <div className="c-row" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="tn-btn tn-btn-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
            <Button variant="secondary" onClick={() => void copy()}>{copied ? "Copied" : "Copy link"}</Button>
            <a className="tn-btn tn-btn-ghost" href={`/party/${encodeURIComponent(created.linkCode)}`}>Open the guest page</a>
          </div>
        </div>
      </div>
    );
  }

  const addQuestion = () => {
    const r = withQuestion(d.questions, question);
    if (!r) return;
    if ("error" in r) return setError(r.error);
    set({ questions: r.questions });
    setQuestion("");
  };

  return (
    <form className="c-wrap c-narrow c-form" style={{ paddingTop: "1.5rem", maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <div>
        <Text variant="title-1" as="h1">Host a party</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 4 }}>Guests RSVP from a link. You choose who sees the address.</Text>
      </div>
      <TextField label="What's the party?" placeholder="Amani's 30th" value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={80} required />
      <fieldset className="c-fieldset">
        <legend className="c-label">What kind</legend>
        <ChipRow label="Kind of party">
          {PARTY_TYPES.map((t) => <Chip key={t.key} size="sm" selected={d.type === t.key} onClick={() => set({ type: t.key })}>{t.label}</Chip>)}
        </ChipRow>
      </fieldset>
      <div className="c-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <div>
          <label className="c-label" htmlFor="party-date">Day</label>
          <input id="party-date" className="c-date" type="date" min={cityDate(now)} max={cityDate(now, 365)} value={d.day} onChange={(e) => set({ day: e.target.value })} required />
        </div>
        <div>
          <label className="c-label" htmlFor="party-start">Starts</label>
          <input id="party-start" className="c-date" type="time" step={900} value={start} onChange={(e) => { setStart(e.target.value); setError(null); }} required />
        </div>
        <div>
          <label className="c-label" htmlFor="party-end">Ends</label>
          <input id="party-end" className="c-date" type="time" step={900} value={end} onChange={(e) => { setEnd(e.target.value); setError(null); }} required />
        </div>
      </div>
      <TextField label="Address (optional)" placeholder="House, street, area" hint="Only guests you let in see it." value={d.address} onChange={(e) => set({ address: e.target.value })} maxLength={300} />
      <div>
        <label className="c-label" htmlFor="party-plus">Plus-ones each</label>
        <select id="party-plus" className="c-select" value={d.plusOnes} onChange={(e) => set({ plusOnes: Number(e.target.value) })}>
          {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? "None" : `Up to ${n}`}</option>)}
        </select>
      </div>
      <div className="c-panel-flat c-stack">
        <Toggle checked={d.approvalNeeded} onChange={(v) => set({ approvalNeeded: v })} label="I let each guest in" description="They see the address once you accept them." />
        <Toggle checked={d.adultsOnly} onChange={(v) => set({ adultsOnly: v })} label="This party is 18+" description="The invite says “18+, bring ID”." />
        <Toggle checked={d.showGuestList} onChange={(v) => set({ showGuestList: v })} label="Show who's going" description="Accepted guests see first names." />
      </div>
      <fieldset className="c-fieldset">
        <legend className="c-label">Ask your guests (optional)</legend>
        {d.questions.map((q, i) => (
          <div key={`${i}-${q}`} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Text variant="body" as="span" style={{ flex: 1 }}>{q}</Text>
            <Button size="xs" variant="ghost" onClick={() => set({ questions: d.questions.filter((_, j) => j !== i) })}>Remove</Button>
          </div>
        ))}
        {d.questions.length < 5 ? (
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <div style={{ flex: 1 }}><TextField label="A question" placeholder="Any food we should know about?" value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addQuestion(); } }} maxLength={120} /></div>
            <Button size="sm" variant="secondary" disabled={!question.trim()} onClick={addQuestion}>Add</Button>
          </div>
        ) : null}
      </fieldset>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button type="submit" variant="glow" full loading={busy} disabled={!d.title.trim()}>Create party</Button>
    </form>
  );
}
