"use client";
/**
 * How guests book, and booking requests by WhatsApp (B22's opt-in routes, live). Turning requests
 * on asks the V-OPT question on its own (docs/legal/07); a number not yet proven gets a code to
 * send from it first.
 */
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Icon, Notice, Text, TextField } from "@tonightly/ui-web";
import { VENUE_TERMS_VERSION } from "../../_lib/config";
import { errorStatus, errorText } from "../../_lib/errors";
import { ago, looksLikePhone, phoneForApi, phoneText } from "../../_lib/format";
import { BOOKING_METHOD_LABEL, OPTIN_LABEL } from "../../_lib/labels";
import { onRadioKeys, radioTab } from "../../_lib/radios";
import { BOOKING_METHODS } from "../../_lib/rules";
import { useVenueSession } from "../../_lib/session";
import { OPTIN } from "../../_lib/terms";
import type { BookingMethod, Listing, VenueWhatsapp, WhatsappCode } from "../../_lib/types";
import { useUnsaved } from "../../_lib/leave";
import { useVenueArea } from "../VenueArea";
import { ButtonLink, Loading, Section, SourceNote, Status } from "../ui";
import { useSave } from "./useSave";

export function BookingMethodCard({ listing, canEdit }: { listing: Listing; canEdit: boolean }) {
  const [method, setMethod] = useState<BookingMethod | null>(listing.fields.bookingMethod);
  const { save, confirm, state, busy } = useSave();
  const src = listing.sources.bookingMethod;
  useUnsaved("booking", method !== listing.fields.bookingMethod);
  return (
    <Section id="booking" title="How guests book" intro="Tilly uses this to plan nights out. Pick what you really do.">
      <fieldset className="v-fieldset" disabled={!canEdit}>
        <legend className="tn-sr">Booking method</legend>
        <div className="v-options" role="radiogroup" aria-label="How guests book" onKeyDown={onRadioKeys}>
          {BOOKING_METHODS.map((m, i) => {
            const l = BOOKING_METHOD_LABEL[m];
            const on = method === m;
            return (
              <button key={m} type="button" role="radio" aria-checked={on} tabIndex={radioTab(on, !method, i === 0)} className={`v-option v-option-sm${on ? " v-option-on" : ""}`} onClick={() => setMethod(m)}>
                <span className="v-option-icon" aria-hidden><Icon name={l.icon} weight={on ? "fill" : "regular"} /></span>
                <span className="tn-grow"><Text variant="label" as="span" className="v-block">{l.label}</Text><Text variant="caption" color="muted" as="span">{l.hint}</Text></span>
                <span className="v-radio" aria-hidden />
              </button>
            );
          })}
        </div>
        <div className="v-save">
          <SourceNote source={src} />
          <span className="tn-grow" />
          {src && listing.fields.bookingMethod && method === listing.fields.bookingMethod ? <Button variant="ghost" size="sm" disabled={busy} onClick={() => void confirm(["bookingMethod"])}>Still right</Button> : null}
          <Button size="sm" loading={busy} disabled={!method || (method === listing.fields.bookingMethod && src?.kind === "venue")} onClick={() => method && void save({ bookingMethod: method })}>Save</Button>
        </div>
        <Status state={state} />
      </fieldset>
    </Section>
  );
}

type Wa = { kind: "loading" } | { kind: "denied" } | { kind: "error"; text: string } | { kind: "ok"; wa: VenueWhatsapp };

export function WhatsappCard({ suggestedNumber }: { suggestedNumber: string | null }) {
  const { venue } = useVenueSession();
  const { placeId, role } = useVenueArea();
  const [wa, setWa] = useState<Wa>({ kind: "loading" });
  const [asking, setAsking] = useState(false);
  const [number, setNumber] = useState(suggestedNumber ?? "");
  const [code, setCode] = useState<WhatsappCode | null>(null);
  const [state, setState] = useState<{ kind: "idle" } | { kind: "saved"; text: string } | { kind: "error"; text: string }>({ kind: "idle" });
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await venue("getVenueWhatsapp", { params: { placeId } });
      setWa({ kind: "ok", wa: r.whatsapp });
      return r.whatsapp;
    } catch (e) {
      // A failed check while waiting keeps the last good answer (and the code on screen).
      setWa((w) => (w.kind === "ok" && errorStatus(e) !== 403 ? w : errorStatus(e) === 403 ? { kind: "denied" } : { kind: "error", text: errorText(e) }));
      return null;
    }
  }, [venue, placeId]);

  useEffect(() => {
    void load();
  }, [load]);

  // While a new number waits for its code, look every few seconds.
  const pending = wa.kind === "ok" && wa.wa.state === "pending";
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 4000);
    return () => clearInterval(t);
  }, [pending, load]);

  async function turnOn() {
    if (!looksLikePhone(number)) return setState({ kind: "error", text: "Check the number, like 0712 345 678." });
    setBusy(true);
    setState({ kind: "idle" });
    try {
      const r = await venue("putVenueWhatsapp", { params: { placeId }, body: { whatsappNumber: phoneForApi(number), termsVersion: VENUE_TERMS_VERSION, agree: true } });
      setWa({ kind: "ok", wa: r.whatsapp });
      setCode(r.whatsapp.confirm);
      setAsking(false);
      setState({ kind: "saved", text: r.whatsapp.state === "on" ? "Booking requests are on." : "Almost there: send the code below from that WhatsApp." });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setConfirmOff(false);
    setBusy(true);
    try {
      const r = await venue("deleteVenueWhatsapp", { params: { placeId } });
      setWa({ kind: "ok", wa: r.whatsapp });
      setCode(null);
      setState({ kind: "saved", text: "Booking requests are off." });
    } catch (e) {
      setState({ kind: "error", text: errorText(e) });
    } finally {
      setBusy(false);
    }
  }

  const head = wa.kind === "ok" ? <Badge tone={OPTIN_LABEL[wa.wa.state].tone} icon="whatsapp-logo" iconWeight="fill">{OPTIN_LABEL[wa.wa.state].text}</Badge> : null;
  return (
    <Section id="whatsapp" title="Booking requests on WhatsApp" aside={head}
      intro="When a group picks you, Tilly, Plansy's booking assistant, sends the request to your WhatsApp. You reply yes, no or another time. Nothing to install.">
      {wa.kind === "loading" ? <Loading label="Loading your WhatsApp setting" /> : null}
      {wa.kind === "denied" ? <Notice tone="plain">Only the owner or a manager can see and change this.</Notice> : null}
      {wa.kind === "error" ? <Notice tone="error">{wa.text}</Notice> : null}
      {wa.kind === "ok" ? (
        <>
          {wa.wa.state === "on" ? (
            <Text variant="body" as="p">Requests go to the WhatsApp number ending in {wa.wa.numberEndsWith}{wa.wa.optedInAt ? `, since ${ago(wa.wa.optedInAt)}` : ""}.</Text>
          ) : null}
          {wa.wa.state === "paused" ? <Notice tone="warning">Our team has paused requests to your venue for now. We&apos;ll message you about it. Nothing for you to do.</Notice> : null}
          {wa.wa.state === "stopped" ? <Notice tone="plain">You sent STOP from your WhatsApp, so requests are off. Send START from that number, or turn them on here.</Notice> : null}
          {wa.wa.state === "pending" ? (
            <div className="v-stack-sm">
              <Text variant="body" as="p">Waiting for one message from the number ending in {wa.wa.numberEndsWith}.</Text>
              {code ?? wa.wa.confirm ? (
                <>
                  <p className="v-code">CLAIM {(code ?? wa.wa.confirm)!.code}</p>
                  <ButtonLink href={(code ?? wa.wa.confirm)!.link} variant="whatsapp" icon="whatsapp-logo" external>Open WhatsApp</ButtonLink>
                </>
              ) : (
                <Text variant="caption" color="muted" as="p">Lost the code? Turn requests on again below for a new one.</Text>
              )}
            </div>
          ) : null}

          {role !== "host" && wa.wa.state !== "paused" ? (
            asking ? (
              <div className="v-optin">
                <TextField label="Your venue's WhatsApp number" type="tel" inputMode="tel" placeholder="0712 345 678" value={number} outline onChange={(e) => setNumber(e.target.value)}
                  hint="The venue's business number, not a staff member's own." />
                <Text variant="label" as="p">{OPTIN.question(looksLikePhone(number) ? phoneText(number) : "this number")}</Text>
                <Text variant="caption" color="text-2" as="p">{OPTIN.body}</Text>
                <div className="v-actions v-actions-stack">
                  <Button variant="whatsapp" icon="whatsapp-logo" loading={busy} onClick={() => void turnOn()}>{OPTIN.yes}</Button>
                  <Button variant="secondary" disabled={busy} onClick={() => setAsking(false)}>{OPTIN.no}</Button>
                </div>
                <Text variant="caption" color="muted" as="p">We record when and how you agreed.</Text>
              </div>
            ) : (
              <div className="v-actions">
                {wa.wa.state === "on" && confirmOff ? (
                  <div className="v-confirm" role="group" aria-label="Turn off booking requests?">
                    <Text variant="caption" as="p">Turn off booking requests? Requests still open will close, and guests see your other ways to book.</Text>
                    <div className="v-actions">
                      <Button variant="danger" size="sm" loading={busy} onClick={() => void turnOff()}>Yes, turn off</Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmOff(false)}>Keep them on</Button>
                    </div>
                  </div>
                ) : wa.wa.state === "on" ? (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>Use another number</Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmOff(true)}>Turn off</Button>
                  </>
                ) : (
                  <Button variant="whatsapp" icon="whatsapp-logo" size="sm" onClick={() => setAsking(true)}>{wa.wa.state === "pending" ? "Get a new code" : "Turn on booking requests"}</Button>
                )}
              </div>
            )
          ) : null}
        </>
      ) : null}
      <Status state={state} />
    </Section>
  );
}
