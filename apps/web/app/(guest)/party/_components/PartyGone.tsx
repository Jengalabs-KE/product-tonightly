"use client";

import { useEffect, useState } from "react";
import { Button, Text } from "@tonightly/ui-web";
import { readSession } from "../../_lib/store";
import { errorText } from "../../_lib/errors";
import { formatWhen } from "../../_lib/format";
import { LinkGone } from "../../_components/LinkGone";
import { Shell } from "../../_components/Shell";
import { PlanCardSkeleton } from "../../_components/Skeleton";
import { SignIn } from "../../_components/SignIn";
import { useLinkTerms } from "../../_components/useLinkTerms";
import { GuestParty } from "./GuestParty";
import type { PartyView } from "../_lib/guest";

type Item = { planId: string; title: string; planDate: string; window: { start: string; end: string }; status: string; role: string };
type Phase = { kind: "gone" } | { kind: "signin" } | { kind: "loading" } | { kind: "list"; items: Item[] } | { kind: "open"; view: PartyView } | { kind: "error"; text: string };

/**
 * A link the API no longer answers (switched off, or the party was called off). A guest who already
 * answered keeps their place, so they can sign in and open the party from their own list. The list is
 * only the parties this account hosts or answered; the address still comes only from `getMyParty`.
 */
export function PartyGone() {
  const [phase, setPhase] = useState<Phase>({ kind: "gone" });
  const terms = useLinkTerms(<PlanCardSkeleton label="Opening your parties…" art={false} />);

  async function loadList() {
    setPhase({ kind: "loading" });
    try {
      const { call } = await import("../../_lib/api");
      const r = await call("listMyParties");
      setPhase({ kind: "list", items: r.parties });
    } catch (e) {
      setPhase({ kind: "error", text: errorText(e) });
    }
  }

  async function openParty(planId: string) {
    setPhase({ kind: "loading" });
    try {
      const { call } = await import("../../_lib/api");
      setPhase({ kind: "open", view: await call("getMyParty", { params: { planId }, query: {} }) });
    } catch (e) {
      setPhase({ kind: "error", text: errorText(e) });
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the session lives in browser storage, outside React
    if (terms.ready && readSession() && phase.kind === "gone") setPhase({ kind: "signin" });
  }, [terms.ready, phase.kind]);

  if (terms.card) return <Shell>{terms.card}</Shell>;

  if (phase.kind === "gone") return <LinkGone reason="expired" what="party" onMember={() => setPhase({ kind: "signin" })} />;
  if (phase.kind === "open") return <GuestParty code="" preview={phase.view.party} />;
  if (phase.kind === "signin") {
    return readSession() ? <Loader onReady={() => void loadList()} /> : (
      <Shell>
        <SignIn title="Already answered?" intro="Sign in with the number you RSVP'd with to open your party." submitLabel="Send code" onSignedIn={() => loadList()} />
      </Shell>
    );
  }
  if (phase.kind === "loading") return <Shell><PlanCardSkeleton label="Opening your parties…" art={false} /></Shell>;
  if (phase.kind === "error") {
    return <Shell><section className="g-card" role="alert"><Text variant="title-3" as="h2">We couldn&apos;t open your parties</Text><Text as="p" color="text-2" className="g-gap-xs">{phase.text}</Text></section></Shell>;
  }
  return (
    <Shell>
      <section className="g-card" aria-label="Your parties">
        <Text variant="title-3" as="h2">Your parties</Text>
        {phase.items.length === 0 ? <Text as="p" color="text-2" className="g-gap-xs">You haven&apos;t answered any party with this number. Ask the host for a new link.</Text> : null}
        {phase.items.map((i) => (
          <div key={i.planId} className="g-gap-md">
            <Text variant="label" as="p">{i.title}{i.status === "cancelled" ? " (called off)" : ""}</Text>
            <Text variant="caption" color="muted" as="p">{formatWhen(i.planDate, i.window)}</Text>
            <Button size="sm" variant="secondary" onClick={() => void openParty(i.planId)}>Open</Button>
          </div>
        ))}
      </section>
    </Shell>
  );
}

function Loader({ onReady }: { onReady: () => void }) {
  useEffect(onReady, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
