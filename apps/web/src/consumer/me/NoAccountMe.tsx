"use client";
// Me without an account (prototype v3 "no-account-me"): what is kept in this browser only, and the
// way to keep it everywhere. Saves made here move to the account at sign-in.
import { useEffect } from "react";
import { Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "../components/links";
import { accountLinks } from "../session/RequireSignIn";
import { browserStore, keptId, pruneBrowserSaves, useBrowserSaves, type BrowserSave, type KeptTarget } from "../session/browserKept";
import { useSession } from "../session/SessionProvider";

const pageOf = (t: KeptTarget) => `/${t.kind === "place" ? "places" : t.kind === "event" ? "events" : "activities"}/${keptId(t)}`;

export function NoAccountMe({ initial }: { initial?: BrowserSave[] }) {
  const here = useBrowserSaves();
  const { api } = useSession();
  useEffect(() => {
    void pruneBrowserSaves(api, browserStore());
  }, [api]);
  const saves = initial ?? here;
  const l = accountLinks("/me");
  return (
    <div className="c-wrap c-narrow c-stack" data-testid="no-account-me" style={{ paddingTop: "2rem", maxWidth: 480 }}>
      <Text variant="title-1" as="h1">Me</Text>
      <Notice tone="plain">
        <strong>In this browser only.</strong> You&apos;re looking around without an account. Saves stay in this browser; create an account to keep them on every device and plan with friends.
      </Notice>
      <ButtonLink href={l.create} full>Create account</ButtonLink>
      <ButtonLink href={l.signIn} variant="secondary" full>Sign in</ButtonLink>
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
