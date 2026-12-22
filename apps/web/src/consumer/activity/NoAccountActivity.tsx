"use client";
// Activity with no account (prototype v3 `guest-activity`): the phone's words, and here also where each plan
// link opened in this browser stands. Nothing is asked about a link that stopped working.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EmptyState } from "@tonightly/ui-web/v2";
import { markLinkPlanGone } from "../../../app/(guest)/_lib/linkPlans";
import { guestClient, GuestCallError } from "../../../app/(guest)/_lib/guest/client";
import { LinkPlanRows } from "../plan/KeptPlans";
import { Heading } from "../plan/kit";
import { useLinkPlans } from "../kept/useKept";
import { accountLinks } from "../session/RequireSignIn";
import { cardLine, failedLine, LINK_CHECKS_MAX } from "./linkState";

export function NoAccountActivity() {
  const router = useRouter();
  const links = useLinkPlans();
  const [lines, setLines] = useState<Record<string, string>>({});
  // Which links to ask about, as one string, so marking one gone does not ask about the others again.
  const codes = links.filter((p) => !p.gone).slice(0, LINK_CHECKS_MAX).map((p) => p.code).join(",");

  useEffect(() => {
    let stopped = false;
    for (const code of codes ? codes.split(",") : []) {
      void guestClient.card(code).then(
        (card) => { if (!stopped) setLines((l) => ({ ...l, [code]: cardLine(card) })); },
        (e) => {
          if (stopped) return;
          const { line, gone } = failedLine(e instanceof GuestCallError ? e.code : undefined);
          setLines((l) => ({ ...l, [code]: line }));
          if (gone) markLinkPlanGone(code);
        },
      );
    }
    return () => { stopped = true; };
  }, [codes]);

  return (
    <div className="plw-page plw-narrow" data-testid="no-account-activity">
      <div className="plw-titlebar">
        <Heading level={1} variant="large-title">Activity</Heading>
      </div>
      <LinkPlanRows plans={links} lines={lines} />
      <EmptyState
        title={links.length ? "Nothing else here yet." : "Nothing here yet."}
        body="Sign in to see votes, plan updates and replies to your Takes."
        action="Sign in"
        onAction={() => router.push(accountLinks("/activity").signIn)}
        icon="bell"
      />
    </div>
  );
}
