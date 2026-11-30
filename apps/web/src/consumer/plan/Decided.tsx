"use client";
// Lock, Deciding and Decided (screens 29, 30), re-plan when nothing could win (32), and the plan
// card for the night (33). Booking by Tilly needs the booking agent (B29); until then the plan card
// gives the venue's own WhatsApp or phone, and says so.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { ResponseOf } from "@tonightly/contracts";
import { Button, Mark, Notice, Text, TillyBubble } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { DirectionsLink } from "../components/PlaceActions";
import { eventHref, placeHref } from "../lib/format";
import { errorText, useSession } from "../session/SessionProvider";
import { Card } from "./PlanSections";
import type { PlanData } from "./usePlan";
import { isOpen, windowText } from "./words";

type Place = ResponseOf<"getPlace">["place"];

export function LockPanel({ data, onChange }: { data: PlanData; onChange: () => void }) {
  const { api } = useSession();
  const { plan, pitches, totals } = data;
  const [deciding, setDeciding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (plan.myRole !== "organiser" || !isOpen(plan.status) || !pitches.length) return null;

  const lock = async () => {
    setDeciding(true);
    setError(null);
    const started = Date.now();
    try {
      await api.call("lockPlan", { params: { planId: plan.id } });
      // A short beat so "Deciding" reads as a moment, not a flicker (screen 29).
      await new Promise((r) => setTimeout(r, Math.max(0, 1200 - (Date.now() - started))));
      onChange();
    } catch (e) {
      setError(errorText(e));
      setDeciding(false);
    }
  };
  return (
    <section className="c-panel-flat" aria-labelledby="lock-h" aria-busy={deciding}>
      {deciding ? (
        <div className="c-center c-stack" style={{ alignItems: "center", padding: "1rem 0" }} role="status">
          <span className="c-moon-rise"><Mark size={72} label={null} /></span>
          <Text variant="title-3" as="p">Deciding…</Text>
          <Text variant="caption" color="muted" as="p">Counting votes and checking it fits everyone.</Text>
        </div>
      ) : (
        <>
          <Text variant="title-3" as="h2" id="lock-h">Ready to decide?</Text>
          <Text variant="body" color="text-2" as="p" style={{ marginTop: 2 }}>
            {totals ? `${totals.voters} ${totals.voters === 1 ? "person has" : "people have"} voted.` : ""} The plan locks on its own at the deadline, or when everyone has voted. You can lock it now once enough people have voted.
          </Text>
          <div className="c-wrap-row" style={{ marginTop: "0.75rem" }}>
            <Button onClick={lock} icon="check-circle">Lock it now</Button>
          </div>
          {error ? <div style={{ marginTop: "0.75rem" }}><Notice tone="warning">{error}</Notice></div> : null}
        </>
      )}
    </section>
  );
}

export function Decided({ data, onChange }: { data: PlanData; onChange: () => void }) {
  const { api } = useSession();
  const { plan, result, pitches } = data;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const winner = result?.winningPitchId ? pitches.find((p) => p.id === result.winningPitchId) ?? null : null;

  useEffect(() => {
    if (!winner?.placeId) return;
    let gone = false;
    api.call("getPlace", { params: { placeId: winner.placeId } }).then((r) => !gone && setPlace(r.place), () => undefined);
    return () => { gone = true; };
  }, [api, winner?.placeId]);

  if (!result) return null;
  const organiser = plan.myRole === "organiser";
  const act = async (name: "confirmResult" | "pickOtherWinner" | "reopenPlan") => {
    setBusy(name);
    setError(null);
    try {
      if (name === "reopenPlan") await api.call("reopenPlan", { params: { planId: plan.id }, body: {} });
      else await api.call(name, { params: { planId: plan.id } });
      onChange();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  if (result.status !== "decided" || !winner) {
    return (
      <section className="c-panel-flat c-stack" aria-labelledby="nowin-h">
        <Text variant="title-2" as="h2" id="nowin-h">No winner this time</Text>
        <TillyBubble>{result.help ?? result.summary ?? "Nothing on the list fits everyone. Pitch a few more spots and vote again."}</TillyBubble>
        {organiser ? <Button onClick={() => act("reopenPlan")} loading={busy === "reopenPlan"} icon="arrow-clockwise">Open voting again</Button> : <Text variant="body" color="muted" as="p">The organiser can open voting again.</Text>}
        {error ? <Notice tone="error">{error}</Notice> : null}
      </section>
    );
  }

  const name = winner.target?.name ?? "The winner";
  const href = winner.placeId ? placeHref({ id: winner.placeId, name }) : winner.eventId ? eventHref({ id: winner.eventId, title: name }) : null;
  const coming = plan.members.filter((m) => m.state === "in" || m.state === "maybe");
  const runnersUp = result.runnerUpIds.map((id) => pitches.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p);
  const wa = place?.whatsapp?.replace(/[^0-9]/g, "");
  const tel = place?.phone ? `tel:${place.phone.replace(/[^0-9+]/g, "")}` : null;
  const when = windowText(plan);

  return (
    <div className="c-stack">
      <section className="c-winner" aria-labelledby="itson-h">
        <div className="c-plan-head" style={{ borderRadius: 0 }}>
          <div className="c-row-between">
            <div>
              <Text variant="overline" color="inherit" as="p" style={{ color: "var(--color-brand-glow-300)" }}>It&apos;s on</Text>
              <Text variant="display" color="inherit" as="h2" id="itson-h" style={{ marginTop: 4 }}>{href ? <Link href={href} style={{ color: "inherit" }}>{name}</Link> : name}</Text>
              <Text variant="body" color="inherit" as="p" style={{ marginTop: 4 }}>{when} · {coming.length} coming</Text>
            </div>
            <span className="c-moon-rise" aria-hidden><Mark size={88} disc="#C7B4FF" discOpacity={0.24} label={null} /></span>
          </div>
        </div>
        <div className="c-stack" style={{ padding: "1.25rem" }}>
          {result.summary ? <TillyBubble>{result.summary}</TillyBubble> : null}
          {result.reasons.length ? (
            <ul className="tn-reasons" style={{ listStyle: "none", padding: 0, margin: 0 }} aria-label="Why it won">
              {result.reasons.map((r) => <li key={r} className="tn-reason"><span className="tn-c-success" aria-hidden>✓</span> {r}</li>)}
            </ul>
          ) : null}
          {result.tieMessage ? (
            <Notice tone="dusk">
              {result.tieMessage}
              {organiser && result.canPickOther ? <> <button type="button" className="c-link-btn" onClick={() => act("pickOtherWinner")} disabled={!!busy}>Pick the other one</button></> : null}
            </Notice>
          ) : null}
          {result.needsOrganiserConfirm && !result.organiserConfirmed ? (
            organiser ? (
              <Notice tone="warning">
                Not everyone voted before the deadline. Happy with this choice?{" "}
                <Button size="xs" onClick={() => act("confirmResult")} loading={busy === "confirmResult"}>Confirm it</Button>
              </Notice>
            ) : (
              <Notice tone="dusk">Not everyone voted, so the organiser is confirming this choice.</Notice>
            )
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </div>
      </section>

      <Card id="night" title="The plan for the night">
        <dl className="c-facts">
          <div><dt>Where</dt><dd>{href ? <Link href={href}>{name}</Link> : name}{place?.address ? `, ${place.address}` : ""}</dd></div>
          <div><dt>When</dt><dd>{when}</dd></div>
          <div><dt>Who</dt><dd>{coming.map((m) => m.firstName ?? "Guest").join(", ") || "Just you so far"}</dd></div>
        </dl>
        <div className="c-mini-actions" style={{ marginTop: "0.875rem" }}>
          {place ? <DirectionsLink lat={place.location.lat} lng={place.location.lng} name={place.name} /> : null}
          <ButtonLink href={`/plans/${plan.id}/square-up`} variant="secondary" size="sm" icon="cards">Square up</ButtonLink>
        </div>
        {organiser && place && place.status !== "closed_permanently" ? (
          <div className="c-stack" style={{ marginTop: "1rem", gap: "0.5rem" }}>
            <Text variant="label" as="p">Book the table</Text>
            <Text variant="caption" color="muted" as="p">Tilly will book for you from the app. For now, message or call the venue yourself: a table for {coming.length}, {when}.</Text>
            <div className="c-mini-actions">
              {wa ? <ButtonLink href={`https://wa.me/${wa}?text=${encodeURIComponent(`Hi ${place.name}, could we book a table for ${coming.length}, ${when}? Thank you.`)}`} variant="whatsapp" size="sm" icon="whatsapp-logo" external>Message on WhatsApp</ButtonLink> : null}
              {tel ? <ButtonLink href={tel} variant="ghost" size="sm" icon="device-mobile">Call them</ButtonLink> : null}
            </div>
          </div>
        ) : null}
      </Card>

      {runnersUp.length ? (
        <Card id="runners" title="Runners-up" note="In case the first choice is full.">
          <ul className="c-stack" style={{ listStyle: "none", padding: 0, margin: 0, gap: "0.375rem" }}>
            {runnersUp.map((p) => <li key={p.id}><Text variant="label" as="span">{p.target?.name ?? "A pitch"}</Text></li>)}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}
