"use client";
/**
 * V1 to V3: "Is this your place?", how you'll prove it, the venue terms, the WhatsApp booking
 * opt-in (its own question, never inside the terms: docs/legal/07), then the proof itself.
 *
 * Proof by code (B22): the venue sends "CLAIM <code>" from the WhatsApp number on its listing, which
 * proves it holds that number. Site link and documents go to our team.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { VENUE_TERMS, VENUE_TERMS_NOT_FINAL } from "@tonightly/contracts";
import { Badge, Button, Chip, CredentialMark, Freshness, Icon, Illustration, Notice, Text, TextField, TrackerSteps, TrustLabel, type TrackerStep } from "@tonightly/ui-web";
import { SUPPORT_EMAIL, landingPage } from "@/src/legal-links";
import { placePageHref, VENUE_TERMS_VERSION } from "../../_lib/config";
import { readDraft, writeDraft } from "../../_lib/draft";
import { AccountChanged, CLAIMS_WAIT, errorText, isNotOpen } from "../../_lib/errors";
import { CATEGORY_LABEL, ago, maskPhone, phoneText, untilText, words } from "../../_lib/format";
import { onRadioKeys, radioTab } from "../../_lib/radios";
import { useVenueSession } from "../../_lib/session";
import { OPTIN, PROMISES, TERMS_SUMMARY } from "../../_lib/terms";
import type { ClaimMethod, ClaimRole, VenueClaim, WhatsappCode } from "../../_lib/types";
import { DOCUMENT_TYPES, fileProblem, putFile } from "../../_lib/upload";
import { SignIn } from "../SignIn";
import { TopBar } from "../Shell";
import { ButtonLink, Check, Loading } from "../ui";

export type ClaimPlace = {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  address: string | null;
  isClaimed: boolean;
  /** The venue's listed WhatsApp (a business number, already public on its page). */
  whatsapp: string | null;
  lastVerified: string | null;
  source: string | null;
};

type Phase = "start" | "method" | "terms" | "optin" | "waiting" | "done";
const POLL_MS = 4000;
const CLAIM_STOPPED = "The account that started this claim is no longer signed in here, so the claim was not sent. To send it, sign in with that account and start again.";
const isLink = (s: string) => /^https?:\/\/[^\s]+\.[^\s]+/.test(s.trim());

export function ClaimFlow({ place }: { place: ClaimPlace }) {
  const { state, claimsOpen } = useVenueSession();
  // The page was drawn from the listing as it was: a claim that has just gone through shows at once.
  const [claimed, setClaimed] = useState(false);
  const onClaimed = useCallback(() => setClaimed(true), []);
  // A claim stopped because its account is no longer signed in. Kept here: its steps are gone by then.
  const [stopped, setStopped] = useState(false);
  if (!claimsOpen) return <NotOpenHere place={place} />;
  return (
    <div className="v-page">
      <TopBar />
      <main className="v-claim" id="main">
        <PlaceSide place={claimed ? { ...place, isClaimed: true } : place} />
        <div className="v-claim-main">
          {stopped ? <Notice tone="error">{CLAIM_STOPPED}</Notice> : null}
          {state.status === "loading" ? <Loading /> : state.status === "signed-out" ? (
            <>
              <Intro place={place} />
              <SignIn title="First, sign in" intro={VENUE_TERMS.final ? "Use your own phone number. Next you'll prove the venue is yours." : "Use your own phone number."} />
            </>
          ) : (
            // One person's choices never stay on screen for the next.
            <Steps key={state.me.id} place={place} onClaimed={onClaimed} onStopped={setStopped} />
          )}
        </div>
      </main>
    </div>
  );
}

/** An old or shared claim link while claims are not open: no step, and nothing asked. */
function NotOpenHere({ place }: { place: ClaimPlace }) {
  return (
    <div className="v-page">
      <TopBar />
      <main className="v-narrow" id="main">
        <section className="v-card" aria-labelledby="v-notopen">
          <Text variant="title-2" as="h1" id="v-notopen">{place.name}</Text>
          <Text variant="body" color="text-2" as="p">Venues can&apos;t take over their page here right now.</Text>
          <div className="v-actions">
            <ButtonLink href={placePageHref(place.id)}>See the page</ButtonLink>
            <ButtonLink href="/venues" variant="ghost">Your venues</ButtonLink>
          </div>
          <NotYours />
        </section>
      </main>
    </div>
  );
}

function PlaceSide({ place }: { place: ClaimPlace }) {
  return (
    <aside className="v-card v-claim-place" aria-label="The listing">
      <Illustration kind={place.category === "drinks" || place.category === "nightlife" ? "rooftop" : "dinner"} className="v-claim-art" />
      <div className="v-claim-place-body">
        <Text variant="title-3" as="h2">{place.name}</Text>
        <Text variant="caption" color="muted" as="p">{[place.subcategory ? words(place.subcategory) : CATEGORY_LABEL[place.category], place.address].filter(Boolean).join(" · ")}</Text>
        <div className="v-badges">
          {place.isClaimed ? <TrustLabel kind="claimed" /> : <TrustLabel kind="not-claimed" />}
          <Freshness stale={!place.lastVerified}>{place.source ? `From ${place.source}` : "Found by our team"}{place.lastVerified ? `, checked ${ago(place.lastVerified)}` : ""}</Freshness>
        </div>
        <Text variant="caption" color="muted" as="p">
          {place.whatsapp ? `Listed WhatsApp: ${maskPhone(place.whatsapp)}` : "No WhatsApp number listed."}
        </Text>
      </div>
    </aside>
  );
}

function Intro({ place }: { place: ClaimPlace }) {
  return (
    <div className="v-hero v-hero-tight">
      <Text variant="overline" color="accent" as="p">Claim your listing</Text>
      <Text variant="display" as="h1">Is this your place?</Text>
      <Text variant="body-lg" color="text-2" as="p">
        {VENUE_TERMS.final ? `Claim ${place.name} free to fix your hours and details, and to reply to Takes.` : `${CLAIMS_WAIT} A claim is free, and will let you fix the hours and details of ${place.name} and reply to Takes.`} Menu, photos and the bookings list come later.
      </Text>
      <NotYours />
    </div>
  );
}

function NotYours() {
  const form = landingPage("/takedown/");
  return (
    <Text variant="caption" color="muted" as="p">
      Not your place? Want it removed? {form ? <a href={form} target="_blank" rel="noopener noreferrer">Ask us</a> : <>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></>}, done within 24 hours.
    </Text>
  );
}

function Steps({ place, onClaimed, onStopped }: { place: ClaimPlace; onClaimed: () => void; onStopped: (stopped: boolean) => void }) {
  const { venue, api, state, mockOn } = useVenueSession();
  const me = state.status === "signed-in" ? state.me : null;
  // What was picked before a reload. Steps draws only in the browser, once signed in.
  const userId = me?.id ?? "";
  const [draft] = useState(() => readDraft(userId, place.id));
  const allowed = (m: ClaimMethod) => (m === "code" ? !!place.whatsapp : m === "documents" ? mockOn : true);
  const [method, setMethod] = useState<ClaimMethod>(() => (draft.method && allowed(draft.method) ? draft.method : place.whatsapp ? "code" : "site_link"));
  const [role, setRole] = useState<ClaimRole>(draft.role ?? "owner");
  const [firstName, setFirstName] = useState(draft.firstName ?? "");
  const [siteLink, setSiteLink] = useState(draft.siteLink ?? "");
  const [files, setFiles] = useState<File[]>([]);
  const [terms, setTerms] = useState(draft.terms ?? false);
  // Back to the method step when its answer is gone: chosen files do not survive a reload, the way picked
  // may no longer be open (the number left the listing), and a claim by link needs its link.
  const [phase, setPhase] = useState<Phase>(() => {
    const p = draft.phase ?? "start";
    if (p === "start") return p;
    if (method === "documents" || (draft.method && draft.method !== method) || (method === "site_link" && !isLink(siteLink))) return "method";
    return p === "optin" && (method !== "code" || !VENUE_TERMS.final) ? "terms" : p;
  });
  const [loaded, setLoaded] = useState(false);
  const [claim, setClaim] = useState<VenueClaim | null>(null);
  const [code, setCode] = useState<WhatsappCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejected, setRejected] = useState<VenueClaim | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Where this person already is with this venue.
  const refresh = useCallback(async () => {
    const { claims } = await venue("listMyVenueClaims");
    const mine = claims.filter((c) => c.placeId === place.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
    if (mine?.status === "verified") {
      setClaim(mine);
      setPhase("done");
    } else if (mine?.status === "pending") {
      setClaim(mine);
      setPhase("waiting");
    } else if (mine?.status === "rejected") {
      setRejected(mine);
      setClaim(null);
      setPhase((p) => (p === "waiting" ? "start" : p));
    }
    return mine;
  }, [venue, place.id]);

  useEffect(() => {
    let live = true;
    // Loads once on mount; the state is set after the answer arrives, not synchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh()
      .catch((e) => live && setError(errorText(e)))
      .finally(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [refresh]);

  // Waiting for the WhatsApp message: ask every few seconds while the page is open.
  const [pollSince, setPollSince] = useState(() => Date.now());
  useEffect(() => {
    if (phase !== "waiting" || claim?.method !== "code") return;
    const since = Date.now();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPollSince(since);
    const t = setInterval(() => {
      setNow(Date.now());
      if (document.visibilityState !== "visible" || Date.now() - since > 20 * 60_000) return;
      void refresh().catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(t);
    // A new code starts the 20 minutes of asking again.
  }, [phase, claim?.method, code?.code, refresh]);

  useEffect(() => {
    if (phase === "waiting" || phase === "done") writeDraft(userId, place.id, null);
    else writeDraft(userId, place.id, { phase, method, role, firstName, siteLink, terms });
  }, [userId, place.id, phase, method, role, firstName, siteLink, terms]);

  useEffect(() => {
    if (phase === "done") onClaimed();
  }, [phase, onClaimed]);

  // After a step, focus goes to the new step's heading, so keyboard and screen reader users carry on from there.
  // Arriving on the page leaves focus alone, except on the success card.
  const boxRef = useRef<HTMLDivElement | null>(null);
  const seen = useRef<Phase | null>(null);
  useEffect(() => {
    if (!loaded) return;
    const first = seen.current === null;
    const changed = seen.current !== phase;
    seen.current = phase;
    if (!changed || (first && phase !== "done")) return;
    const heading = boxRef.current?.querySelector<HTMLElement>("section h1");
    if (!heading) return;
    heading.tabIndex = -1;
    heading.classList.add("v-focus-target");
    heading.focus();
  }, [phase, loaded]);

  if (!loaded) return <Loading label="Checking your claims" />;

  const needName = !me?.firstName;
  const canOptIn = method === "code" && !!place.whatsapp;

  async function submit(whatsappBookings: boolean) {
    setBusy(true);
    setError(null);
    onStopped(false);
    try {
      // Every call goes out for the person these steps were drawn for, or not at all (session.tsx).
      if (needName && firstName.trim()) await api.call("updateMe", { body: { firstName: firstName.trim() } });
      let documentPaths: string[] | undefined;
      if (method === "documents") {
        documentPaths = [];
        for (const f of files) {
          const up = await venue("startClaimUpload", { body: { purpose: "claim_document", contentType: f.type, bytes: f.size } });
          documentPaths.push(await putFile(up, f));
        }
      }
      const r = await venue("startVenueClaim", {
        body: {
          placeId: place.id,
          method,
          role,
          termsVersion: VENUE_TERMS_VERSION,
          whatsappBookings: method === "code" ? whatsappBookings : false,
          ...(method === "site_link" ? { siteLink: siteLink.trim() } : {}),
          ...(documentPaths ? { documentPaths } : {}),
        },
      });
      setClaim(r.claim);
      setCode(r.whatsappCode);
      setRejected(null);
      setPhase(r.claim.status === "verified" ? "done" : "waiting");
    } catch (e) {
      if (e instanceof AccountChanged) onStopped(true);
      else setError(isNotOpen(e) ? "Document upload comes later. Use the WhatsApp code or a link from your website for now." : errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function newCode() {
    if (!claim) return;
    setBusy(true);
    setError(null);
    try {
      const r = await venue("newVenueClaimCode", { params: { claimId: claim.id } });
      setClaim(r.claim);
      setCode(r.whatsappCode);
      setNow(Date.now());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    if (!claim) return;
    setBusy(true);
    setError(null);
    try {
      await venue("withdrawVenueClaim", { params: { claimId: claim.id } });
      setClaim(null);
      setCode(null);
      setPhase("start");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function nextFromMethod() {
    setError(null);
    if (method === "site_link" && !isLink(siteLink)) return setError("Paste the full link, starting with https://");
    if (method === "documents" && !files.length) return setError("Add at least one document.");
    if (needName && !firstName.trim()) return setError("Add your first name.");
    setPhase("terms");
  }
  const onEnter = (e: { key: string; preventDefault: () => void }) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    nextFromMethod();
  };

  const order: Phase[] = ["method", "terms", "optin", "waiting"];
  const at = order.indexOf(phase === "start" ? "method" : phase === "done" ? "waiting" : phase);
  const steps: TrackerStep[] = [
    { label: "How you'll prove it", detail: mockOn ? "WhatsApp code, website link or documents" : "WhatsApp code or website link" },
    { label: "Venue terms", detail: "Three promises, in plain words" },
    method === "code" ? { label: "Booking requests", detail: "Your choice now; they come later" } : { label: "Booking requests", detail: "Later, on your venue page" },
    { label: phase === "done" ? "Claimed" : "Prove it", detail: method === "code" ? "Send one message" : "Our team checks" },
  ].map((s, i) => ({ ...s, state: phase === "done" || i < at ? "done" : i === at ? "now" : "next" }));

  return (
    <div className="v-stack" ref={boxRef}>
      <div className="v-claim-steps"><TrackerSteps steps={steps} label="Claim progress" /></div>
      {error ? <Notice tone="error">{error}</Notice> : null}

      {phase === "start" ? (
        <section className="v-card" aria-labelledby="v-start">
          <Text variant="overline" color="accent" as="p">Claim your listing</Text>
          <Text variant="title-1" as="h1" id="v-start">Is this your place?</Text>
          <Text variant="body" color="text-2" as="p">{VENUE_TERMS.final ? "Claim it free to fix your hours and details, and to reply to Takes." : `${CLAIMS_WAIT} A claim is free, and will let you fix your hours and details, and reply to Takes.`} Menu, photos and the bookings list come later.{VENUE_TERMS.final ? " It takes about 10 minutes." : ""}</Text>
          {rejected ? <Notice tone="plain">Your last claim for {place.name} was not approved. If you run it, try again{mockOn ? ": documents work best" : " with a link from your website or Instagram"}.</Notice> : null}
          {place.isClaimed ? (
            <Notice tone="warning">Someone has already claimed {place.name}.{VENUE_TERMS.final ? " If you run it now, go on: our team checks your claim, and the earlier one ends if yours is right." : ""}</Notice>
          ) : null}
          <div className="v-actions">
            <Button onClick={() => { onStopped(false); setPhase("method"); }} iconRight="caret-right">Yes, it's mine</Button>
          </div>
          <NotYours />
        </section>
      ) : null}

      {phase === "method" ? (
        <section className="v-card" aria-labelledby="v-method">
          <Text variant="title-2" as="h1" id="v-method">How will you prove it&apos;s yours?</Text>
          <div className="v-options" role="radiogroup" aria-label="Way to prove it" onKeyDown={onRadioKeys}>
            <Option on={method === "code"} disabled={!place.whatsapp} onPick={() => setMethod("code")} icon="whatsapp-logo" title="A code by WhatsApp (fastest)"
              body={place.whatsapp ? `Send one message from the venue's WhatsApp, ${maskPhone(place.whatsapp)}. Done in a minute.` : `There is no WhatsApp number on this listing. Use a link${mockOn ? " or documents" : ""}.`} />
            <Option on={method === "site_link"} onPick={() => setMethod("site_link")} icon="link" title="A link from your website or Instagram"
              body="A page on your own site or your Instagram bio that links to your Plansy page. Our team checks it, usually within 1 working day." />
            <Option on={method === "documents"} disabled={!mockOn} onPick={() => setMethod("documents")} icon="storefront" title="Documents"
              body={mockOn ? "A business permit or liquor licence with the venue's name. Our team checks it, usually within 1 working day." : "Document upload comes later. Use the WhatsApp code or a link for now."} />
          </div>
          {method === "site_link" ? (
            <TextField label="Link to the page" type="url" inputMode="url" placeholder="https://saffronyard.co.ke/about" value={siteLink} outline
              onChange={(e) => setSiteLink(e.target.value)} onKeyDown={onEnter} hint="Add a link to your Plansy page on it first, then paste the page here." />
          ) : null}
          {method === "documents" ? <DocumentPicker files={files} setFiles={setFiles} /> : null}
          <fieldset className="v-fieldset">
            <legend className="tn-field-label">Your role at the venue</legend>
            <div className="tn-chips">
              <Chip selected={role === "owner"} onClick={() => setRole("owner")} aria-pressed={role === "owner"}>Owner</Chip>
              <Chip selected={role === "manager"} onClick={() => setRole("manager")} aria-pressed={role === "manager"}>Manager</Chip>
            </div>
          </fieldset>
          {needName ? (
            <TextField label="Your first name" autoComplete="given-name" maxLength={40} value={firstName} outline onChange={(e) => setFirstName(e.target.value)} onKeyDown={onEnter}
              hint="So our team knows who to talk to. It becomes the name on your Plansy account, so people see it on your plans, Takes and comments." />
          ) : null}
          <div className="v-actions">
            <Button variant="ghost" onClick={() => setPhase("start")}>Back</Button>
            <Button iconRight="caret-right" onClick={nextFromMethod}>Next</Button>
          </div>
        </section>
      ) : null}

      {phase === "terms" ? (
        <section className="v-card" aria-labelledby="v-terms">
          <Text variant="title-2" as="h1" id="v-terms">Venue terms</Text>
          <Text variant="body" color="text-2" as="p">Three promises first. They hold for every venue on Plansy.</Text>
          <ol className="v-promises">
            {PROMISES.map((p) => (
              <li key={p.title}><Text variant="label" as="p">{p.title}</Text><Text variant="caption" color="text-2" as="p">{p.body}</Text></li>
            ))}
          </ol>
          <details className="v-details">
            <summary className="tn-t-label">Read the rest of the terms</summary>
            {TERMS_SUMMARY.map((s) => (
              <div key={s.title} className="v-terms-part">
                <Text variant="label" as="h3">{s.title}</Text>
                <ul>{s.points.map((p) => <li key={p} className="tn-t-caption">{p}</li>)}</ul>
              </div>
            ))}
            <Text variant="caption" color="muted" as="p">Version {VENUE_TERMS_VERSION}. Kenyan law applies.</Text>
          </details>
          <Text variant="caption" as="p"><a href="/venues/terms" target="_blank" rel="noopener noreferrer">Read the full venue terms</a> (opens in a new tab).</Text>
          {VENUE_TERMS.final ? (
            <Check checked={terms} onChange={setTerms}>I run {place.name} or I&apos;m authorised by the person who does, and I accept the venue terms.</Check>
          ) : (
            <Notice tone="warning">{VENUE_TERMS_NOT_FINAL}</Notice>
          )}
          <div className="v-actions">
            <Button variant="ghost" onClick={() => setPhase("method")}>Back</Button>
            {VENUE_TERMS.final ? (
              <Button disabled={!terms} loading={busy && !canOptIn} iconRight="caret-right" onClick={() => (canOptIn ? setPhase("optin") : void submit(false))}>
                {canOptIn ? "Next" : "Send my claim"}
              </Button>
            ) : null}
          </div>
        </section>
      ) : null}

      {phase === "optin" && place.whatsapp ? (
        <section className="v-card" aria-labelledby="v-optin">
          <Badge tone="dusk" icon="whatsapp-logo" iconWeight="fill">Booking requests</Badge>
          <Text variant="title-2" as="h1" id="v-optin">{OPTIN.question(phoneText(place.whatsapp))}</Text>
          <Text variant="body" color="text-2" as="p">{OPTIN.body}</Text>
          <Text variant="caption" color="muted" as="p">You can change this any time on your venue page.</Text>
          <div className="v-actions v-actions-stack">
            <Button variant="whatsapp" icon="whatsapp-logo" loading={busy} onClick={() => void submit(true)}>{OPTIN.yes}</Button>
            <Button variant="secondary" disabled={busy} onClick={() => void submit(false)}>{OPTIN.no}</Button>
          </div>
          <Button variant="ghost" size="sm" onClick={() => setPhase("terms")}>Back</Button>
        </section>
      ) : null}

      {phase === "waiting" && claim ? (
        claim.method === "code" ? (
          <section className="v-card" aria-labelledby="v-send">
            <Text variant="title-2" as="h1" id="v-send">Send the code from the venue&apos;s WhatsApp</Text>
            {code ? (
              <>
                <Text variant="body" color="text-2" as="p">Open WhatsApp on the phone with the number ending in {code.numberEndsWith}, and send this message to Plansy:</Text>
                <p className="v-code" aria-label={`Message: CLAIM ${code.code.split("").join(" ")}`}>CLAIM {code.code}</p>
                <ButtonLink href={code.link} variant="whatsapp" icon="whatsapp-logo" external full>Open WhatsApp</ButtonLink>
                <Text variant="caption" color="muted" as="p">The code works until {untilText(code.expiresAt)}. It only works from that number.</Text>
              </>
            ) : (
              <Text variant="body" color="text-2" as="p">Get a code, then send it from the venue&apos;s WhatsApp. Codes from before stop working when you get a new one.</Text>
            )}
            {code && Date.parse(code.expiresAt) > now && now - pollSince < 20 * 60_000 ? (
              <div className="v-waiting" role="status" aria-live="polite">
                <Icon name="clock" />
                <Text variant="label">Waiting for your message…</Text>
              </div>
            ) : code ? (
              <Notice tone={place.isClaimed ? "plain" : "warning"}>
                {place.isClaimed
                  ? "Sent it in time? Then our team is checking your claim, usually within 1 working day: come back to Your venues to see the answer. Not sent yet? The code has run out: get a new one."
                  : "This code has run out. Get a new one and send it within the time shown."}
              </Notice>
            ) : null}
            {place.isClaimed ? (
              <Text variant="caption" color="muted" as="p">
                {place.name} already has an owner on Plansy, so after your message our team checks your claim, usually within 1 working day. This page won&apos;t change by itself until then.
              </Text>
            ) : null}
            <div className="v-actions">
              <Button variant={code ? "ghost" : "primary"} size={code ? "sm" : "lg"} loading={busy} onClick={() => void newCode()}>{code ? "Get a new code" : "Get a code"}</Button>
              <WithdrawButton busy={busy} onWithdraw={() => void withdraw()} />
            </div>
          </section>
        ) : (
          <section className="v-card" aria-labelledby="v-check">
            <Icon name="clock" size={32} />
            <Text variant="title-2" as="h1" id="v-check">We&apos;re checking your claim</Text>
            <Text variant="body" color="text-2" as="p">
              A person on our team looks at your {claim.method === "site_link" ? "link" : "documents"}, usually within 1 working day. Come back to Your venues (or this page) to see the answer. You can close this page now.
            </Text>
            <WithdrawButton busy={busy} onWithdraw={() => void withdraw()} />
          </section>
        )
      ) : null}

      {phase === "done" && claim ? (
        <section className="v-card v-done" aria-labelledby="v-done">
          <CredentialMark pill>Claimed and verified</CredentialMark>
          <Text variant="title-1" as="h1" id="v-done">{place.name} is yours</Text>
          <Text variant="body" color="text-2" as="p">
            {mockOn ? "Next: check your hours, how guests book, photos and your menu. About 10 minutes." : "Next: fix your hours and details, and reply to Takes. Menu, photos and the bookings list come later."}
            {claim.whatsappBookings && VENUE_TERMS.final ? " You said yes to booking requests on WhatsApp. They come later." : ""}
          </Text>
          <ButtonLink href={`/venues/${place.id}`} full>Go to your venue page</ButtonLink>
        </section>
      ) : null}
    </div>
  );
}

function WithdrawButton({ busy, onWithdraw }: { busy: boolean; onWithdraw: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button variant="ghost" size="sm" disabled={busy} onClick={() => setAsking(true)}>Withdraw claim</Button>;
  return (
    <span className="v-actions" role="group" aria-label="Withdraw this claim?">
      <Text variant="caption" as="span">Withdraw this claim?</Text>
      <Button variant="danger" size="sm" loading={busy} onClick={onWithdraw}>Yes, withdraw</Button>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>Keep it</Button>
    </span>
  );
}

function Option({ on, onPick, icon, title, body, disabled }: { on: boolean; onPick: () => void; icon: "whatsapp-logo" | "link" | "storefront"; title: string; body: string; disabled?: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={on} tabIndex={radioTab(on, false, false)} disabled={disabled} className={`v-option${on ? " v-option-on" : ""}`} onClick={onPick}>
      <span className="v-option-icon" aria-hidden><Icon name={icon} weight={on ? "fill" : "regular"} size={22} /></span>
      <span className="tn-grow">
        <Text variant="label" as="span" className="v-block">{title}</Text>
        <Text variant="caption" color="muted" as="span">{body}</Text>
      </span>
      <span className="v-radio" aria-hidden />
    </button>
  );
}

function DocumentPicker({ files, setFiles }: { files: File[]; setFiles: (f: File[]) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="tn-field">
      <span className="tn-field-label" id="v-docs-l">Documents (up to 5)</span>
      <label className="v-file">
        <input type="file" accept={DOCUMENT_TYPES.join(",")} multiple aria-labelledby="v-docs-l" onChange={(e) => {
          const picked = [...(e.target.files ?? [])];
          const bad = picked.map((f) => fileProblem(f, DOCUMENT_TYPES, 10)).find(Boolean) ?? null;
          setProblem(bad);
          if (!bad) setFiles([...files, ...picked].slice(0, 5));
          e.target.value = "";
        }} />
        <Icon name="plus" /> <span className="tn-t-label">Add a PDF or photo</span>
      </label>
      {files.length ? (
        <ul className="v-files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="v-file-row">
              <span className="tn-t-caption tn-grow tn-ell">{f.name}</span>
              <Button variant="ghost" size="xs" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}>Remove</Button>
            </li>
          ))}
        </ul>
      ) : null}
      {problem ? <span className="tn-field-error" role="alert"><Icon name="warning-circle" size={14} weight="fill" />{problem}</span> : <span className="tn-field-hint">PDF, JPG or PNG, 10 MB each. Only our team sees them.</span>}
    </div>
  );
}
