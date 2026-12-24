/**
 * pfgdel: a person who joined a Plan by its link, with no account, sees what Plansy keeps about them for
 * that Plan and deletes it.
 *
 * - The proof is the guest token this browser got when they joined (header `x-guest-token`). The link
 *   alone, another guest's token on another Plan, a token from before the link was reset, and a token
 *   whose guest is gone are all 401 `guest_token_invalid`, and change nothing.
 * - It works at every stage: open, decided, happened, called off, expired, and with the link switched off.
 *   A link that names no Plan is 404 `link_gone`.
 * - Deleting takes the name, answers, votes, times, needs, suggestions, photos and their part of a bill,
 *   also from the bill message in the plan chat.
 *   The Plan goes on: a decided place stays, counts drop. Nobody is told who deleted.
 * - A name the organiser typed is the organiser's: what was said under it goes, the name stays on their
 *   list (`nameStays`), and so does its part of a bill, under the name the organiser typed. Anyone with the
 *   link can take a free name, so neither is ever removed from here.
 * - What they typed on an "I decide" plan (`typed`) goes too. If the organiser reported it, the safety desk's
 *   copy stays with the report for `REPORT_KEEP_YEARS`. The page says so to everyone on such a plan (`iDecide`)
 *   and never says whether theirs was reported.
 * - A second delete is 401: there is nothing left under that token.
 */
import { z } from "zod";
import { CurrencyCode, IsoTime } from "./common";
import { GuestLinkParams, GuestStatus, GuestVoteValue } from "./guests";
import type { RouteDef } from "./routes";

const Count = z.number().int().min(0);
/** Null when the place or event is no longer listed. */
const PlaceName = z.string().nullable();

export const GuestMyData = z.strictObject({
  plan: z.strictObject({ title: z.string().nullable(), status: GuestStatus }),
  firstName: z.string(),
  /** The organiser added this name and the reader joined with it. It stays with the organiser, and so does its part of a bill. */
  nameFromOrganiser: z.boolean(),
  joinedAt: IsoTime,
  answer: z.enum(["invited", "in", "out"]),
  stillComing: z.enum(["yes", "no", "late"]).nullable(),
  waitingForSeat: z.boolean(),
  votes: z.array(z.strictObject({ place: PlaceName, value: GuestVoteValue })),
  /** The times they said work. */
  times: z.array(IsoTime),
  /** Places they said they can't do, with the reason if they gave one, and places they turned down. */
  cant: z.array(z.strictObject({ place: PlaceName, reason: z.string().nullable() })),
  needs: z
    .strictObject({
      diet: z.array(z.string()),
      allergies: z.array(z.string()),
      maxSpendMinor: Count.nullable(),
      currency: CurrencyCode.nullable(),
      areas: z.array(z.string()),
    })
    .nullable(),
  /** A place, or on an "I decide" plan a place or a time. `chosen`: the group picked it, so it stays. */
  suggestions: z.array(z.strictObject({ place: PlaceName, start: IsoTime.nullable(), chosen: z.boolean() })),
  /** An "I decide" plan, where a guest can type a suggestion. */
  iDecide: z.boolean(),
  /** What they typed there in their own words, as it is kept. */
  typed: z.string().nullable(),
  askedForAnotherPlace: z.boolean(),
  photos: Count,
  /** `cancelled`: the bill was taken back or replaced, so nothing is owed on it. Still listed, because it is still kept. */
  bills: z.array(z.strictObject({
    amountMinor: Count, currency: CurrencyCode, state: z.enum(["owed", "marked_paid", "confirmed", "waived"]), cancelled: z.boolean().optional(),
  })),
});
export type GuestMyData = z.infer<typeof GuestMyData>;

/** The same word as account deletion. */
export const DeleteGuestDataBody = z.strictObject({ confirm: z.literal("DELETE") });
export const DeleteGuestDataResult = z.strictObject({ deleted: z.literal(true), nameStays: z.boolean() });
export type DeleteGuestDataResult = z.infer<typeof DeleteGuestDataResult>;

const r = <const T extends RouteDef>(def: T): T => def;

export const guestDataRoutes = {
  getGuestMyData: r({ method: "GET", path: "/guest/plans/:linkCode/my-data", access: "public", limit: "read", params: GuestLinkParams,
    response: GuestMyData, status: 200, summary: "What Plansy keeps about this guest for this plan (header x-guest-token). Works at every stage of the plan." }),
  deleteGuestMyData: r({ method: "POST", path: "/guest/plans/:linkCode/my-data/delete", access: "public", limit: "write", params: GuestLinkParams,
    body: DeleteGuestDataBody, response: DeleteGuestDataResult, status: 200,
    summary: "A guest deletes what Plansy keeps about them for this plan (header x-guest-token). A name the organiser typed stays, with its part of a bill. Cannot be undone." }),
} as const;
