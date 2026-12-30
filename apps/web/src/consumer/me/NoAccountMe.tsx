"use client";
// Me without an account (prototype v3 "no-account-me"): what is kept in this browser only, and the
// way to keep it everywhere. Saves and plans made here move to the account at sign-in.
import { useEffect } from "react";
import type { KeptPlan } from "@tonightly/contracts";
import { Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { keptPlanTitle } from "../kept/lightKept";
import { PruneKeptPlans } from "../kept/pruneKept";
import { useKeptPlans } from "../kept/useKept";
import { occasionLabel, windowText } from "../plan/words";
import { accountLinks } from "../session/RequireSignIn";
import { browserStore, keptId, pruneBrowserSaves, useBrowserSaves, type BrowserSave, type KeptTarget } from "../session/browserKept";
import { useSession } from "../session/SessionProvider";

const pageOf = (t: KeptTarget) => `/${t.kind === "place" ? "places" : t.kind === "event" ? "events" : "activities"}/${keptId(t)}`;

export function NoAccountMe({ initial, initialPlans }: { initial?: BrowserSave[]; initialPlans?: KeptPlan[] }) {
  const here = useBrowserSaves();
  const { api } = useSession();
  useEffect(() => {
    void pruneBrowserSaves(api, browserStore());
  }, [api]);
  const saves = initial ?? here;
  const keptHere = useKeptPlans();
  const plans = initialPlans ?? keptHere;
  const l = accountLinks("/me");
  return (
    <div className="c-wrap c-narrow c-stack" data-testid="no-account-me" style={{ paddingTop: "2rem", maxWidth: 480 }}>
      <PruneKeptPlans />
      <Text variant="title-1" as="h1">Me</Text>
      <Notice tone="plain">
        <strong>In this browser only.</strong> You&apos;re looking around without an account. Saves and plans stay in this browser; create an account to keep them on every device and plan with friends.
      </Notice>
      <ButtonLink href={l.create} full>Create account</ButtonLink>
      <ButtonLink href={l.signIn} variant="secondary" full>Sign in</ButtonLink>
      {plans.length > 0 ? (
        <section aria-label="Plans kept here">
          <Text variant="title-3" as="h2">{`Plans · ${plans.length}`}</Text>
          <ul className="c-list">
            {plans.map((p) => (
              <li key={p.id}>
                <a href="/plans">{keptPlanTitle(p, occasionLabel(p.occasion))}</a>
                <Text variant="caption" color="muted" as="p">{windowText({ planDate: p.planDate, proposedWindow: p.window })}</Text>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-label="Want to go">
        <Text variant="title-3" as="h2">{`Want to go · ${saves.length}`}</Text>
        {saves.length === 0 ? (
          <Text variant="body" color="text-2" as="p">Tap Save on a place or event and it shows here.</Text>
        ) : (
          <ul className="c-list">
            {saves.slice(0, 5).map((s) => (
              <li key={keptId(s.target)}>
                <a href={pageOf(s.target)}>{s.name}</a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Text variant="caption" color="muted" as="p">How we use data and your rights: <a href="/privacy">privacy at a glance</a>.</Text>
    </div>
  );
}
