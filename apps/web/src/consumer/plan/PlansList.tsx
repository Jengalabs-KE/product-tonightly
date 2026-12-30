"use client";
// Plans (the Plans tab): your live and past plans, start one, or join with a 6-letter code.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiCallError } from "@tonightly/contracts";
import { GroupedList, Tag, Text } from "@tonightly/ui-web/v2";
import Link from "next/link";
import { errorText, useSession } from "../session/SessionProvider";
import { shortDeadline } from "./deadline";
import { alreadyHere, IF_ADDED_NAME, IF_THATS_YOU } from "../../../app/(guest)/_lib/guest/signedIn";
import { StillInBrowser } from "./KeptPlans";
import { joinPlan, type Joined } from "./joinPlan";
import { forgetPlans, recall, remember } from "./lastAnswer";
import { ActionButton, Empty, ErrorState, Heading, Icon, LinkButton, Notice, TextField } from "./kit";
import { PageShape } from "./PageShape";
import { isActive, planHref, planTitle, statusText, windowText, type PlanSummary } from "./words";

/** `initial` starts the list without the API (tests and the screenshot script); pages never pass it. */
export function PlansList({ initial }: { initial?: { plans?: PlanSummary[]; failed?: boolean; asked?: boolean } }) {
  const { api, getToken, state } = useSession();
  const meId = state.me?.id ?? "";
  const router = useRouter();
  const [plans, setPlans] = useState<PlanSummary[] | null>(() => initial?.plans ?? recall<PlanSummary[]>(meId, "plans"));
  const [failed, setFailed] = useState<"network" | "broke" | null>(initial?.failed ? "broke" : null);
  const [keycode, setKeycode] = useState("");
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  /** Joined, but the food needs they gave as a guest did not come along: said before the plan opens. */
  const [foodNeeds, setFoodNeeds] = useState<string | null>(null);
  /** This browser holds someone's place on that plan: their name, until the person says whether it is them. */
  const [whose, setWhose] = useState<Joined["guestPlaceQuestion"] | null>(null);
  const [asked, setAsked] = useState(initial?.asked ?? false);

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let gone = false;
    api.call("listPlans").then((r) => { if (!gone) { remember(meId, "plans", r.plans); setPlans(r.plans); setFailed(null); } }, (e) => !gone && setFailed(e instanceof ApiCallError && e.code === "network" ? "network" : "broke"));
    return () => { gone = true; };
  }, [api, meId, attempt]);
  const load = () => setAttempt((n) => n + 1);

  const join = async (guestPlace?: "mine" | "not_mine") => {
    setJoining(true);
    setJoinError(null);
    setAsked(false);
    try {
      const r = await joinPlan(getToken, { keycode: keycode.trim().toUpperCase(), ...(guestPlace ? { guestPlace } : {}) });
      setWhose(r.guestPlaceQuestion ?? null);
      if (r.guestPlaceQuestion) return;
      forgetPlans();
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
  // One filled button on the page: "Start a plan" up top, or the empty state's or the error's own.
  const emptyLive = !!plans && !live.length;
  const broken = !plans && !!failed;
  const waiting = !plans && !failed;
  const row = (p: PlanSummary) => {
    const closes = p.deadline && (p.status === "voting" || p.status === "gathering") ? shortDeadline(p.deadline) : null;
    // One tag (F14): while people vote, how long is left; else where the plan stands, in its colour.
    const kind = p.status === "locked" || p.status === "booked" ? "on" : p.status === "happened" || p.status === "cancelled" || p.status === "expired" ? "past" : "live";
    return (
      <Link key={p.id} href={planHref(p)} className="li plw-rowlink">
        <span className="grow">
          <span className="plw-row-top">
            <span className="t-headline plw-row-title">{planTitle(p)}</span>
            <span className={kind === "on" ? "plw-tag-on" : undefined}><Tag kind={kind === "live" ? "new" : "neutral"}>{closes ?? statusText(p)}</Tag></span>
          </span>
          <span className="t-footnote c-muted plw-block">{windowText({ planDate: p.planDate, proposedWindow: null })} · {p.memberCount} {p.memberCount === 1 ? "person" : "people"}</span>
        </span>
        <span className="c-muted"><Icon name="caret-right" size={16} /></span>
      </Link>
    );
  };

  return (
    <div className="plw-page">
      <div className="plw-titlebar">
        <Heading level={1} variant="large-title">Plans</Heading>
        <LinkButton href="/plans/new" icon="plus" size="sm" kind={emptyLive || broken ? "tinted" : "filled"}>Start a plan</LinkButton>
      </div>
      {!plans ? (
        failed ? <ErrorState kind={failed} what="your plans" onAction={load} /> : <PageShape label="Loading your plans" blocks={[28, 180, 28, 180]} className="plw-sections" />
      ) : (
        <>
          {failed ? (
            <Notice tone="warning">These may be out of date: we couldn&apos;t load them again. <ActionButton kind="plain" size="sm" onClick={load}>Try again</ActionButton></Notice>
          ) : null}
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
      {/* Under the list, so out of sight until it lands: nothing is drawn and then pushed down (M9-11). */}
      <div className={waiting ? undefined : "plw-sections"} hidden={waiting}>
      <StillInBrowser onUnsure={load} />
      <section aria-labelledby="join-h" className="plw-card">
        <Heading id="join-h">Got a code?</Heading>
        <Text variant="body" color="2" as="p" className="plw-card-note">Friends can read out their plan&apos;s 6-letter code. Enter it to join.</Text>
        <form className="plw-formrow plw-card-body" onSubmit={(e) => { e.preventDefault(); void join(); }}>
          <TextField label="Plan code" hideLabel placeholder="ABCDEF" value={keycode} onChange={(e) => { setWhose(null); setKeycode(e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase()); }} maxLength={6} autoCapitalize="characters" error={joinError ?? undefined} />
          <ActionButton type="submit" kind="tinted" loading={joining} disabled={keycode.length !== 6}>Join</ActionButton>
        </form>
        <div role="status">{whose ? (
          <div className="plw-gap-top" data-testid="whose-place">
            <Text variant="body" as="p">{alreadyHere(whose.firstName)} Is that you?</Text>
            <Text variant="body" color="2" as="p" className="plw-card-note">{whose.addedByOrganiser ? IF_ADDED_NAME : IF_THATS_YOU}</Text>
            <div className="plw-formrow plw-card-body">
              <ActionButton kind="tinted" disabled={joining} onClick={() => void join("mine")}>Yes, that&apos;s me</ActionButton>
              <ActionButton kind="tinted" disabled={joining} onClick={() => void join("not_mine")}>No, I&apos;m someone else</ActionButton>
            </div>
          </div>
        ) : null}
          {asked ? <Text variant="body" as="p" className="plw-ok plw-gap-top">Asked to join. The organiser lets people in one by one; the plan shows up here once they do.</Text> : null}
          {foodNeeds ? <Text variant="body" as="p" className="plw-gap-top">You&apos;re in. The food needs you gave from the link didn&apos;t move to your account, so add them again. <Link href={`/plans/${foodNeeds}`}>Open the plan</Link></Text> : null}</div>
      </section>
      </div>
    </div>
  );
}
