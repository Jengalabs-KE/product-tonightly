"use client";
// "Call the plan off?" and "Leave this plan?": asked before either is done.
import { Button, Text } from "@tonightly/ui-web/v2";
import { ActionButton, Notice, Sheet } from "./kit";
import { LeaveBillNote } from "./LeaveBillNote";

export function LeaveSheet({ what, organiser, open, planId, meId, error, busy, onConfirm, onClose }: {
  what: "cancel" | "leave" | null;
  organiser: boolean;
  /** The plan is still open, so someone who leaves can rejoin. */
  open: boolean;
  planId: string;
  meId: string;
  error: string | null;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={!!what} title={what === "cancel" ? "Call the plan off?" : "Leave this plan?"} onClose={onClose}>
      <Text variant="body" color="2" as="p">
        {what === "cancel"
          ? "Everyone in the plan is told it's off. You can undo it for a few seconds, or bring it back later, before it starts. A booking you cancel stays cancelled."
          : organiser
            ? open ? "The plan passes to the person who joined first. Your pitches and votes stop counting." : "The plan passes to the person who joined first, with any table saved for it."
            : open ? "Your pitches and votes stop counting. You can rejoin from the link while the plan is open." : "You no longer count for the table."}
      </Text>
      {what === "leave" && !open ? <LeaveBillNote planId={planId} meId={meId} /> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="plw-row">
        <ActionButton onClick={onConfirm} loading={busy}>{what === "cancel" ? "Call it off" : "Leave"}</ActionButton>
        <Button kind="plain" onClick={onClose}>Keep it</Button>
      </div>
    </Sheet>
  );
}
