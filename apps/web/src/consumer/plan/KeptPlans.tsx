"use client";
// Plans kept in this browser (plan/24 row PF27; prototype v3 `guest-plans`). Two kinds: a plan someone with no
// account started here, and plan links they opened. Both live only in this browser and can be removed here.
// Signing up keeps the first kind: it becomes a plan in the account. A link plan stays as the guest answer it is.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiCallError, type KeptPlan } from "@tonightly/contracts";
import { EmptyState, ListGroup, Text } from "@tonightly/ui-web/v2";
import { removeLinkPlan, type LinkPlan } from "../../../app/(guest)/_lib/linkPlans";
import { guestClient } from "../../../app/(guest)/_lib/guest/client";
import { moveBrowserPlans, removeKeptPlan } from "../kept/browserPlans";
import { keptPlanPassed, keptPlanTitle } from "../kept/lightKept";
import { useLinkLines } from "../activity/useLinkLines";
import { PruneKeptPlans } from "../kept/pruneKept";
import { useKeptPlans, useLinkPlans } from "../kept/useKept";
import { browserStore } from "../session/browserKept";
import { accountLinks } from "../session/RequireSignIn";
import { useSession } from "../session/SessionProvider";
import { ActionButton, Heading, LinkButton, Notice, Sheet } from "./kit";
import { occasionLabel, windowText } from "./words";

/** "Fri 26 Dec · 7pm – 11pm", or a note that the time has gone. */
export function keptWhen(p: KeptPlan, now = new Date()): string {
  const when = windowText({ planDate: p.planDate, proposedWindow: p.window });
  return keptPlanPassed(p, now) ? `${when} · This time has passed` : when;
}

type Gone = { id: string; title: string; kind: "kept" | "link" };

function RemoveSheet({ what, onClose }: { what: Gone | null; onClose: () => void }) {
  const remove = () => {
    if (!what) return;
    if (what.kind === "kept") removeKeptPlan(browserStore(), what.id);
    else {
      removeLinkPlan(what.id);
      // Also forget who this browser was on that link. If it cannot be reached, the list entry is still gone.
      void guestClient.forget(what.id).catch(() => {});
    }
    onClose();
  };
  return (
    <Sheet open={!!what} title="Remove from this browser" onClose={onClose}>
      <div className="plw-stack">
        <Text variant="body" color="2" as="p">
          {what?.kind === "link" ? `${what.title}: this browser forgets the link and who you are on it. Your answer stays on the plan.` : `${what?.title ?? ""}: it is only kept here, so it can't be brought back.`}
        </Text>
        <ActionButton full danger kind="tinted" onClick={remove}>Remove</ActionButton>
        <ActionButton full kind="plain" onClick={onClose}>Keep it</ActionButton>
      </div>
    </Sheet>
  );
}

/** Plan links opened here. `lines` says where each one stands, when the page has asked. */
export function LinkPlanRows({ plans, lines }: { plans: readonly LinkPlan[]; lines?: Readonly<Record<string, string>> }) {
  const [what, setWhat] = useState<Gone | null>(null);
  if (plans.length === 0) return null;
  return (
    <section data-testid="link-plans" aria-label="Opened from a link">
      <ListGroup header="Opened from a link" footer="This browser only.">
        {plans.map((p) => (
          <div key={p.code} className="li3">
            <Link href={`/p/${p.code}`} className="tt plw-titlelink">
              <span className="t-body-lg">{p.title}</span>
              {lines?.[p.code] || p.gone ? <span className="t-footnote c-muted">{lines?.[p.code] ?? "This link is not working any more"}</span> : null}
            </Link>
            <ActionButton kind="plain" size="sm" aria-label={`Remove ${p.title}`} onClick={() => setWhat({ id: p.code, title: p.title, kind: "link" })}>Remove</ActionButton>
          </div>
        ))}
      </ListGroup>
      <RemoveSheet what={what} onClose={() => setWhat(null)} />
    </section>
  );
}

/** Plans started here without an account. With `onAdd`, someone signed in can move each into their account. */
export function KeptRows({ plans, header, footer, onAdd, adding, now = new Date() }: {
  plans: readonly KeptPlan[]; header: string; footer?: string; onAdd?: (p: KeptPlan) => void; adding?: string | null; now?: Date;
}) {
  const [what, setWhat] = useState<Gone | null>(null);
  if (plans.length === 0) return null;
  return (
    <section data-testid="kept-plans" aria-label={header}>
      <ListGroup header={header} footer={footer}>
        {plans.map((p) => {
          const title = keptPlanTitle(p, occasionLabel(p.occasion));
          return (
            <div key={p.id} className="li3 plw-wrap">
              <span className="tt">
                <span className="t-body-lg">{title}</span>
                <span className="t-footnote c-muted">{keptWhen(p, now)}</span>
              </span>
              {onAdd && !keptPlanPassed(p, now) ? (
                <ActionButton kind="tinted" size="sm" loading={adding === p.id} disabled={!!adding} aria-label={`Add ${title} to my account`} onClick={() => onAdd(p)}>Add to my account</ActionButton>
              ) : null}
              <ActionButton kind="plain" size="sm" aria-label={`Remove ${title}`} onClick={() => setWhat({ id: p.id, title, kind: "kept" })}>Remove</ActionButton>
            </div>
          );
        })}
      </ListGroup>
      <RemoveSheet what={what} onClose={() => setWhat(null)} />
    </section>
  );
}

/** /plans with no account: what is kept here, and the way to an account. */
export function NoAccountPlans() {
  const { create, signIn } = accountLinks("/plans");
  const router = useRouter();
  const kept = useKeptPlans();
  const links = useLinkPlans();
  const lines = useLinkLines(links);
  return (
    <div className="plw-page plw-narrow" data-testid="no-account-plans">
      <div className="plw-titlebar">
        <Heading level={1} variant="large-title">Plans</Heading>
        {kept.length + links.length > 0 ? <LinkButton href="/plans/new" size="sm" icon="plus">Start a plan</LinkButton> : null}
      </div>
      <article className="plw-card">
        <Heading variant="headline">{kept.length + links.length > 0 ? "In this browser only" : "Plan this with friends?"}</Heading>
        <Text variant="body" color="2" as="p">
          {kept.length > 0 ? "Make an account to keep these and plan with friends." : "An account lets you plan with friends, vote and book. It takes a phone number and a code."}
        </Text>
        <div className="plw-card-body plw-row">
          <LinkButton href={create}>Create account</LinkButton>
          <LinkButton href={signIn} kind="tinted">Sign in</LinkButton>
        </div>
      </article>
      <KeptRows plans={kept} header="Kept here" />
      <LinkPlanRows plans={links} lines={lines} />
      {kept.length + links.length === 0 ? (
        <EmptyState title="No plans in this browser" body="Start one now. You can keep it here without an account." action="Start a plan" onAction={() => router.push("/plans/new")} icon="calendar-check" />
      ) : null}
    </div>
  );
}

const NOT_ADDED = "That plan couldn't be added. It's still in this browser. Try again in a moment.";

/** /plans with an account: anything still kept here from before. `onUnsure` reloads the plan list. */
export function StillInBrowser({ onUnsure }: { onUnsure?: () => void } = {}) {
  const { api } = useSession();
  const router = useRouter();
  const kept = useKeptPlans();
  const links = useLinkPlans();
  const lines = useLinkLines(links);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<KeptPlan | null>(null);
  const add = async (p: KeptPlan, again = false) => {
    setAdding(p.id);
    setError(null);
    let r: Awaited<ReturnType<typeof moveBrowserPlans>>;
    try {
      r = await moveBrowserPlans(api, browserStore(), p.id, new Date(), again);
    } catch (e) {
      // The code for it did not arrive, so nothing was sent. "gone": Plansy was updated, and only a reload helps.
      return setError(e instanceof ApiCallError && e.code === "gone" ? e.message : NOT_ADDED);
    } finally {
      setAdding(null);
    }
    const { moved, already, unsure, left } = r;
    const done = moved[0];
    if (done) return router.push(`/plans/${done.planId}`);
    if (already.length) return setAsk(p);
    if (unsure.length) {
      onUnsure?.();
      return setError("We couldn't tell if that plan was added. Check your plans first.");
    }
    // Nothing left: another tab has added or removed it.
    if (left.length) setError(NOT_ADDED);
  };
  if (kept.length + links.length === 0) return null;
  return (
    <>
      <PruneKeptPlans />
      <Sheet open={!!ask} title="It may already be in your plans" onClose={() => setAsk(null)}>
        <div className="plw-stack">
          <Text variant="body" color="2" as="p">Your plans already have one like it on that day. Add it again?</Text>
          <ActionButton full kind="tinted" onClick={() => { const p = ask!; setAsk(null); void add(p, true); }}>Add it again</ActionButton>
          <ActionButton full kind="plain" onClick={() => setAsk(null)}>Don&apos;t add</ActionButton>
        </div>
      </Sheet>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <KeptRows plans={kept} header="Still in this browser" onAdd={(p) => void add(p)} adding={adding} />
      <LinkPlanRows plans={links} lines={lines} />
    </>
  );
}
