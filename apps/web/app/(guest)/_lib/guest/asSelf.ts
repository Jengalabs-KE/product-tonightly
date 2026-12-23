/** What a signed-in person's tap on a plan link does: they join as themself, then their answer is saved as theirs. */
import type { Client, RequestOf, ResponseOf } from "@tonightly/contracts";
import type { VoteValue } from "./contract";
import { addedNameStays } from "./signedIn";

export type SelfChoice = { kind: "vote"; pitchId: string; value: VoteValue } | { kind: "answer"; state: "in" | "out" }
  /** "That's me": only move this browser's guest place to the account, as it stands. */
  | { kind: "claim" };
/** What the person has said to the questions a join can ask. */
export type SelfSaid = { leaveFirst?: boolean; guestPlace?: "mine" | "not_mine"; /** The place they said is theirs is a name the organiser added. Not sent. */ added?: boolean };
type Joined = ResponseOf<"joinPlan">;
export type SelfResult =
  | { kind: "joined"; planId: string; /** Something the person should know before the plan opens. */ note: string | null }
  | { kind: "asked"; /** Their tap was a vote, and it is lost. */ voted: boolean }
  /** This browser holds someone's place on the plan: theirs? Nothing was sent. */
  | { kind: "whose"; name: string; /** A name the organiser added: it stays. */ added: boolean }
  | { kind: "not_on"; why: NonNullable<Joined["notOnPlan"]>; /** Said instead of the reason. */ note?: string }
  | { kind: "leave"; organiser: string | null }
  /** The organiser changed the question since the page was drawn: nothing was sent. */
  | { kind: "changed" };

export interface SelfDeps {
  join: (body: NonNullable<RequestOf<"joinPlan">["body"]>) => Promise<Joined>;
  api: Pick<Client, "call">;
  /** The "I decide" question as it stands now. */
  currentRev: () => Promise<number | undefined>;
  words: (e: unknown) => string;
}

export const FOOD_NEEDS_NOTE = "Your food needs didn't move to your account. Add them again on the plan.";
export const SAID_OUT_NOTE = "You said you can't make it, so this vote wasn't saved. Say you're in on the plan, then vote.";

export async function answerAsSelf(d: SelfDeps, code: string, choice: SelfChoice, rev?: number, said: SelfSaid = {}): Promise<SelfResult> {
  // Joining says "in", so an answer to an old question must stop before it.
  if (rev !== undefined && (await d.currentRev()) !== rev) return { kind: "changed" };
  const no = choice.kind === "answer" && choice.state === "out";
  const { added, ...say } = said;
  // Only In says "I'm coming". Maybe or Pass over their own guest place leaves what they said there. A name the
  // organiser added has nothing to leave: it stays, and they join as anyone new does, so their vote is saved.
  const keep = choice.kind === "claim" || (choice.kind === "vote" && choice.value !== "in" && say.guestPlace === "mine" && !added);
  const r = await d.join({ linkCode: code, ...say, ...(no ? { answer: "out" as const } : keep ? { answer: "keep" as const } : {}) });
  if (r.guestPlaceQuestion) return { kind: "whose", name: r.guestPlaceQuestion.firstName, added: r.guestPlaceQuestion.addedByOrganiser === true };
  if (r.leaveFirstQuestion) return { kind: "leave", organiser: r.leaveFirstQuestion.firstOrganiserFirstName };
  if (r.notOnPlan) return { kind: "not_on", why: r.notOnPlan, ...(r.addedName ? { note: addedNameStays(r.addedName.firstName) } : {}) };
  if (!r.joinApproved) return { kind: "asked", voted: choice.kind === "vote" };
  const params = { planId: r.planId };
  const waiting = r.waitingPosition != null;
  const notes = r.guestPlace?.foodNeedsMoved === false ? [FOOD_NEEDS_NOTE] : [];
  // "That's me" on the page promised a move; every other tap was asked first and told the name stays.
  if (r.addedName && choice.kind === "claim") notes.push(addedNameStays(r.addedName.firstName));
  try {
    if (choice.kind === "answer") {
      if (choice.state === "out" || rev !== undefined || (r.state !== "in" && !waiting))
        await d.api.call("setMyState", { params, body: { state: choice.state, ...(rev === undefined ? {} : { rev }) } });
    } else if (choice.kind === "vote") {
      if (r.state === "out" && choice.value !== "in") return { kind: "joined", planId: r.planId, note: [SAID_OUT_NOTE, ...notes].join(" ") };
      if (r.state === "out") await d.api.call("setMyState", { params, body: { state: "in" } });
      await d.api.call("castVote", { params: { ...params, pitchId: choice.pitchId }, body: { value: choice.value, via: "list" } });
    }
  } catch (e) {
    // They are on the plan: say so, and that this one tap did not save.
    notes.unshift(`You're on the plan, but your ${choice.kind === "vote" ? "vote" : "answer"} didn't save. ${d.words(e)}`);
  }
  return { kind: "joined", planId: r.planId, note: notes.join(" ") || null };
}
