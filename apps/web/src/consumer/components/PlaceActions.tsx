"use client";
// The place page's action row: Save, Suggest to a plan (only with an open plan), Share, Directions.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice, Sheet, Text } from "@tonightly/ui-web";
import { errorText, useSession } from "../session/SessionProvider";
import { browserStore, toggleBrowserSave, useBrowserSaves } from "../session/browserKept";
import { isOpen, planTitle, windowText, type PlanSummary } from "../plan/words";
import { ButtonLink } from "./links";

type Target = { kind: "place"; placeId: string } | { kind: "event"; eventId: string };
/** A thing to do can be pitched but not saved. */
type PitchTarget = Target | { kind: "activity"; activityId: string };

export function SaveButton({ target, name, size = "sm" }: { target: Target; name: string; size?: "sm" | "xs" }) {
  const { state, api } = useSession();
  const router = useRouter();
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const member = state.status === "signed-in" && state.me.kind === "member";
  const targetId = target.kind === "place" ? target.placeId : target.eventId;
  const signedOut = state.status === "signed-out";
  // No account: the save is kept in this browser and moves to the account at sign-in.
  const kept = useBrowserSaves().some((x) => (x.target.kind === "place" ? x.target.placeId : x.target.eventId) === targetId);

  useEffect(() => {
    if (!member) return;
    let gone = false;
    api.call("listSaves").then((r) => {
      if (gone) return;
      const hit = r.saves.find((s) => s.placeId === targetId || s.eventId === targetId);
      setSaved(hit?.id ?? null);
    }, () => undefined);
    return () => { gone = true; };
  }, [api, member, targetId]);

  const toggle = async () => {
    if (signedOut) return void toggleBrowserSave(browserStore(), target, name);
    if (state.status !== "signed-in") return router.push(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
    setBusy(true);
    setError(null);
    try {
      if (saved) {
        await api.call("deleteSave", { params: { saveId: saved } });
        setSaved(null);
      } else {
        const r = await api.call("createSave", { body: target.kind === "place" ? { placeId: target.placeId } : { eventId: target.eventId } });
        setSaved(r.save.id);
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  if (state.status === "signed-in" && !member) return null;
  const on = signedOut ? kept : !!saved;
  return (
    <>
      <Button size={size} variant="ghost" icon="heart" iconWeight={on ? "fill" : "regular"} onClick={toggle} loading={busy} aria-pressed={on} aria-label={on ? `Saved ${name}. Unsave` : `Save ${name}`}>
        {on ? "Saved" : "Save"}
      </Button>
      {signedOut && kept ? (
        <span className="c-muted" role="status">
          Saved in this browser. <a href={`/sign-in?mode=create&next=${encodeURIComponent(typeof location === "undefined" ? "/" : location.pathname + location.search)}`}>Create an account</a> to keep it everywhere.
        </span>
      ) : null}
      {error ? <span className="c-error" role="alert">{error}</span> : null}
    </>
  );
}

export function ShareButton({ title, text }: { title: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch {
        // Closed the share sheet: nothing to do.
        return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button size="sm" variant="ghost" icon="share-fat" iconWeight="regular" onClick={share}>
      {copied ? "Link copied" : "Share"}
    </Button>
  );
}

/** Suggest to plan: shown only when you are in an open plan (docs/product/11 F-3 step 4). */
export function SuggestToPlan({ target, name }: { target: PitchTarget; name: string }) {
  const { state, api } = useSession();
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "warning" | "error"; text: string; planId?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (state.status !== "signed-in") return;
    let gone = false;
    api.call("listPlans").then((r) => !gone && setPlans(r.plans.filter((p) => isOpen(p.status) && p.myState !== "out")), () => undefined);
    return () => { gone = true; };
  }, [api, state.status]);

  if (!plans.length) return null;
  const pitch = async (planId: string) => {
    setBusy(planId);
    setMsg(null);
    try {
      const r = await api.call("createPitch", { params: { planId }, body: { ...(target.kind === "place" ? { placeId: target.placeId } : target.kind === "event" ? { eventId: target.eventId } : { activityId: target.activityId }), source: "search" } });
      setMsg(r.warning ? { tone: "warning", text: r.warning, planId } : { tone: "success", text: `Pitched ${name}. ${r.allowance.left} pitch${r.allowance.left === 1 ? "" : "es"} left.`, planId });
    } catch (e) {
      setMsg({ tone: "error", text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Button size="sm" variant="secondary" icon="users-three" onClick={() => setOpen(true)}>Suggest to plan</Button>
      <Sheet open={open} title="Pitch it to a plan" onClose={() => setOpen(false)}>
        <div className="c-stack">
          {plans.map((p) => (
            <div key={p.id} className="c-row-between c-soft">
              <div>
                <Text variant="label" as="p">{planTitle(p)}</Text>
                <Text variant="caption" color="muted" as="p">{windowText({ planDate: p.planDate, proposedWindow: null })} · {p.memberCount} {p.memberCount === 1 ? "person" : "people"}</Text>
              </div>
              <Button size="sm" onClick={() => pitch(p.id)} loading={busy === p.id}>Pitch it</Button>
            </div>
          ))}
          {msg ? (
            <Notice tone={msg.tone === "error" ? "error" : msg.tone}>
              {msg.text} {msg.planId ? <a href={`/plans/${msg.planId}`}>Open the plan</a> : null}
            </Notice>
          ) : null}
        </div>
      </Sheet>
    </>
  );
}

export function DirectionsLink({ lat, lng, name, size = "sm" }: { lat: number; lng: number; name: string; size?: "sm" | "xs" }) {
  return (
    <ButtonLink href={`https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`} variant="ghost" size={size} icon="navigation-arrow" external aria-label={`Directions to ${name} (opens a map in a new tab)`}>
      Directions
    </ButtonLink>
  );
}

/** "Report a problem" (C11). Reports need an API route that does not exist yet (STATUS.md). */
export function ReportProblem({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="c-link-btn" onClick={() => setOpen(true)}>Report a problem</button>
      <Sheet open={open} title={`Something wrong with ${name}?`} onClose={() => setOpen(false)}>
        <div className="c-stack">
          <Text variant="body" color="text-2">Wrong hours, closed for good, a bad address, or something that should not be here: our team checks every report.</Text>
          <Notice tone="dusk">Reports from the web open soon. Until then, if this is your venue, claim the page to fix it yourself.</Notice>
          <Button variant="secondary" onClick={() => setOpen(false)}>Close</Button>
        </div>
      </Sheet>
    </>
  );
}
