"use client";
// The staging "View as" page body: switch between the demo organiser, a demo friend and a guest, and
// open each demo plan as any of them. Only rendered by the gated /view-as page (staging only).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, Text } from "@tonightly/ui-web";
import { errorText, useSession } from "../session/SessionProvider";
import { openAsGuest, readViewAs, ROLE_WORDS, signInAs, VIEW_AS_CLOSED, type DemoPlan, type ViewRole } from "./viewas";

export function ViewAsPanel({ plans, loadError }: { plans: DemoPlan[]; loadError: string | null }) {
  const { api, signOut, signedIn, state } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error && e.message === VIEW_AS_CLOSED ? VIEW_AS_CLOSED : errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const asPerson = (role: "organiser" | "friend", then?: string) =>
    run(`${role}:${then ?? ""}`, async () => {
      await signInAs(role, { api, signOut, signedIn });
      if (then) router.push(then);
      else router.refresh();
    });

  const asGuest = (plan: DemoPlan) =>
    run(`guest:${plan.id}`, async () => {
      // A full page load, so the server drops the guest cookie before the guest page reads it.
      const ok = await openAsGuest(plan.linkCode ?? "", { signOut, go: (path) => window.location.assign(path) });
      if (!ok) setError("This plan has no guest link, so a guest cannot open it.");
    });

  const now: ViewRole | null = state.status === "loading" ? null : (readViewAs()?.role ?? null);

  return (
    <div className="c-stack-lg">
      <Notice tone="dusk">
        Staging only. Made-up demo people and plans. Switching signs this browser out of whoever was signed in.
      </Notice>
      {now && <Text variant="body">You are viewing as: {ROLE_WORDS[now]}.</Text>}
      <div className="c-toolbar">
        <Button variant="secondary" size="sm" loading={busy === "organiser:"} onClick={() => asPerson("organiser")}>Organiser</Button>
        <Button variant="secondary" size="sm" loading={busy === "friend:"} onClick={() => asPerson("friend")}>Friend</Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {loadError && <Notice tone="warning">{loadError}</Notice>}
      {!loadError && plans.length === 0 && (
        <Notice tone="warning">No demo plans yet. Someone runs the demo plans script on the server first (docs/ops/DEMO-PLANS.md).</Notice>
      )}
      <ul className="c-planlist">
        {plans.map((p) => (
          <li key={p.id} className="c-planrow c-stack">
            <Text variant="title-3">{p.title}</Text>
            <Text variant="caption">Stage: {p.stage}{p.linkCode ? "" : " · no guest link"}</Text>
            <div className="c-toolbar">
              <Button variant="ghost" size="sm" loading={busy === `organiser:/plans/${p.id}`} onClick={() => asPerson("organiser", `/plans/${p.id}`)}>
                Open as organiser
              </Button>
              <Button variant="ghost" size="sm" loading={busy === `friend:/plans/${p.id}`} onClick={() => asPerson("friend", `/plans/${p.id}`)}>
                Open as friend
              </Button>
              <Button variant="ghost" size="sm" loading={busy === `guest:${p.id}`} onClick={() => asGuest(p)}>
                Open as guest
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
