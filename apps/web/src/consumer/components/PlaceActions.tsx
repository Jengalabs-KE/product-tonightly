"use client";
// The action row of place, event and thing-to-do pages: Save, Suggest to a plan (only with an open
// plan), Share, Directions.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Chip, ChipRow, Notice, Sheet, Text, TextField, Toggle } from "@tonightly/ui-web";
import {
  ApiCallError, LISTING_NOTE_MAX, LISTING_REPORT_REASONS, VENUE_TERMS, VENUE_TERMS_NOT_FINAL, VENUE_TERMS_VERSION, webLink,
  type ListingKind, type ListingReportReason, type PageClaimRole,
} from "@tonightly/contracts";
import { errorText, useSession } from "../session/SessionProvider";
import { useHere } from "../session/useHere";
import { browserStore, keptId, saveBody, toggleBrowserSave, useBrowserSaves, type KeptTarget } from "../session/browserKept";
import { isOpen, planTitle, windowText, type PlanSummary } from "../plan/words";
import { ButtonLink } from "./links";
import { ReportFields } from "./ReportFields";

type Target = KeptTarget;

/** Drawn only when a save has been kept in this browser, which is known only there. */
function CreateAccountLink() {
  return <a href={`/sign-in?mode=create&next=${encodeURIComponent(useHere())}`}>Create an account</a>;
}

export function SaveButton({ target, name, size = "sm" }: { target: Target; name: string; size?: "sm" | "xs" }) {
  const { state, api } = useSession();
  const router = useRouter();
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const member = state.status === "signed-in" && state.me.kind === "member";
  const targetId = keptId(target);
  const signedOut = state.status === "signed-out";
  // No account: the save is kept in this browser and moves to the account at sign-in.
  const kept = useBrowserSaves().some((x) => keptId(x.target) === targetId);

  useEffect(() => {
    if (!member) return;
    let gone = false;
    api.call("listSaves", { query: { things: "1" } }).then((r) => {
      if (gone) return;
      const hit = r.saves.find((s) => s.placeId === targetId || s.eventId === targetId || s.activityId === targetId);
      setSaved(hit?.id ?? null);
    }, () => undefined);
    return () => { gone = true; };
  }, [api, member, targetId]);

  // Not the button's `loading`: that disables it, and a disabled button drops the keyboard's focus.
  const sending = useRef(false);

  const toggle = async () => {
    if (signedOut) return void toggleBrowserSave(browserStore(), target, name);
    if (state.status !== "signed-in") return router.push(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      if (saved) {
        await api.call("deleteSave", { params: { saveId: saved } });
        setSaved(null);
      } else {
        const r = await api.call("createSave", { body: saveBody(target) });
        setSaved(r.save.id);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };
  if (state.status === "signed-in" && !member) return null;
  const on = signedOut ? kept : !!saved;
  return (
    <>
      <Button size={size} variant="ghost" icon="heart" iconWeight={on ? "fill" : "regular"} onClick={toggle} className={busy ? "tn-btn-busy" : undefined} aria-busy={busy || undefined} aria-pressed={on} aria-label={on ? `Saved ${name}. Unsave` : `Save ${name}`}>
        {on ? "Saved" : "Save"}
      </Button>
      {signedOut && kept ? (
        <span className="c-muted" role="status">
          Saved in this browser. <CreateAccountLink /> to keep it everywhere.
        </span>
      ) : null}
      {error ? <span className="c-error" role="alert">{error}</span> : null}
    </>
  );
}

export function ShareButton({ title, text }: { title: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {
        // Closed the share sheet: nothing to do.
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button size="sm" variant="ghost" icon="share-fat" iconWeight="regular" onClick={share}>
      {copied ? "Link copied" : "Share"}
    </Button>
  );
}

/** Suggest to plan: shown only when you are in an open plan (docs/product/11 F-3 step 4). */
export function SuggestToPlan({ target, name }: { target: Target; name: string }) {
  const { state, api } = useSession();
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "warning" | "error"; text: string; planId?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (state.status !== "signed-in") return;
    let gone = false;
    api.call("listPlans").then((r) => !gone && setPlans(r.plans.filter((p) => isOpen(p.status) && p.myState !== "out")), () => undefined);
    return () => { gone = true; };
  }, [api, state.status]);

  if (!plans.length) return null;
  const pitch = async (planId: string) => {
    setBusy(planId);
    setMsg(null);
    try {
      const r = await api.call("createPitch", { params: { planId }, body: { ...(target.kind === "place" ? { placeId: target.placeId } : target.kind === "event" ? { eventId: target.eventId } : { activityId: target.activityId }), source: "search" } });
      setMsg(r.warning ? { tone: "warning", text: r.warning, planId } : { tone: "success", text: `Pitched ${name}. ${r.allowance.left} pitch${r.allowance.left === 1 ? "" : "es"} left.`, planId });
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Button size="sm" variant="secondary" icon="users-three" onClick={() => setOpen(true)}>Suggest to plan</Button>
      <Sheet open={open} title="Pitch it to a plan" onClose={() => setOpen(false)}>
        <div className="c-stack">
          {plans.map((p) => (
            <div key={p.id} className="c-row-between c-soft">
              <div>
                <Text variant="label" as="p">{planTitle(p)}</Text>
                <Text variant="caption" color="muted" as="p">{windowText({ planDate: p.planDate, proposedWindow: null })} · {p.memberCount} {p.memberCount === 1 ? "person" : "people"}</Text>
              </div>
              <Button size="sm" onClick={() => pitch(p.id)} loading={busy === p.id}>Pitch it</Button>
            </div>
          ))}
          {msg ? (
            <Notice tone={msg.tone === "error" ? "error" : msg.tone}>
              {msg.text} {msg.planId ? <a href={`/plans/${msg.planId}`}>Open the plan</a> : null}
            </Notice>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}

export function DirectionsLink({ lat, lng, name, size = "sm" }: { lat: number; lng: number; name: string; size?: "sm" | "xs" }) {
  return (
    <ButtonLink href={`https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`} variant="ghost" size={size} icon="navigation-arrow" external aria-label={`Directions to ${name} (opens a map in a new tab)`}>
      Directions
    </ButtonLink>
  );
}

/** Where "Sign in" comes back to: the page the sheet was opened on. */
const signInHref = () => `/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`;

/** Both sheets need a full account; a web guest is asked to make one too. */
function SignInFirst({ why, onClose }: { why: string; onClose: () => void }) {
  return (
    <>
      <Text variant="body" color="text-2">{why}</Text>
      <ButtonLink href={signInHref()} full>Sign in</ButtonLink>
      <Button variant="ghost" onClick={onClose}>Not now</Button>
    </>
  );
}

/** An API older than this web build has no such route: say that nothing was sent, in plain words. */
export const sendError = (e: unknown) =>
  e instanceof ApiCallError && e.status === 404 && /endpoint/i.test(e.message) ? "We couldn't send this yet. Nothing was sent." : errorText(e);

export const reportDoneText = (done: { repeat: boolean; checked?: boolean }) =>
  done.checked ? "We checked your last report on this page. You can send another a day after that one."
    : done.repeat ? "We already have your report on this page. A person on our team will check it."
      : "Thanks. A person on our team checks every report.";

type ReportTarget = { kind: ListingKind; id: string };

/** "Report a problem" (C11): bottom of the place and event pages. A person checks every report.
 * With no target (a list of results) it says where to report instead. */
export function ReportProblem({ name, target }: { name: string; target?: ReportTarget }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="c-link-btn" onClick={() => setOpen(true)}>Report a problem</button>
      <Sheet open={open} title={`Something wrong with ${name}?`} onClose={() => setOpen(false)}>
        {target ? (
          <ReportForm target={target} onClose={() => setOpen(false)} />
        ) : (
          <div className="c-stack">
            <Text variant="body" color="text-2">Open the place or event that is wrong and use Report a problem there, so our team knows which one you mean.</Text>
            <Button variant="secondary" onClick={() => setOpen(false)}>Close</Button>
          </div>
        )}
      </Sheet>
    </>
  );
}

/** Mounted only while the sheet is open, so it starts clean each time. */
export function ReportForm({ target, onClose }: { target: ReportTarget; onClose: () => void }) {
  const { state, api } = useSession();
  const [reason, setReason] = useState<ListingReportReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ repeat: boolean; checked?: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === "loading") return <Text variant="body" color="muted">One moment…</Text>;
  if (state.status !== "signed-in" || state.me.kind !== "member")
    return <div className="c-stack"><SignInFirst why="Sign in to report a problem." onClose={onClose} /></div>;
  if (done)
    return (
      <div className="c-stack">
        <Notice tone="success">{reportDoneText(done)}</Notice>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    );

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.call("reportListing", { body: { kind: target.kind, id: target.id, reason, ...(note.trim() ? { note: note.trim() } : {}) } });
      setDone({ repeat: r.repeat, checked: r.checked });
    } catch (e) {
      setError(sendError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ReportFields
      choices={{ label: "What's wrong", options: LISTING_REPORT_REASONS[target.kind], selected: reason, onSelect: setReason }}
      note={{ label: "Tell us more (optional)", value: note, onChange: setNote, max: LISTING_NOTE_MAX }}
      hint="Don't include phone numbers or anyone's personal details."
      error={error}
      send={{ label: "Send report", busy, disabled: !reason, onSend: send }}
    />
  );
}

/** "Claim this page" (a place not claimed yet). Sends a request a person checks; it gives no access. */
export function ClaimThisPage({ placeId, name }: { placeId: string; name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="c-link-btn" onClick={() => setOpen(true)}>Is this your venue? Claim this page</button>
      <Sheet open={open} title={`Claim ${name}`} onClose={() => setOpen(false)}>
        <ClaimForm placeId={placeId} onClose={() => setOpen(false)} />
      </Sheet>
    </>
  );
}

function ClaimForm({ placeId, onClose }: { placeId: string; onClose: () => void }) {
  const { state, api } = useSession();
  const [role, setRole] = useState<PageClaimRole>("owner");
  const [link, setLink] = useState("");
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ repeat: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === "loading") return <Text variant="body" color="muted">One moment…</Text>;
  if (state.status !== "signed-in" || state.me.kind !== "member")
    return <div className="c-stack"><SignInFirst why="Sign in with your own phone number to ask for this page." onClose={onClose} /></div>;
  if (done)
    return (
      <div className="c-stack">
        <Notice tone="success">{done.repeat ? "Your request is already waiting. A person checks it before anything changes." : "Request received. A person checks it before anything changes."}</Notice>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    );

  if (!VENUE_TERMS.final)
    return (
      <div className="c-stack">
        <Notice tone="warning">{VENUE_TERMS_NOT_FINAL}</Notice>
        <a href="/venues/terms" target="_blank" rel="noopener noreferrer">Read the venue terms</a>
        <Button variant="secondary" onClick={onClose}>Close</Button>
      </div>
    );

  // A bare "saffron.co.ke" is what people type: read it as https.
  const full = !link.trim() || /^[a-z][a-z0-9+.-]*:/i.test(link.trim()) ? link.trim() : `https://${link.trim()}`;
  const good = webLink(full) !== null;
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.call("requestPageClaim", { params: { placeId }, body: { role, link: full, termsVersion: VENUE_TERMS_VERSION } });
      setDone({ repeat: r.repeat });
    } catch (e) {
      setError(sendError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="c-stack">
      <Text variant="body" color="text-2">Claiming is free. Show us a page that links you to this place. A person checks every request, and you get no access until they say yes.</Text>
      <ChipRow label="Your role">
        <Chip selected={role === "owner"} onClick={() => setRole("owner")}>Owner</Chip>
        <Chip selected={role === "manager"} onClick={() => setRole("manager")}>Manager</Chip>
      </ChipRow>
      <TextField label="Website or social page of the place" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" maxLength={480} outline
        error={link.trim() && !good ? "That doesn't look like a web address." : undefined} />
      <Toggle label="I accept the venue terms" checked={terms} onChange={setTerms} />
      <a href="/venues/terms" target="_blank" rel="noopener noreferrer">Read the venue terms</a>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button onClick={send} loading={busy} disabled={!good || !terms}>Send request</Button>
    </div>
  );
}
