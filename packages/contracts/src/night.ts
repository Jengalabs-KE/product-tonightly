/**
 * The night, Square up, upload links and "people you planned with" (B42 step 2).
 *
 * - The night (B16, docs/product/11 screens 33 and 35): "We're here", "I'm home safe" and "Did you
 *   go?". Words and times only; Plansy never stores where anyone is.
 * - Square up (B16 screens, B23 maths, founder decision 3): a calculator. The person who paid the bill
 *   (the collector) shares each person's amount and their own M-Pesa number; each payer pays from their
 *   own M-Pesa and taps "I've paid"; the collector confirms. Nobody's money passes through Plansy.
 * - Upload links: a one-time signed link for a Take photo or a profile photo. Both buckets are private.
 * - People you planned with: people who shared a Crew or a Plan with you, to follow.
 */
import { z } from "zod";
import { IsoTime, Ok, Uuid } from "./common";
import type { RouteDef } from "./routes";

const r = <const T extends RouteDef>(def: T): T => def;

const PlanParams = z.strictObject({ planId: Uuid });

// The night ------------------------------------------------------------------------------------------

export const NightMark = z.object({ userId: Uuid, at: IsoTime });

export const NightView = z.object({
  planId: Uuid,
  /** Who tapped "We're here", first first. */
  here: z.array(NightMark),
  /** Who said they got home safe. */
  homeSafe: z.array(NightMark),
  /** "Did you go?" answers, as counts only. */
  went: z.object({ yes: z.number().int(), no: z.number().int() }),
  me: z.object({ hereAt: IsoTime.nullable(), homeSafeAt: IsoTime.nullable(), went: z.boolean().nullable() }),
  /**
   * The last "Home safe?" ask to the crew (T42): when it went, and when the next one may go. Null when
   * nobody has asked. Optional, so older answers without it still read.
   */
  ask: z.object({ lastAt: IsoTime, nextAt: IsoTime, /** You were one of the people that ask went to. */ toMe: z.boolean().optional() }).nullable().optional(),
});
export type NightView = z.infer<typeof NightView>;

export const NightWentBody = z.strictObject({ went: z.boolean() });

/**
 * "Home safe?" to the crew (T42, docs/product/03 E5): a member who is in asks, once the Plan has
 * started. At most one ask per Plan in this many minutes, kept by the server; two taps at once send one.
 */
export const HOME_SAFE_ASK_EVERY_MIN = 30;

/**
 * What an ask did. `sent`: each member still in who has not said they're home got one notification.
 * `too_soon`: someone asked less than HOME_SAFE_ASK_EVERY_MIN minutes ago; nothing was sent.
 * `nobody_to_ask`: everyone else still in has said they're home; nothing was sent.
 * Words and times only: no place, no location, in or out.
 */
export const NightAskResult = z.object({
  outcome: z.enum(["sent", "too_soon", "nobody_to_ask"]),
  /** How many people were asked by this tap (0 unless `sent`). */
  asked: z.number().int().min(0),
  night: NightView,
});
export type NightAskResult = z.infer<typeof NightAskResult>;

// Square up ------------------------------------------------------------------------------------------

/** A Kenyan-style E.164 number the collector chose to show the Plan. */
export const MpesaNumber = z.string().regex(/^\+[0-9]{8,15}$/);

const Shillings = z.number().int().min(0).max(10_000_000);
const Cents = z.number().int().min(0).max(1_000_000_000);

export const SquareUpTip = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("none") }),
  z.strictObject({ kind: z.literal("percent"), percent: z.number().min(0).max(100) }),
  z.strictObject({ kind: z.literal("amount"), shillings: Shillings }),
]);

const ExtrasSplit = z.enum(["proportional", "even"]);
/** People in the split, the collector first. */
const SplitMembers = z.array(Uuid).min(1).max(40);

export const SquareUpSplit = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("even"), members: SplitMembers, totalCents: Cents, tip: SquareUpTip.optional() }),
  z.strictObject({
    mode: z.literal("custom"), members: SplitMembers, totalCents: Cents, tip: SquareUpTip.optional(), tipSplit: ExtrasSplit.optional(),
    fixed: z.array(z.strictObject({ memberId: Uuid, shillings: Shillings })).max(40),
  }),
  z.strictObject({
    mode: z.literal("by_item"), members: SplitMembers, tip: SquareUpTip.optional(), tipSplit: ExtrasSplit.optional(), extrasSplit: ExtrasSplit.optional(),
    items: z.array(z.strictObject({
      id: z.string().min(1).max(40),
      label: z.string().trim().max(80).optional(),
      unitPriceCents: Cents,
      quantity: z.number().int().min(1).max(100),
      /** Who shares this item; empty means everyone in the split. */
      sharedBy: z.array(Uuid).max(40),
    })).min(1).max(200),
    extras: z.array(z.strictObject({ label: z.string().trim().min(1).max(60), amountCents: Cents })).max(10).optional(),
  }),
]);
export type SquareUpSplit = z.infer<typeof SquareUpSplit>;

export const CreateSquareUpBody = z.strictObject({
  split: SquareUpSplit,
  /** The collector's own M-Pesa number. Everyone in the Plan sees it. */
  payToNumber: MpesaNumber,
  /** The collector switched on "Post this number in the plan chat". Required. */
  shareNumber: z.literal(true),
  venueName: z.string().trim().min(1).max(120).nullable().optional(),
});

export const ShareState = z.enum(["owed", "marked_paid", "confirmed", "waived"]);
/**
 * ps34 T40: "paid_cash" is "Paid in cash". Said by the person who owes, it marks their share paid; said by the
 * collector (who paid the bill), it confirms the share at once.
 */
export const ShareAction = z.enum(["mark_paid", "confirm", "not_received", "waive", "remind", "paid_cash"]);
/** How a share was paid back: by M-Pesa to the collector, or in cash. Plansy never holds the money. */
export const PaidIn = z.enum(["mpesa", "cash"]);

/**
 * pwfix M1: the bill and the amount on the payer's screen when they said "I've paid". If either has changed, the
 * API saves nothing and answers 409 with `billChangedWords`. Left out by phone builds from before it: their tap is
 * saved for the open bill, as it always was.
 */
export const SeenShare = z.strictObject({ squareUpId: Uuid, due: z.number().int().nonnegative() });
export type SeenShare = z.infer<typeof SeenShare>;

/** What the API, the web and the phone say when the bill changed under someone. `dueNow`: their part now, null for none. */
export function billChangedWords(seen: Pick<SeenShare, "due">, dueNow: number | null): string {
  if (dueNow === null) return "That bill was taken back, so nothing is saved. Ask the person who paid it what you owe now.";
  const amount = `KSh ${String(dueNow).replace(/\B(?=(\d{3})+$)/g, ",")}`;
  return `The bill changed. Your part is ${dueNow === seen.due ? "still" : "now"} ${amount}. Have a look, then answer.`;
}

export const SquareUpLine = z.object({
  userId: Uuid,
  /** Whole shillings: their part of the bill and tip. */
  share: z.number().int(),
  /** Whole shillings still to pay on the night. */
  due: z.number().int(),
  state: ShareState,
  remindersSent: z.number().int().min(0).max(2),
  /**
   * ps34 T40: a guest who came by link (no account). `userId` then holds the guest's id, or, once they are
   * removed from the Plan, the share's own id: the collector can still confirm it or let them off.
   * Once the person who paid is gone (`payerGone`, or `left` below), their line holds an all-zero id.
   */
  guest: z.boolean().optional(),
  /**
   * pxleftshare: this person has deleted their account. Their part stays in the bill with no name, and `userId`
   * is the share's own id: the collector can still confirm it or let it off, not remind. Left out otherwise.
   */
  left: z.boolean().optional(),
  /** The guest's first name; null for members (the app has their profile), except one who has left the Plan. */
  name: z.string().nullable().optional(),
  /** How it was paid, once it was. */
  paidIn: PaidIn.nullable().optional(),
  /**
   * pwfix7: they said they had paid this way and the collector answered "It hasn't arrived", so the share is "owed"
   * again. Left out otherwise, and gone on the share's next change.
   */
  notArrived: PaidIn.optional(),
});

export const SquareUpView = z.object({
  id: Uuid,
  planId: Uuid,
  /** Who paid the bill. Null once they have deleted their account, or with `payerGone`. */
  collectorId: Uuid.nullable(),
  mode: z.enum(["even", "custom", "by_item"]),
  status: z.enum(["open", "settled"]),
  currency: z.literal("KES"),
  /** Shown only while the Square up is open. */
  payTo: z.object({ kind: z.literal("mpesa"), number: MpesaNumber }).nullable(),
  venueName: z.string().nullable(),
  billShillings: z.number().int(),
  tipShillings: z.number().int(),
  totalShillings: z.number().int(),
  lines: z.array(SquareUpLine),
  postedAt: IsoTime.nullable(),
  createdAt: IsoTime,
  /**
   * pf37a: true when the person who paid left the Plan or deleted their account before everyone had paid.
   * Read only: `status` stays "open" (not everyone paid), `payTo` is null, and nobody can mark or confirm
   * anything. Any member can start a new Square up. Left out otherwise.
   */
  payerGone: z.boolean().optional(),
});
export type SquareUpView = z.infer<typeof SquareUpView>;

export const SquareUpResponse = z.object({ squareUp: SquareUpView.nullable() });

/** ps34 T40: what a guest by link sees. No member ids and no collector id: `you` marks their own line. */
export const GuestSquareUpLine = SquareUpLine.pick({ guest: true, left: true, name: true, share: true, due: true, state: true, paidIn: true, notArrived: true })
  .extend({ you: z.boolean() });
export const GuestSquareUpView = SquareUpView.omit({ collectorId: true, lines: true }).extend({ lines: z.array(GuestSquareUpLine) });
export type GuestSquareUpView = z.infer<typeof GuestSquareUpView>;
export const GuestSquareUpResponse = z.object({ squareUp: GuestSquareUpView.nullable() });

/** ps34 T40: a guest marks their own share paid from the plan link, by M-Pesa or in cash. */
export const GuestPaidBody = z.strictObject({ paidIn: PaidIn, seen: SeenShare.optional() });
const SquareUpLinkParams = z.strictObject({ linkCode: z.string().regex(/^[A-Za-z0-9_-]{6,16}$/) });

// Upload links ---------------------------------------------------------------------------------------

/** The phone's names (apps/mobile/src/features/me/data/types.ts). `take_voice` is answered with a 400 that points to Ask. */
export const UploadKind = z.enum(["take_photo", "take_voice", "profile_photo"]);
export const ImageType = z.enum(["image/jpeg", "image/png", "image/webp"]);

export const CreateUploadBody = z.strictObject({ purpose: UploadKind, contentType: ImageType, bytes: z.number().int().positive() });

export const UploadLink = z.object({
  bucket: z.enum(["takes", "avatars"]),
  /** "<your id>/<random id>.<ext>": give it to the Take or profile once the upload is done. */
  path: z.string(),
  /** One-time signed link: PUT the file to it. */
  uploadUrl: z.string(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: IsoTime,
  maxBytes: z.number().int(),
});

// People you planned with ----------------------------------------------------------------------------

export const PlannedWithPerson = z.object({
  userId: Uuid,
  handle: z.string().nullable(),
  firstName: z.string().nullable(),
  photoPath: z.string().nullable(),
  sharedCrews: z.number().int(),
  sharedPlans: z.number().int(),
  following: z.boolean(),
});
export const PlannedWithList = z.object({ people: z.array(PlannedWithPerson) });

// Routes ---------------------------------------------------------------------------------------------

export const nightRoutes = {
  getNight: r({ method: "GET", path: "/plans/:planId/night", access: "user", limit: "read", params: PlanParams,
    response: NightView, status: 200, summary: "Who is here, who got home safe, and your own answers, for a decided Plan." }),
  nightHere: r({ method: "POST", path: "/plans/:planId/night/here", access: "user", limit: "write", params: PlanParams,
    response: NightView, status: 200, summary: "\"We're here\". No location is sent or kept." }),
  nightHomeSafe: r({ method: "POST", path: "/plans/:planId/night/home-safe", access: "user", limit: "write", params: PlanParams,
    response: NightView, status: 200, summary: "\"I'm home safe\". Words only, never a place." }),
  nightAskHomeSafe: r({ method: "POST", path: "/plans/:planId/night/ask-home-safe", access: "member", limit: "write", params: PlanParams,
    response: NightAskResult, status: 200,
    summary: "\"Home safe?\" to the crew once the Plan has started: one notification to each member still in who hasn't said they're home. One ask per Plan per 30 minutes." }),
  nightWent: r({ method: "PUT", path: "/plans/:planId/night/went", access: "user", limit: "write", params: PlanParams,
    body: NightWentBody, response: NightView, status: 200, summary: "\"Did you go?\" once the Plan has started." }),
} as const;

export const squareUpRoutes = {
  getSquareUp: r({ method: "GET", path: "/plans/:planId/square-up", access: "user", limit: "read", params: PlanParams,
    response: SquareUpResponse, status: 200, summary: "The Plan's Square up, or null. One whose payer is gone is read only (payerGone)." }),
  createSquareUp: r({ method: "POST", path: "/plans/:planId/square-up", access: "user", limit: "write", params: PlanParams,
    body: CreateSquareUpBody, response: SquareUpResponse, status: 201,
    summary: "You paid the bill: share each person's amount (B23's maths) and your M-Pesa number with the Plan." }),
  squareUpShare: r({ method: "POST", path: "/plans/:planId/square-up/shares/:userId", access: "user", limit: "write",
    params: z.strictObject({ planId: Uuid, userId: Uuid }), body: z.strictObject({ action: ShareAction, seen: SeenShare.optional() }),
    response: SquareUpResponse, status: 200,
    summary: "The payer marks their own share paid; the collector confirms, says not received, lets someone off or notes a reminder." }),
  squareUpPosted: r({ method: "POST", path: "/plans/:planId/square-up/posted", access: "user", limit: "write", params: PlanParams,
    response: SquareUpResponse, status: 200, summary: "The collector's split reached the plan chat." }),
  discardSquareUp: r({ method: "DELETE", path: "/plans/:planId/square-up", access: "user", limit: "write", params: PlanParams,
    response: Ok, status: 200, summary: "The collector starts over, only while nobody else has paid." }),
  getGuestSquareUp: r({ method: "GET", path: "/guest/plans/:linkCode/square-up", access: "public", limit: "read",
    params: SquareUpLinkParams, response: GuestSquareUpResponse, status: 200,
    summary: "A guest (x-guest-token) sees the Square up: who has paid and the collector's M-Pesa number (ps34 T40)." }),
  guestPaidSquareUp: r({ method: "POST", path: "/guest/plans/:linkCode/square-up/paid", access: "public", limit: "write",
    params: SquareUpLinkParams, body: GuestPaidBody, response: GuestSquareUpResponse, status: 200,
    summary: "A guest marks their own share paid, by M-Pesa or in cash (ps34 T40)." }),
} as const;

export const uploadRoutes = {
  createUploadLink: r({ method: "POST", path: "/me/uploads", access: "member", limit: "write", body: CreateUploadBody,
    response: UploadLink, status: 201, summary: "A one-time link to upload a Take photo or your profile photo. The buckets are private." }),
} as const;

export const plannedWithRoutes = {
  plannedWith: r({ method: "GET", path: "/me/planned-with", access: "member", limit: "read", response: PlannedWithList, status: 200,
    summary: "People who shared a Crew or a Plan with you, most shared first, to follow." }),
} as const;
