"use client";
// "Your plans" on Home, for signed-in people: live plans first, one action each (design principle 1).
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Section } from "../components/Section";
import { errorText, useSession } from "../session/SessionProvider";
import { formatDeadline } from "./deadline";
// Home is not on the v2 kit yet, so this strip draws with the old kit's parts, through kit.tsx.
import { HomeEmptyState as EmptyState, HomePlanCard as PlanCard, HomeSkeleton as Skeleton } from "./kit";
import { recall, remember } from "./lastAnswer";
import { isActive, onTheNight, planHref, planTitle, statusText, windowText, type PlanSummary } from "./words";

// M9-11: the strip's room is held for someone signed in, at the height it had last time, so Today is
// not pushed down when the plans land. The server cannot know who is reading, so this runs as the page is
// read, before the first paint.
const HEIGHT = "tn.home.strip";
const FIRST_HEIGHT = 260;
export const HOLD = `try{var e=document.currentScript.previousElementSibling;if(localStorage.getItem("tn.session.v1")){e.style.minHeight=(Number(localStorage.getItem("${HEIGHT}"))||${FIRST_HEIGHT})+"px";e.hidden=false}}catch(x){}`;

const lastHeight = () => {
  try {
    return Number(localStorage.getItem(HEIGHT)) || FIRST_HEIGHT;
  } catch {
    return FIRST_HEIGHT;
  }
};

export function MyPlansStrip() {
  const { state, api } = useSession();
  const router = useRouter();
  const meId = state.me?.id ?? "";
  const [all, setPlans] = useState<PlanSummary[] | null>(() => recall<PlanSummary[]>(meId, "plans"));
  const plans = all?.filter((p) => isActive(p.status));
  const [error, setError] = useState<string | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const height = strip.current?.firstElementChild instanceof HTMLElement ? strip.current.firstElementChild.offsetHeight : 0;
    if (height) {
      try {
        localStorage.setItem(HEIGHT, String(height));
      } catch {
        // A browser that refuses storage holds the usual room.
      }
    }
  }, [all]);

  useEffect(() => {
    if (state.status !== "signed-in") return;
    let gone = false;
    api.call("listPlans").then(
      (r) => {
        if (gone) return;
        remember(meId, "plans", r.plans);
        setPlans(r.plans);
      },
      (e) => !gone && setError(errorText(e)),
    );
    return () => { gone = true; };
  }, [api, meId, state.status]);

  if (state.status === "signed-out") return null;
  if (!plans || state.status !== "signed-in") {
    if (error) return null;
    return (
      <>
        {/* The script above may have opened this before the page came alive: React leaves that be. */}
        <div className="c-section" data-strip-hold aria-hidden hidden={state.status !== "signed-in"} style={state.status === "signed-in" ? { minHeight: lastHeight() } : undefined} suppressHydrationWarning>
          <Skeleton width={160} height={28} />
          <div style={{ marginTop: "1rem" }}><Skeleton height={180} radius={16} /></div>
        </div>
        {state.status === "loading" ? <script dangerouslySetInnerHTML={{ __html: HOLD }} /> : null}
      </>
    );
  }
  return (
    <div ref={strip}>
    <Section id="my-plans" title="Your plans" icon="users-three" more={{ href: "/plans", label: "All plans" }}>
      {plans.length ? (
        <div className="c-grid-2">
          {/* Tonight's plan is never the one left off. */}
          {[...plans].sort((a, b) => Number(onTheNight(b)) - Number(onTheNight(a))).slice(0, 2).map((p) => (
            <PlanCard
              key={p.id}
              title={planTitle(p)}
              crew={`${p.memberCount} ${p.memberCount === 1 ? "person" : "people"} · ${statusText(p)}`}
              when={p.planDate ? windowText({ planDate: p.planDate, proposedWindow: null }) : "Date to be set"}
              deadline={p.deadline && (p.status === "voting" || p.status === "gathering") ? formatDeadline(p.deadline) ?? undefined : undefined}
              people={[]}
              status={p.myRole === "organiser" ? "You're organising" : "You're in it"}
              actionLabel={p.status === "voting" && !p.iDecide ? "Vote" : onTheNight(p) ? "Open the night" : "Open"}
              onAction={() => router.push(planHref(p))}
            />
          ))}
        </div>
      ) : (
        <div className="c-panel-flat"><EmptyState kind="no-plans" onAction={() => router.push("/plans/new")} /></div>
      )}
    </Section>
    </div>
  );
}
