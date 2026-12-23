"use client";
// Plans (the Plans tab): your live and past plans, start one, or join with a 6-letter code.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { GroupedList, LoadingState, Tag, Text } from "@tonightly/ui-web/v2";
import Link from "next/link";
import { errorText, useSession } from "../session/SessionProvider";
import { formatDeadline } from "./deadline";
import { StillInBrowser } from "./KeptPlans";
import { joinPlan } from "./joinPlan";
import { ActionButton, Empty, ErrorState, Heading, Icon, LinkButton, TextField } from "./kit";
import { isActive, planHref, planTitle, statusText, windowText, type PlanSummary } from "./words";

/** `initial` starts the list without the API (tests and the screenshot script); pages never pass it. */
export function PlansList({ initial }: { initial?: { plans?: PlanSummary[]; failed?: boolean; asked?: boolean } }) {
  const { api, getToken } = useSession();
  const router = useRouter();
  const [plans, setPlans] = useState<PlanSummary[] | null>(initial?.plans ?? null);
  const [failed, setFailed] = useState(initial?.failed ?? false);
  const [keycode, setKeycode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  /** Joined, but the food needs they gave as a guest did not come along: said before the plan opens. */
  const [foodNeeds, setFoodNeeds] = useState<string | null>(null);
  const [asked, setAsked] = useState(initial?.asked ?? false);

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
      const r = await joinPlan(getToken, { keycode: keycode.trim().toUpperCase() });
      if (r.joinApproved && r.guestPlace?.foodNeedsMoved === false) setFoodNeeds(r.planId);
      else if (r.joinApproved) router.push(`/plans/${r.planId}`);
      else setAsked(true);
    } catch (e) {
      setJoinError(errorText(e));
    } finally {
      setJoining(false);
    }
  };

  const live = plans?.filter((p) => isActive(p.status)) ?? [];
  const past = plans?.filter((p) => !isActive(p.status)) ?? [];
  // One filled button on the page: "Start a plan" up top, or the empty state's own when there is no live plan.
  const emptyLive = !failed && !!plans && !live.length;
  const row = (p: PlanSummary) => {
    const closes = p.deadline && (p.status === "voting" || p.status === "gathering") ? formatDeadline(p.deadline) : null;
    return (
      <Link key={p.id} href={planHref(p)} className="li plw-rowlink">
        <span className="grow">
          <span className="t-headline plw-block plw-row-title">{planTitle(p)}</span>
          <span className="t-footnote c-muted">{windowText({ planDate: p.planDate, proposedWindow: null })} · {p.memberCount} {p.memberCount === 1 ? "person" : "people"}{p.myRole === "organiser" ? " · You're organising" : ""}</span>
        </span>
        <span className="plw-tags">
          {closes ? <Tag kind="neutral" icon="hourglass-medium">{closes}</Tag> : null}
          <Tag kind={p.status === "cancelled" || p.status === "expired" ? "neutral" : "new"} icon={p.status === "locked" || p.status === "booked" ? "calendar-check" : undefined}>{statusText(p)}</Tag>
        </span>
        <span className="c-muted"><Icon name="caret-right" size={16} /></span>
      </Link>
    );
  };

  return (
    <div className="plw-page">
      <div className="plw-titlebar">
        <Heading level={1} variant="large-title">Plans</Heading>
        <LinkButton href="/plans/new" icon="plus" size="sm" kind={emptyLive ? "tinted" : "filled"}>Start a plan</LinkButton>
      </div>
      {failed ? (
        <ErrorState kind="broke" onAction={load} />
      ) : !plans ? (
        <LoadingState label="Loading your plans" />
      ) : (
        <>
          <section aria-labelledby="live-h">
            <Heading id="live-h" variant="title-2" className="plw-h">On now</Heading>
            {live.length ? <GroupedList inset={16}>{live.map(row)}</GroupedList> : <div className="plw-card"><Empty kind="no-plans" onAction={() => router.push("/plans/new")} /></div>}
          </section>
          {past.length ? (
            <section aria-labelledby="past-h">
              <Heading id="past-h" variant="title-2" className="plw-h">Past plans</Heading>
              <GroupedList inset={16}>{past.slice(0, 20).map(row)}</GroupedList>
            </section>
          ) : null}
        </>
      )}
      <StillInBrowser onUnsure={load} />
      <section aria-labelledby="join-h" className="plw-card">
        <Heading id="join-h">Got a code?</Heading>
        <Text variant="body" color="2" as="p" className="plw-card-note">Friends can read out their plan&apos;s 6-letter code. Enter it to join.</Text>
        <form className="plw-formrow plw-card-body" onSubmit={(e) => { e.preventDefault(); void join(); }}>
          <TextField label="Plan code" hideLabel placeholder="ABCDEF" value={keycode} onChange={(e) => setKeycode(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase())} maxLength={6} autoCapitalize="characters" error={joinError ?? undefined} />
          <ActionButton type="submit" kind="tinted" loading={joining} disabled={keycode.length !== 6}>Join</ActionButton>
        </form>
        <div role="status">{asked ? <Text variant="body" as="p" className="plw-ok plw-gap-top">Asked to join. The organiser lets people in one by one; the plan shows up here once they do.</Text> : null}
          {foodNeeds ? <Text variant="body" as="p" className="plw-gap-top">You&apos;re in. The food needs you gave from the link didn&apos;t move to your account, so add them again. <Link href={`/plans/${foodNeeds}`}>Open the plan</Link></Text> : null}</div>
      </section>
    </div>
  );
}
