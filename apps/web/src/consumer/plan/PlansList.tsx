"use client";
// Plans (the Plans tab): your live and past plans, start one, or join with a 6-letter code.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, EmptyState, ErrorState, Text, TextField } from "@tonightly/ui-web";
import Link from "next/link";
import { ButtonLink } from "../components/links";
import { errorText, useSession } from "../session/SessionProvider";
import { formatDeadline } from "./deadline";
import { isActive, planTitle, STATUS_TEXT, windowText, type PlanSummary } from "./words";

export function PlansList() {
  const { api } = useSession();
  const router = useRouter();
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [keycode, setKeycode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [asked, setAsked] = useState(false);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let gone = false;
    api.call("listPlans").then((r) => { if (!gone) { setPlans(r.plans); setFailed(false); } }, () => !gone && setFailed(true));
    return () => { gone = true; };
  }, [api, attempt]);
  const load = () => setAttempt((n) => n + 1);

  const join = async () => {
    setJoining(true);
    setJoinError(null);
    try {
      const r = await api.call("joinPlan", { body: { keycode: keycode.trim().toUpperCase() } });
      if (r.joinApproved) router.push(`/plans/${r.planId}`);
      else setAsked(true);
    } catch (e) {
      setJoinError(errorText(e));
    } finally {
      setJoining(false);
    }
  };

  const live = plans?.filter((p) => isActive(p.status)) ?? [];
  const past = plans?.filter((p) => !isActive(p.status)) ?? [];
  const row = (p: PlanSummary) => (
    <li key={p.id}>
      <Link href={`/plans/${p.id}`} className="c-planrow">
        <span className="tn-grow">
          <Text variant="label" as="span" style={{ display: "block", fontSize: "1rem" }}>{planTitle(p)}</Text>
          <Text variant="caption" color="muted" as="span">{windowText({ planDate: p.planDate, proposedWindow: null })} · {p.memberCount} {p.memberCount === 1 ? "person" : "people"}{p.myRole === "organiser" ? " · You're organising" : ""}</Text>
        </span>
        <span className="c-wrap-row" style={{ justifyContent: "flex-end" }}>
          {p.deadline && (p.status === "voting" || p.status === "gathering") && formatDeadline(p.deadline) ? <Badge tone="glow" icon="timer">{formatDeadline(p.deadline)}</Badge> : null}
          <Badge tone={p.status === "cancelled" || p.status === "expired" ? "promo" : p.status === "locked" || p.status === "booked" ? "success" : "dusk"}>{STATUS_TEXT[p.status]}</Badge>
        </span>
      </Link>
    </li>
  );

  return (
    <div className="c-wrap c-narrow c-stack-lg" style={{ paddingTop: "1.5rem" }}>
      <div className="c-row-between">
        <Text variant="title-1" as="h1">Plans</Text>
        <ButtonLink href="/plans/new" icon="plus" size="sm">Start a plan</ButtonLink>
      </div>
      {failed ? (
        <ErrorState kind="broke" onAction={load} />
      ) : !plans ? (
        <span className="tn-spinner tn-spinner-primary" aria-label="Loading your plans" />
      ) : (
        <>
          <section aria-labelledby="live-h">
            <Text variant="title-3" as="h2" id="live-h">On now</Text>
            {live.length ? <ul className="c-planlist">{live.map(row)}</ul> : <div className="c-panel-flat" style={{ marginTop: "0.75rem" }}><EmptyState kind="no-plans" onAction={() => router.push("/plans/new")} /></div>}
          </section>
          {past.length ? (
            <section aria-labelledby="past-h">
              <Text variant="title-3" as="h2" id="past-h">Past plans</Text>
              <ul className="c-planlist">{past.slice(0, 20).map(row)}</ul>
            </section>
          ) : null}
        </>
      )}
      <section aria-labelledby="join-h" className="c-panel-flat">
        <Text variant="title-3" as="h2" id="join-h">Got a code?</Text>
        <Text variant="body" color="text-2" as="p" style={{ marginTop: 2 }}>Friends can read out their plan&apos;s 6-letter code. Enter it to join.</Text>
        <form className="c-searchrow" style={{ marginTop: "0.75rem" }} onSubmit={(e) => { e.preventDefault(); void join(); }}>
          <TextField label="Plan code" hideLabel placeholder="ABCDEF" value={keycode} onChange={(e) => setKeycode(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase())} maxLength={6} autoCapitalize="characters" error={joinError ?? undefined} />
          <Button type="submit" size="sm" style={{ minHeight: 52 }} loading={joining} disabled={keycode.length !== 6}>Join</Button>
        </form>
        <div role="status">{asked ? <Text variant="body" color="success" as="p" style={{ marginTop: "0.5rem" }}>Asked to join. The organiser lets people in one by one; the plan shows up here once they do.</Text> : null}</div>
      </section>
    </div>
  );
}
