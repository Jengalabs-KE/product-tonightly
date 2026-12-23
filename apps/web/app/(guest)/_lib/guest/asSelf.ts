/** What a signed-in person's tap on a plan link does: they join as themself, then their answer is saved as theirs. */
import type { Client, ResponseOf } from "@tonightly/contracts";
import type { VoteValue } from "./contract";

export type SelfChoice = { kind: "vote"; pitchId: string; value: VoteValue } | { kind: "answer"; state: "in" | "out" };
type Joined = ResponseOf<"joinPlan">;
export type SelfResult =
  | { kind: "joined"; planId: string; /** Something the person should know before the plan opens. */ note: string | null }
  | { kind: "asked" }
  | { kind: "leave"; organiser: string | null }
  /** The organiser changed the question since the page was drawn: nothing was sent. */
  | { kind: "changed" };

export interface SelfDeps {
  join: (body: { linkCode: string; leaveFirst?: boolean }) => Promise<Joined>;
  api: Pick<Client, "call">;
  /** The "I decide" question as it stands now. */
  currentRev: () => Promise<number | undefined>;
  words: (e: unknown) => string;
}

export const FOOD_NEEDS_NOTE = "Your food needs didn't move to your account. Add them again on the plan.";

export async function answerAsSelf(d: SelfDeps, code: string, choice: SelfChoice, rev?: number, leaveFirst?: boolean): Promise<SelfResult> {
  // Joining says "in", so an answer to an old question must stop before it.
  if (rev !== undefined && (await d.currentRev()) !== rev) return { kind: "changed" };
  const r = await d.join({ linkCode: code, ...(leaveFirst === undefined ? {} : { leaveFirst }) });
  if (r.leaveFirstQuestion) return { kind: "leave", organiser: r.leaveFirstQuestion.firstOrganiserFirstName };
  if (!r.joinApproved) return { kind: "asked" };
  const params = { planId: r.planId };
  const waiting = r.waitingPosition != null;
  const notes = r.guestPlace?.foodNeedsMoved === false ? [FOOD_NEEDS_NOTE] : [];
  try {
    if (choice.kind === "answer") {
      if (choice.state === "out" || rev !== undefined || (r.state !== "in" && !waiting))
        await d.api.call("setMyState", { params, body: { state: choice.state, ...(rev === undefined ? {} : { rev }) } });
    } else {
      if (r.state === "out") await d.api.call("setMyState", { params, body: { state: "in" } });
      await d.api.call("castVote", { params: { ...params, pitchId: choice.pitchId }, body: { value: choice.value, via: "list" } });
    }
  } catch (e) {
    // They are on the plan: say so, and that this one tap did not save.
    notes.unshift(`You're on the plan, but your ${choice.kind === "vote" ? "vote" : "answer"} didn't save. ${d.words(e)}`);
  }
  return { kind: "joined", planId: r.planId, note: notes.join(" ") || null };
}
