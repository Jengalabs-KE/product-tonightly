/**
 * Every route B17 calls beyond the shared table in @tonightly/contracts, in the same form (method,
 * path, access), with who owns it and whether the API serves it yet:
 *
 * - `built`: written and tested by its owner, on main, but not in B09's route table yet (B30's Takes
 *   module, B24's notification routes). They answer as soon as B09 mounts them.
 * - `pending`: proposed here; nobody serves it yet. The screens say "opens soon" for that part.
 *
 * `__tests__/routes-drift.test.ts` checks the `built` entries against B30's and B24's real contracts.
 * When B09 moves them into packages/contracts, the entries go and the calls switch to `useApi()`.
 */
import type * as T from "./types";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type B17RouteDef = {
  method: Method;
  path: string;
  /** Same meaning as packages/contracts: member = a full account, not a web guest. */
  access: "public" | "user" | "member";
  owner: "B30" | "B24" | "B09" | "B28" | "B37";
  backend: "built" | "pending";
};

type Page = { before?: string; limit?: number };

/** Request and response types per route, for the typed caller. */
export interface B17RouteTypes {
  // B30 Takes (built) ---------------------------------------------------------------------------
  createTake: { body: T.CreateTakeBody; res: T.TakeResponse };
  updateTake: { params: { takeId: string }; body: T.UpdateTakeBody; res: T.TakeResponse };
  deleteTake: { params: { takeId: string }; res: T.Ok };
  getTake: { params: { takeId: string }; res: T.TakeResponse };
  listPlaceTakes: { params: { placeId: string }; query?: Page & { view?: "all" | "network" }; res: T.TakeList };
  listEventTakes: { params: { eventId: string }; query?: Page & { view?: "all" | "network" }; res: T.TakeList };
  listUserTakes: { params: { userId: string }; query?: Page; res: T.TakeList };
  listMyTakes: { query?: Page; res: T.TakeList };
  getCriteria: { query: { placeId?: string; eventId?: string }; res: T.CriteriaResponse };
  listTags: { res: T.TagGroups };
  createLocationCheck: { body: { placeId: string; location: { lat: number; lng: number }; accuracyM: number }; res: T.LocationCheckResponse };
  reactToTake: { params: { takeId: string; kind: T.ReactionKind }; res: T.ReactionSummary };
  unreactToTake: { params: { takeId: string; kind: T.ReactionKind }; res: T.ReactionSummary };
  listTakeComments: { params: { takeId: string }; query?: { after?: string; limit?: number }; res: T.CommentList };
  createTakeComment: { params: { takeId: string }; body: { body: string; parentId?: string }; res: T.CommentResponse };
  deleteTakeComment: { params: { takeId: string; commentId: string }; res: T.Ok };
  voteTakeComment: { params: { takeId: string; commentId: string }; body: { value: -1 | 0 | 1 }; res: T.CommentResponse };
  createReport: { body: T.CreateReportBody; res: T.ReportResponse };
  listMyNotices: { res: T.NoticeList };
  appealNotice: { params: { noticeId: string }; body: { text: string }; res: T.NoticeResponse };
  // B24 notifications (built) -------------------------------------------------------------------
  getNotificationSettings: { res: T.NotificationSettings };
  updateNotificationSetting: { params: { type: string }; body: T.UpdateNotificationSettingBody; res: T.NotificationSettings };
  listActivity: { query?: Page; res: T.ActivityList };
  markNotificationOpened: { params: { notificationId: string }; res: T.Ok };
  // Proposed (pending) --------------------------------------------------------------------------
  getSeenFeed: { query?: { page?: number }; res: T.SeenFeed };
  startUpload: { body: T.StartUploadBody; res: T.Upload };
  createTakeDraft: { body: T.CreateTakeDraftBody; res: T.TakeDraftResponse };
  listDataRequests: { res: T.DataRequestList };
  requestDataExport: { res: T.DataRequestResponse };
  deleteAccount: { body: T.DeleteAccountBody; res: T.DeleteAccountResponse };
  listBlocks: { res: T.BlockList };
  blockUser: { params: { userId: string }; res: T.BlockResponse };
  unblockUser: { params: { userId: string }; res: T.BlockResponse };
}
export type B17RouteName = keyof B17RouteTypes;

const b30 = { owner: "B30", backend: "built" } as const;
const b24 = { owner: "B24", backend: "built" } as const;

export const b17Routes: Record<B17RouteName, B17RouteDef> = {
  createTake: { method: "POST", path: "/takes", access: "member", ...b30 },
  updateTake: { method: "PATCH", path: "/takes/:takeId", access: "member", ...b30 },
  deleteTake: { method: "DELETE", path: "/takes/:takeId", access: "member", ...b30 },
  getTake: { method: "GET", path: "/takes/:takeId", access: "public", ...b30 },
  listPlaceTakes: { method: "GET", path: "/places/:placeId/takes", access: "public", ...b30 },
  listEventTakes: { method: "GET", path: "/events/:eventId/takes", access: "public", ...b30 },
  listUserTakes: { method: "GET", path: "/users/:userId/takes", access: "public", ...b30 },
  listMyTakes: { method: "GET", path: "/me/takes", access: "member", ...b30 },
  getCriteria: { method: "GET", path: "/criteria", access: "public", ...b30 },
  listTags: { method: "GET", path: "/tags", access: "public", ...b30 },
  createLocationCheck: { method: "POST", path: "/location-checks", access: "member", ...b30 },
  reactToTake: { method: "PUT", path: "/takes/:takeId/reactions/:kind", access: "member", ...b30 },
  unreactToTake: { method: "DELETE", path: "/takes/:takeId/reactions/:kind", access: "member", ...b30 },
  listTakeComments: { method: "GET", path: "/takes/:takeId/comments", access: "public", ...b30 },
  createTakeComment: { method: "POST", path: "/takes/:takeId/comments", access: "member", ...b30 },
  deleteTakeComment: { method: "DELETE", path: "/takes/:takeId/comments/:commentId", access: "member", ...b30 },
  voteTakeComment: { method: "PUT", path: "/takes/:takeId/comments/:commentId/vote", access: "member", ...b30 },
  createReport: { method: "POST", path: "/reports", access: "user", ...b30 },
  listMyNotices: { method: "GET", path: "/me/moderation-notices", access: "user", ...b30 },
  appealNotice: { method: "POST", path: "/me/moderation-notices/:noticeId/appeal", access: "user", ...b30 },
  getNotificationSettings: { method: "GET", path: "/me/notification-settings", access: "user", ...b24 },
  updateNotificationSetting: { method: "PUT", path: "/me/notification-settings/:type", access: "user", ...b24 },
  listActivity: { method: "GET", path: "/me/activity", access: "user", ...b24 },
  markNotificationOpened: { method: "POST", path: "/me/notifications/:notificationId/opened", access: "user", ...b24 },
  getSeenFeed: { method: "GET", path: "/me/seen", access: "member", owner: "B09", backend: "pending" },
  startUpload: { method: "POST", path: "/me/uploads", access: "member", owner: "B09", backend: "pending" },
  createTakeDraft: { method: "POST", path: "/takes/drafts", access: "member", owner: "B28", backend: "pending" },
  listDataRequests: { method: "GET", path: "/me/data-requests", access: "user", owner: "B37", backend: "pending" },
  requestDataExport: { method: "POST", path: "/me/data-requests/export", access: "user", owner: "B37", backend: "pending" },
  deleteAccount: { method: "POST", path: "/me/delete", access: "user", owner: "B37", backend: "pending" },
  listBlocks: { method: "GET", path: "/me/blocks", access: "member", owner: "B09", backend: "pending" },
  blockUser: { method: "PUT", path: "/users/:userId/block", access: "member", owner: "B09", backend: "pending" },
  unblockUser: { method: "DELETE", path: "/users/:userId/block", access: "member", owner: "B09", backend: "pending" },
};
