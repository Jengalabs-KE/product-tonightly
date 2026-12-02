/**
 * The guest's calls on the party page (B31 routes `getMyParty` and `rsvpParty`), as the signed-in web
 * guest. Every call is bound to the one party behind the link: it sends that party's ID and that
 * link's code, and an answer about any other party is refused here too, so the page can only ever
 * show the party whose link was opened.
 */
import type { RequestOf, ResponseOf } from "@tonightly/contracts";

export type PartyView = ResponseOf<"getMyParty">;
export type RsvpAnswer = RequestOf<"rsvpParty">["body"]["answer"];
export type RsvpInput = { answer: RsvpAnswer; answers: Record<string, string>; plusOnes: number; confirmed18Plus: boolean };

/** The guest client's call, or a stand-in in tests. */
export type GuestCall = <N extends "getMyParty" | "rsvpParty">(name: N, req: RequestOf<N>) => Promise<ResponseOf<N>>;

/** Thrown when the API answers about a different party than the link's. Never expected; shown as an outage. */
export class WrongPartyError extends Error {
  constructor() {
    super("That didn't work on our side. Try again in a moment.");
    this.name = "WrongPartyError";
  }
}

function only(planId: string, v: PartyView): PartyView {
  if (v.party.planId !== planId) throw new WrongPartyError();
  return v;
}

export function partyCalls(call: GuestCall, link: { planId: string; code: string }) {
  return {
    /** The party as this guest may see it. The link code lets a guest who has not answered yet in. */
    view: async () => only(link.planId, await call("getMyParty", { params: { planId: link.planId }, query: link.code ? { linkCode: link.code } : {} })),
    /** Going, maybe or can't go. The link code goes with every answer (the API needs it the first time). */
    rsvp: async (input: RsvpInput) =>
      only(link.planId, await call("rsvpParty", { params: { planId: link.planId }, body: { ...(link.code ? { linkCode: link.code } : {}), ...input } })),
  };
}

/** What the guest sees under the hero, from the view. */
export type Stage =
  | "called-off"
  | "closed-no-answer"
  | "host"
  | "answer"
  | "declined"
  | "waiting"
  | "in"
  | "cant";

export function stageOf(v: PartyView): Stage {
  if (v.party.status === "cancelled") return "called-off";
  if (v.role === "host") return "host";
  const r = v.rsvp;
  if (!r) return v.party.joinable ? "answer" : "closed-no-answer";
  if (r.declined) return "declined";
  if (r.answer === "cant") return "cant";
  return r.accepted ? "in" : "waiting";
}

/** Keep only answers to questions still on the invite (the host may have removed or reworded one), trimmed and non-empty. */
export function keepAnswers(questions: string[], answers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(answers).map(([q, a]) => [q, a.trim()] as const).filter(([q, a]) => a && questions.includes(q)));
}
