/**
 * Shapes B17's screens send and read beyond the shared route table in @tonightly/contracts.
 *
 * - B30 Takes (apps/api/src/modules/takes/contract.ts, on main, not mounted in app.ts yet) and B24
 *   notifications (packages/contracts/src/notify.ts, not in `routes` yet): imported as TYPES ONLY,
 *   so a change to their schemas is a type error here and nothing of apps/api enters the app bundle.
 * - PROPOSED here for other owners (no route exists yet): the Seen feed (B09 with B25), uploads
 *   (B09), voice drafts (B28), data export and account deletion (B37), blocks (B09). The README lists
 *   each with its owner. Until one exists the screens say that part opens soon.
 */
import type * as N from "../../../../../../packages/contracts/src/notify";
import type * as T from "../../../../../api/src/modules/takes/contract";

/** The output type of a zod schema, without importing zod into the app. */
type Out<S> = S extends { _zod: { output: infer O } } ? O : never;
/** The input type (what may be sent). */
type In<S> = S extends { _zod: { input: infer I } } ? I : never;

export type IsoTime = string;
export type Uuid = string;
export type Ok = { ok: true };

// B30: Takes, comments, reactions, reports, notices ----------------------------------------------

export type Take = T.Take;
export type CriterionKey = T.CriterionKey;
export type ReactionKind = T.ReactionKind;
export type TakeList = Out<typeof T.TakeList>;
export type TakeResponse = Out<typeof T.TakeResponse>;
export type CreateTakeBody = In<typeof T.CreateTakeBody>;
export type UpdateTakeBody = In<typeof T.UpdateTakeBody>;
export type CriteriaResponse = Out<typeof T.CriteriaResponse>;
export type TagGroups = Out<typeof T.TagGroups>;
export type ReactionSummary = Out<typeof T.ReactionSummary>;
export type Comment = Out<typeof T.Comment>;
export type CommentList = Out<typeof T.CommentList>;
export type CommentResponse = Out<typeof T.CommentResponse>;
export type ReportReason = Out<typeof T.ReportReason>;
export type ReportTargetType = Out<typeof T.ReportTargetType>;
export type CreateReportBody = In<typeof T.CreateReportBody>;
export type ReportResponse = Out<typeof T.ReportResponse>;
export type Notice = Out<typeof T.Notice>;
export type NoticeList = Out<typeof T.NoticeList>;
export type NoticeResponse = Out<typeof T.NoticeResponse>;
export type LocationCheckResponse = Out<typeof T.LocationCheckResponse>;

// B24: notification settings and Activity ---------------------------------------------------------

export type NotificationSettings = Out<typeof N.NotificationSettings>;
export type NotificationSetting = Out<typeof N.NotificationSetting>;
export type UpdateNotificationSettingBody = In<typeof N.UpdateNotificationSettingBody>;
export type ActivityItem = Out<typeof N.ActivityItem>;
export type ActivityList = Out<typeof N.ActivityList>;

// PROPOSED: the Seen feed (B09 route over B25's `ranking.feed(viewer, "friends")`) -------------------

export type SeenAuthor = { id: Uuid; handle: string | null; firstName: string | null; photoPath: string | null };
export type SeenItem =
  | {
      kind: "take";
      id: Uuid;
      at: IsoTime;
      take: Take;
      /** The place or event, for the card's context line and illustration. */
      name: string;
      category: string | null;
      /** Why it is in your feed, e.g. "3 friends reacted". */
      why: string | null;
    }
  | {
      kind: "visit";
      id: Uuid;
      at: IsoTime;
      who: SeenAuthor;
      target: { kind: "place"; placeId: Uuid } | { kind: "event"; eventId: Uuid };
      /** Place or event name, as listed. */
      name: string;
      category: string | null;
      /** "Street food · Westlands". */
      meta: string | null;
      /** How many people the friend went with (never who, unless they share it). */
      withCount: number;
      visitDate: string;
    };
export type SeenFeed = {
  items: SeenItem[];
  /** Follows nobody yet: the items are public Takes by trusted local reviewers ("people with your taste"). */
  coldStart: boolean;
  /** Pass back as `page` for more; null on the last page. */
  nextPage: number | null;
};

// PROPOSED: uploads (B09; same shape as B20's venue uploads) ----------------------------------------

export type UploadPurpose = "take_photo" | "take_voice" | "profile_photo";
export type StartUploadBody = { purpose: UploadPurpose; contentType: string; bytes: number };
export type Upload = { uploadUrl: string; method: "PUT"; headers: Record<string, string>; path: string; expiresAt: IsoTime };

// PROPOSED: voice drafts for Takes (B28, the Take helper) ------------------------------------------

export type CreateTakeDraftBody = {
  placeId?: Uuid;
  eventId?: Uuid;
  /** The uploaded audio (`take_voice` upload path), at most 60 seconds. */
  audioPath: string;
  seconds: number;
};
export type TakeDraft = {
  id: Uuid;
  /** Exactly what was heard (English, Swahili, Sheng or a mix). */
  transcript: string;
  /** The tidied text Tilly suggests; the person edits it. Never invents an opinion. */
  text: string;
  language: string | null;
  /** Suggestions only: the person's own stars always win. */
  suggested: { overall: number | null; criteria: Partial<Record<CriterionKey, number>>; tags: string[] };
  /** The audio and draft are deleted on post, or after 7 days. */
  expiresAt: IsoTime;
};
export type TakeDraftResponse = { draft: TakeDraft };

// PROPOSED: data rights (B37: apps/api/src/modules/privacy) ----------------------------------------

export type DataRequest = {
  id: Uuid;
  type: "export" | "delete" | "correct" | "withdraw";
  status: "received" | "in_progress" | "done" | "rejected";
  createdAt: IsoTime;
  dueDate: string;
  /** Export only: a short-lived link to the file once it is ready. */
  downloadUrl: string | null;
  downloadExpiresAt: IsoTime | null;
};
export type DataRequestList = { requests: DataRequest[] };
export type DataRequestResponse = { request: DataRequest };
export type DeleteAccountBody = {
  /** The person typed this word to confirm. */
  confirm: "DELETE";
  /** Keep my Takes public as "Former user", with no name or photo. */
  keepTakes: boolean;
};
export type DeleteAccountResponse = { request: DataRequest; deletesBy: string };
/** The API's privacy routes (B37r, built): GET/POST/DELETE /me/account-deletion. */
export type DeletionStatus = { scheduled: boolean; deleteAt: IsoTime | null; keepTakes: boolean; dueBy: string | null };

// PROPOSED: blocks (B09; table public.blocks exists) ------------------------------------------------

export type BlockedPerson = { id: Uuid; handle: string | null; firstName: string | null; photoPath: string | null; blockedAt: IsoTime };
export type BlockList = { blocked: BlockedPerson[] };
export type BlockResponse = { blocked: boolean };
