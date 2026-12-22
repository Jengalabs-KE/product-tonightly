"use client";
// Activity with no account (prototype v3 `guest-activity`): the phone's words, and here also where each plan
// link opened in this browser stands. Nothing is asked about a link that stopped working.
import { useRouter } from "next/navigation";
import { EmptyState } from "@tonightly/ui-web/v2";
import { LinkPlanRows } from "../plan/KeptPlans";
import { Heading } from "../plan/kit";
import { useLinkPlans } from "../kept/useKept";
import { accountLinks } from "../session/RequireSignIn";
import { useLinkLines } from "./useLinkLines";

export function NoAccountActivity() {
  const router = useRouter();
  const links = useLinkPlans();
  const lines = useLinkLines(links);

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
