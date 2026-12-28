"use client";
/**
 * Everything under /venues/<placeId>: signs the person in, checks they are on the venue's team,
 * and shares the listing with the five tabs. Anyone else sees "this page is for the venue's team"
 * and a way to claim it. The API decides who is on the team; this page only follows its answer.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { VENUE_TERMS } from "@tonightly/contracts";
import { Button, Notice, Text } from "@tonightly/ui-web";
import { CLAIMS_WAIT, errorStatus, errorText, isNotOpen, isNotStaff } from "../_lib/errors";
import { useVenueSession } from "../_lib/session";
import type { Listing, StaffRole, VenueClaim } from "../_lib/types";
import { TopBar, VenueShell } from "./Shell";
import { SignIn } from "./SignIn";
import { ButtonLink, Loading } from "./ui";

type AreaCtx = {
  placeId: string;
  name: string;
  role: StaffRole;
  canEdit: boolean;
  /** Null while the listing route is not open (B09) or still loading. */
  listing: Listing | null;
  listingOpen: boolean;
  /** A new listing, or an update of the latest one (never a copy captured earlier). */
  setListing: (l: Listing | ((latest: Listing) => Listing)) => void;
  reload: () => Promise<void>;
};
const Ctx = createContext<AreaCtx | null>(null);
export function useVenueArea(): AreaCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVenueArea outside VenueArea");
  return c;
}

type Loaded =
  | { kind: "loading" }
  | { kind: "error"; text: string }
  | { kind: "not-staff"; claim: VenueClaim | null }
  | { kind: "missing" }
  | { kind: "ok"; role: StaffRole; name: string; listing: Listing | null; listingOpen: boolean };

export function VenueArea({ placeId, children }: { placeId: string; children: ReactNode }) {
  const { state, claimsOpen } = useVenueSession();
  if (state.status === "loading") return <Frame><Loading /></Frame>;
  if (state.status === "signed-out") {
    return (
      <Frame>
        <SignIn title="Sign in to manage your venue" intro={claimsOpen ? "Use the phone number you claimed the venue with." : "Use the phone number of your Plansy account."} />
      </Frame>
    );
  }
  // One person's unsaved text never stays on screen for the next.
  return <Staff key={state.me.id} placeId={placeId}>{children}</Staff>;
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="v-page">
      <TopBar />
      <main className="v-narrow" id="main">{children}</main>
    </div>
  );
}

function Staff({ placeId, children }: { placeId: string; children: ReactNode }) {
  const { venue, api } = useVenueSession();
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const { claims } = await venue("listMyVenueClaims");
      const mine = claims.filter((c) => c.placeId === placeId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const verified = mine.find((c) => c.status === "verified") ?? null;
      try {
        const { listing } = await venue("getVenueListing", { params: { placeId } });
        setLoaded({ kind: "ok", role: listing.role, name: listing.name, listing, listingOpen: true });
      } catch (e) {
        if (isNotOpen(e) && verified) {
          setLoaded({ kind: "ok", role: verified.role === "owner" ? "owner" : "manager", name: verified.placeName, listing: null, listingOpen: false });
        } else if (isNotOpen(e) || isNotStaff(e) || errorStatus(e) === 400) {
          // Not on the team, or an address with no venue behind it: the public page tells the two apart.
          const claim = mine[0] ?? null;
          const missing = !claim && (await api.call("getPlace", { params: { placeId } }).then(() => false, (x) => errorStatus(x) === 404 || errorStatus(x) === 400));
          if (!missing && errorStatus(e) === 400) throw e;
          setLoaded(missing ? { kind: "missing" } : { kind: "not-staff", claim });
        } else throw e;
      }
    } catch (e) {
      // A reload in the background (after a save) keeps what is on screen if it fails.
      setLoaded((s) => (s.kind === "ok" ? s : { kind: "error", text: errorText(e) }));
    }
  }, [venue, api, placeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const setListing = useCallback((l: Listing | ((latest: Listing) => Listing)) => setLoaded((s) => {
    if (s.kind !== "ok") return s;
    const next = typeof l === "function" ? (s.listing ? l(s.listing) : null) : l;
    return next ? { ...s, listing: next, name: next.name } : s;
  }), []);

  if (loaded.kind === "loading") return <Frame><Loading label="Opening your venue" /></Frame>;
  if (loaded.kind === "error") {
    return (
      <Frame>
        <Notice tone="error">{loaded.text}</Notice>
        <Button onClick={() => { setLoaded({ kind: "loading" }); void load(); }}>Try again</Button>
      </Frame>
    );
  }
  if (loaded.kind === "missing") return <Frame><Missing /></Frame>;
  if (loaded.kind === "not-staff") return <Frame><NotStaff placeId={placeId} claim={loaded.claim} /></Frame>;
  const value: AreaCtx = {
    placeId,
    name: loaded.name,
    role: loaded.role,
    canEdit: loaded.role !== "host",
    listing: loaded.listing,
    listingOpen: loaded.listingOpen,
    setListing,
    reload: load,
  };
  return (
    <Ctx.Provider value={value}>
      <VenueShell placeId={placeId} name={loaded.name} role={loaded.role}>{children}</VenueShell>
    </Ctx.Provider>
  );
}

function Missing() {
  return (
    <section className="v-card" aria-labelledby="v-missing">
      <Text variant="title-2" as="h1" id="v-missing">We can&apos;t find that venue</Text>
      <div className="v-actions">
        <ButtonLink href="/venues">Your venues</ButtonLink>
      </div>
    </section>
  );
}

function NotStaff({ placeId, claim }: { placeId: string; claim: VenueClaim | null }) {
  const { claimsOpen } = useVenueSession();
  if (!claimsOpen) {
    return (
      <section className="v-card" aria-labelledby="v-ns">
        <Text variant="title-2" as="h1" id="v-ns">This page is for the venue&apos;s team</Text>
        <Text variant="body" color="text-2" as="p">You&apos;re signed in, but not as part of this venue&apos;s team.</Text>
        <div className="v-actions"><ButtonLink href="/venues">Your venues</ButtonLink></div>
      </section>
    );
  }
  return (
    <section className="v-card" aria-labelledby="v-ns">
      <Text variant="title-2" as="h1" id="v-ns">This page is for the venue&apos;s team</Text>
      {claim?.status === "pending" ? (
        <Text variant="body" color="text-2" as="p">Your claim for {claim.placeName} is still waiting. Finish it, and this page opens.</Text>
      ) : claim?.status === "rejected" ? (
        <Text variant="body" color="text-2" as="p">Your claim for {claim.placeName} was not approved. If you run it, claim it again with a link from your website or Instagram.</Text>
      ) : (
        <Text variant="body" color="text-2" as="p">You&apos;re signed in, but not as part of this venue&apos;s team. If you run it, claim it first. It&apos;s free.{VENUE_TERMS.final ? "" : ` ${CLAIMS_WAIT}`}</Text>
      )}
      <div className="v-actions">
        <ButtonLink href={`/venues/claim/${placeId}`}>{claim?.status === "pending" ? (claim.method === "code" ? "Finish my claim" : "See my claim") : "Claim this venue"}</ButtonLink>
        <ButtonLink href="/venues" variant="ghost">Your venues</ButtonLink>
      </div>
    </section>
  );
}
