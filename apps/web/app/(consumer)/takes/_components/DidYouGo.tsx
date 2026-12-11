"use client";
// "Did you go?" on the web (plan/13 V12): asked once after a Plan. "Yes" is kept and points to the app,
// where Takes are written; "No" is kept and nothing is posted. Once shown, the API never asks again.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, EmptyState, ErrorState, Notice, Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
import { composeHref } from "../_lib/compose";
import { askLine, didYouGoCalls, type DidYouGoAsk } from "../_lib/takes";

/** The session provider's stored session (SessionProvider.tsx `KEY`). It keeps the token fresh. */
const SESSION_KEY = "tn.session.v1";

function storedToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? ((JSON.parse(raw) as { accessToken?: string }).accessToken ?? null) : null;
  } catch {
    return null;
  }
}

export type View = { kind: "loading" } | { kind: "error" } | { kind: "none" } | { kind: "ask"; ask: DidYouGoAsk } | { kind: "yes"; ask: DidYouGoAsk } | { kind: "no" };

export function DidYouGo() {
  const { api } = useSession();
  // Any call through the session client refreshes a token that is about to expire; then read it.
  const getToken = useCallback(async () => {
    await api.call("getMe").catch(() => undefined);
    return storedToken();
  }, [api]);
  const calls = useMemo(() => didYouGoCalls(API_URL, getToken, deviceId()), [getToken]);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [busy, setBusy] = useState<"yes" | "no" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const told = useRef<string | null>(null);

  const fetchAsk = useCallback(
    () => calls.get().then((r) => setView(r.ask ? { kind: "ask", ask: r.ask } : { kind: "none" }), () => setView({ kind: "error" })),
    [calls],
  );
  // The first load starts in "loading"; a retry sets it from the button.
  useEffect(() => {
    void fetchAsk();
  }, [fetchAsk]);
  const load = () => {
    setView({ kind: "loading" });
    void fetchAsk();
  };

  const asked = view.kind === "ask" ? view.ask.planId : null;
  useEffect(() => {
    if (!asked || told.current === asked) return;
    told.current = asked;
    calls.seen(asked).catch(() => undefined);
  }, [asked, calls]);

  const answer = async (went: boolean) => {
    if (view.kind !== "ask") return;
    const ask = view.ask;
    setBusy(went ? "yes" : "no");
    setError(null);
    try {
      await api.call("nightWent", { params: { planId: ask.planId }, body: { went } });
    } catch {
      if (!went) {
        setBusy(null);
        setError("We couldn't save that. Check your connection and try again.");
        return;
      }
    }
    setBusy(null);
    setView(went ? { kind: "yes", ask } : { kind: "no" });
  };
  return <DidYouGoView view={view} busy={busy} error={error} onRetry={load} onAnswer={(went) => void answer(went)} />;
}

/** Every state of the page, drawn from plain values (tests render each one). */
export function DidYouGoView({ view, busy, error, onRetry, onAnswer }: {
  view: View;
  busy: "yes" | "no" | null;
  error: string | null;
  onRetry: () => void;
  onAnswer: (went: boolean) => void;
}) {
  if (view.kind === "loading") return <div className="c-wrap" style={{ paddingTop: "3rem" }} aria-busy="true"><span className="tn-spinner tn-spinner-primary" aria-label="Loading" /></div>;
  if (view.kind === "error") return <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }} data-testid="dyg-error"><ErrorState kind="broke" onAction={onRetry} /></div>;
  if (view.kind === "none") {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem" }} data-testid="dyg-none">
        <EmptyState kind="quiet-feed" title="Nothing to ask right now." body="After a plan, we'll ask how it went, once." />
        <ButtonLink href="/plans" variant="secondary">Your plans</ButtonLink>
      </div>
    );
  }
  if (view.kind === "no") {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem" }} data-testid="dyg-no">
        <Text variant="title-2" as="h1">Thanks for telling us</Text>
        <Text variant="body" color="text-2" as="p">Nothing is posted, and we won&apos;t ask about this one again.</Text>
        <ButtonLink href="/plans" variant="secondary">Your plans</ButtonLink>
      </div>
    );
  }
  if (view.kind === "yes") {
    const t = view.ask.target;
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem" }} data-testid="dyg-yes">
        <Text variant="title-2" as="h1">Glad you went</Text>
        <Text variant="body" color="text-2" as="p">A Take ststars, a few words and photos, in about 20 seconds.</Text>
        <div className="c-wrap-row">
          <ButtonLink href={t ? composeHref({ kind: t.kind, id: t.id }, view.ask.planId) : "/get-the-app#takes"}>{t ? "Write a Take" : "Write a Take in the app"}</ButtonLink>
          {t?.kind === "place" ? <ButtonLink href={`/places/${t.id}`} variant="secondary">See {t.name}</ButtonLink> : null}
          {t?.kind === "event" ? <ButtonLink href={`/events/${t.id}`} variant="secondary">See {t.name}</ButtonLink> : null}
        </div>
      </div>
    );
  }

  const ask = view.ask;
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", maxWidth: 560 }} data-testid="dyg-ask">
      <Text variant="title-1" as="h1">{askLine(ask)}</Text>
      <Text variant="body" color="text-2" as="p">{ask.target ? "Tell your crew how it was." : "Your plan didn't settle on a place, so there's nothing to review."}</Text>
      {error ? <Notice tone="warning">{error}</Notice> : null}
      <div className="c-wrap-row">
        <Button onClick={() => onAnswer(true)} loading={busy === "yes"} disabled={busy !== null}>Yes, I went</Button>
        <Button variant="secondary" onClick={() => onAnswer(false)} loading={busy === "no"} disabled={busy !== null}>No, I didn&apos;t go</Button>
      </div>
    </div>
  );
}
