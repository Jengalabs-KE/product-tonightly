"use client";
/** /venues: sign in, your venues, claims waiting, and "find your venue" to start a claim. */
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { VENUE_TERMS } from "@tonightly/contracts";
import { Badge, Button, Icon, Notice, Text, TextField, TrustLabel } from "@tonightly/ui-web";
import { CLAIMS_WAIT, errorText, isNotOpen } from "../_lib/errors";
import { CATEGORY_LABEL, ago } from "../_lib/format";
import { useVenueSession } from "../_lib/session";
import type { MyVenue, VenueClaim } from "../_lib/types";
import { RemovalContact } from "./RemovalContact";
import { TopBar } from "./Shell";
import { SignIn } from "./SignIn";
import { Loading } from "./ui";

const NAIROBI = "-1.2864,36.8172";

export function VenueHome() {
  const { state, claimsOpen } = useVenueSession();
  return (
    <div className="v-page">
      <TopBar />
      <main className="v-narrow" id="main">
        <div className="v-hero">
          <Text variant="overline" color="accent" as="p">Plansy for venues</Text>
          <Text variant="display" as="h1">Keep your page right</Text>
          <Text variant="body-lg" color="text-2" as="p">
            {claimsOpen && VENUE_TERMS.final ? "Claim your listing free. Fix your hours and details, and reply to Takes." : `${claimsOpen ? `${CLAIMS_WAIT} ` : ""}If you are already on a venue's team, you can fix your hours and details, and reply to Takes.`} Menu, photos and the bookings list come later.{claimsOpen ? " So do booking requests on WhatsApp." : ""}
          </Text>
          <Text variant="body" color="text-2" as="p">Is your venue&apos;s entry wrong, or should it come down? <RemovalContact />.</Text>
        </div>
        {state.status === "loading" ? <Loading /> : state.status === "signed-out" ? (
          <SignIn title="Sign in to start" intro={claimsOpen && VENUE_TERMS.final ? "Use your own phone. You'll prove the venue is yours in the next step." : "Use your own phone."} />
        ) : (
          <SignedInHome key={state.me.id} />
        )}
      </main>
    </div>
  );
}

function SignedInHome() {
  const { venue, state, claimsOpen } = useVenueSession();
  const [claims, setClaims] = useState<VenueClaim[] | null>(null);
  const [venues, setVenues] = useState<MyVenue[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const c = await venue("listMyVenueClaims");
      setClaims(c.claims);
      try {
        setVenues((await venue("listMyVenues")).venues);
      } catch (e) {
        if (!isNotOpen(e)) throw e;
        // Until B09's /me/venues exists, your venues are your verified claims.
        setVenues(c.claims.filter((x) => x.status === "verified").map((x) => ({ placeId: x.placeId, name: x.placeName, areaName: null, category: "", role: x.role === "owner" ? "owner" : "manager" })));
      }
    } catch (e) {
      setError(errorText(e));
    }
  }, [venue]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const waiting = (claimsOpen ? claims ?? [] : []).filter((c) => c.status === "pending");
  const ended = (claimsOpen ? claims ?? [] : []).filter((c) => c.status === "rejected" && !(claims ?? []).some((x) => x.placeId === c.placeId && x.status !== "rejected" && x.createdAt > c.createdAt));
  return (
    <div className="v-stack">
      {state.status === "signed-in" ? <Text variant="caption" color="muted" as="p">Signed in{state.me.firstName ? ` as ${state.me.firstName}` : ""}.</Text> : null}
      {error ? <Notice tone="error">{error} <Button variant="ghost" size="xs" onClick={() => void load()}>Try again</Button></Notice> : null}
      {venues === null && !error ? <Loading shape="rows" label="Loading your venues" /> : null}
      {venues && venues.length > 0 ? (
        <section className="v-card" aria-labelledby="v-yours">
          <Text variant="title-3" as="h2" id="v-yours">Your venues</Text>
          <ul className="v-list">
            {venues.map((v) => (
              <li key={v.placeId}>
                <Link className="v-list-row v-link-row" href={`/venues/${v.placeId}`}>
                  <span className="v-list-icon" aria-hidden><Icon name="storefront" weight="fill" /></span>
                  <span className="tn-grow">
                    <Text variant="label" as="span" className="v-block">{v.name}</Text>
                    <Text variant="caption" color="muted" as="span">{[CATEGORY_LABEL[v.category], v.areaName, v.role === "owner" ? "Owner" : v.role === "manager" ? "Manager" : "Host"].filter(Boolean).join(" · ")}</Text>
                  </span>
                  <Icon name="caret-right" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {waiting.length > 0 ? (
        <section className="v-card" aria-labelledby="v-waiting">
          <Text variant="title-3" as="h2" id="v-waiting">Claims waiting</Text>
          <ul className="v-list">
            {waiting.map((c) => (
              <li key={c.id}>
                <Link className="v-list-row v-link-row" href={`/venues/claim/${c.placeId}`}>
                  <span className="tn-grow">
                    <Text variant="label" as="span" className="v-block">{c.placeName}</Text>
                    <Text variant="caption" color="muted" as="span">
                      {c.method === "code" ? "Waiting for your WhatsApp message" : "With our team, usually within 1 working day"} · started {ago(c.createdAt)}
                    </Text>
                  </span>
                  <Badge tone="warning" icon="clock">Pending</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {ended.length > 0 ? (
        <Notice tone="plain">
          {ended.length === 1 ? `Your claim for ${ended[0]!.placeName} was not approved.` : `${ended.length} claims were not approved.`} If that's a mistake, claim again with a link from your website or Instagram.
        </Notice>
      ) : null}
      {claimsOpen ? <FindVenue /> : venues?.length === 0 ? <Text variant="body" color="text-2" as="p">There is no venue on this account yet.</Text> : null}
    </div>
  );
}

function FindVenue() {
  const { api } = useVenueSession();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Array<{ id: string; name: string; category: string; isClaimed: boolean }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) {
      setResults(null);
      return setError("Type at least 2 letters of the venue's name.");
    }
    setBusy(true);
    setError(null);
    try {
      // Every place, not only going-out ones: an owner must find their own to claim it.
      const r = await api.call("searchPlaces", { query: { q: q.trim(), scope: "all", near: NAIROBI, radiusM: 50_000, limit: 10 } as never });
      setResults(r.places);
    } catch (err) {
      setResults(null);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="v-card" aria-labelledby="v-find">
      <Text variant="title-3" as="h2" id="v-find">Find your venue</Text>
      <form className="v-form v-find" onSubmit={search} role="search">
        <TextField label="Venue name" icon="magnifying-glass" placeholder="Saffron Yard" value={q} onChange={(e) => setQ(e.target.value)} outline error={error ?? undefined} />
        <Button type="submit" loading={busy}>Search</Button>
      </form>
      {results ? (
        results.length ? (
          <ul className="v-list" aria-label="Places found">
            {results.map((p) => (
              <li key={p.id}>
                <Link className="v-list-row v-link-row" href={`/venues/claim/${p.id}`}>
                  <span className="tn-grow">
                    <Text variant="label" as="span" className="v-block">{p.name}</Text>
                    <Text variant="caption" color="muted" as="span">{CATEGORY_LABEL[p.category] ?? p.category}</Text>
                  </span>
                  {p.isClaimed ? <TrustLabel kind="claimed" /> : <TrustLabel kind="not-claimed" />}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Text variant="body" color="text-2" as="p">Nothing by that name yet. Check the spelling, or add your venue from the Plansy app (Send us a place).</Text>
        )
      ) : null}
    </section>
  );
}
