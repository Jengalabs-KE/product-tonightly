/**
 * pt41 (plan/17 T41): the shared photo album on a finished Plan, so the night does not end with a
 * dead link. Members and joined guests of a Plan that has happened add photos and see each other's.
 *
 * - Only an approved member of the Plan (the member routes) or a guest of that Plan with their own
 *   guest token (the guest routes, header `x-guest-token`). The link code alone reads nothing.
 * - Only once the Plan has happened. Any other status answers 409 `conflict` ("The album opens once
 *   the night has happened."); a guest link of a cancelled plan answers 409 `plan_closed`, and of an expired
 *   one 404 `link_gone`.
 * - Adding is three calls: ask for an upload link (with the consent tick), PUT the file to it, then
 *   say it is done. "Done" makes the API fetch the file, check it is the image it says, and take out
 *   location and camera data (`stripImageMeta`) before anyone can see it. The apps strip it first too.
 * - The person who added a photo and the organiser can remove it. Its file is then deleted.
 * - Anyone on the Plan can report a photo (a member, or a joined guest). It goes to the takedown queue,
 *   where staff can hide it or remove it within 24 hours.
 * - With no Storage set up the album reads `switchedOn: false` and adding answers 503 `unavailable`.
 */
import { z } from "zod";
import { IsoTime, Uuid } from "./common";
import { GuestLinkParams } from "./guests";
import { ImageType } from "./night";
import type { RouteDef } from "./routes";

const r = <const T extends RouteDef>(def: T): T => def;

/** The named limits, shared so the apps can say them. The API enforces them. */
export const ALBUM_LIMITS = {
  /** Photos one person (member or guest) may have in one Plan's album. */
  perPerson: 20,
  /** Photos in one Plan's album. */
  perPlan: 200,
  /** One photo's size in bytes (the bucket's own limit is the same). */
  maxBytes: 5 * 1024 * 1024,
  /** Upload links one person may ask for in one album in a day, removed photos included. */
  addsPerPersonPerDay: 40,
} as const;

export const AlbumPhoto = z.object({
  photoId: Uuid,
  /** A signed read link that lasts an hour. Null when Storage could not sign one just now. */
  url: z.string().nullable(),
  /** First name only, as the Plan already shows it. */
  addedBy: z.object({ kind: z.enum(["member", "guest"]), firstName: z.string().nullable() }),
  mine: z.boolean(),
  canRemove: z.boolean(),
  addedAt: IsoTime,
});
export type AlbumPhoto = z.infer<typeof AlbumPhoto>;

export const AlbumView = z.object({
  planId: Uuid,
  /** False when photo storage is not set up here: the album says so and nothing can be added. */
  switchedOn: z.boolean(),
  /** The caller may add one more photo now (switched on and under every limit). */
  canAdd: z.boolean(),
  /** Ready photos, oldest first. */
  photos: z.array(AlbumPhoto),
  limits: z.object({ perPerson: z.number().int(), perPlan: z.number().int(), maxBytes: z.number().int() }),
});
export type AlbumView = z.infer<typeof AlbumView>;

export const AlbumUploadBody = z.strictObject({
  contentType: ImageType,
  bytes: z.number().int().positive(),
  /** "The people in this photo are happy for it to be shared." Must be ticked. */
  consent: z.literal(true),
});
export type AlbumUploadBody = z.infer<typeof AlbumUploadBody>;

export const AlbumUpload = z.object({
  photoId: Uuid,
  /** One-time signed link: PUT the file to it, then call the "done" route. */
  uploadUrl: z.string(),
  method: z.literal("PUT"),
  headers: z.record(z.string(), z.string()),
  expiresAt: IsoTime,
  maxBytes: z.number().int(),
});
export type AlbumUpload = z.infer<typeof AlbumUpload>;

export const AlbumReportBody = z.strictObject({
  /** Optional words for the person who looks at it (500 characters). */
  note: z.string().trim().min(1).max(500).optional(),
});
export type AlbumReportBody = z.infer<typeof AlbumReportBody>;

export const AlbumReportAck = z.object({ received: z.literal(true) });
export type AlbumReportAck = z.infer<typeof AlbumReportAck>;

const PlanParams = z.strictObject({ planId: Uuid });
const PlanPhotoParams = z.strictObject({ planId: Uuid, photoId: Uuid });
const GuestPhotoParams = z.strictObject({ linkCode: GuestLinkParams.shape.linkCode, photoId: Uuid });

export const albumRoutes = {
  getAlbum: r({ method: "GET", path: "/plans/:planId/album", access: "user", limit: "read", params: PlanParams,
    response: AlbumView, status: 200, summary: "The shared album of a Plan that has happened (approved members)." }),
  startAlbumPhoto: r({ method: "POST", path: "/plans/:planId/album/uploads", access: "user", limit: "write", params: PlanParams,
    body: AlbumUploadBody, response: AlbumUpload, status: 201,
    summary: "A one-time link to add one photo, with the consent tick. Not listed until it is done." }),
  finishAlbumPhoto: r({ method: "POST", path: "/plans/:planId/album/photos/:photoId/done", access: "user", limit: "write",
    params: PlanPhotoParams, response: AlbumView, status: 200,
    summary: "The upload finished: the API checks the file, takes out location data, and lists it." }),
  removeAlbumPhoto: r({ method: "DELETE", path: "/plans/:planId/album/photos/:photoId", access: "user", limit: "write",
    params: PlanPhotoParams, response: AlbumView, status: 200,
    summary: "Remove a photo (the one who added it, or the organiser). Its file is deleted." }),
  reportAlbumPhoto: r({ method: "POST", path: "/plans/:planId/album/photos/:photoId/report", access: "user", limit: "write",
    params: PlanPhotoParams, body: AlbumReportBody, response: AlbumReportAck, status: 200,
    summary: "Report a photo (any approved member). It goes to the takedown queue, which is answered within 24 hours." }),
} as const;

export const guestAlbumRoutes = {
  getGuestAlbum: r({ method: "GET", path: "/guest/plans/:linkCode/album", access: "public", limit: "read", params: GuestLinkParams,
    response: AlbumView, status: 200, summary: "The album of a happened plan for a joined guest (header x-guest-token, required)." }),
  startGuestAlbumPhoto: r({ method: "POST", path: "/guest/plans/:linkCode/album/uploads", access: "public", limit: "write",
    params: GuestLinkParams, body: AlbumUploadBody, response: AlbumUpload, status: 201,
    summary: "A joined guest's one-time link to add one photo, with the consent tick (header x-guest-token)." }),
  finishGuestAlbumPhoto: r({ method: "POST", path: "/guest/plans/:linkCode/album/photos/:photoId/done", access: "public", limit: "write",
    params: GuestPhotoParams, response: AlbumView, status: 200,
    summary: "A guest's upload finished: checked, location data taken out, listed (header x-guest-token)." }),
  removeGuestAlbumPhoto: r({ method: "DELETE", path: "/guest/plans/:linkCode/album/photos/:photoId", access: "public", limit: "write",
    params: GuestPhotoParams, response: AlbumView, status: 200,
    summary: "A guest removes a photo they added (header x-guest-token)." }),
  reportGuestAlbumPhoto: r({ method: "POST", path: "/guest/plans/:linkCode/album/photos/:photoId/report", access: "public", limit: "write",
    params: GuestPhotoParams, body: AlbumReportBody, response: AlbumReportAck, status: 200,
    summary: "A joined guest reports a photo (header x-guest-token). It goes to the takedown queue." }),
} as const;
