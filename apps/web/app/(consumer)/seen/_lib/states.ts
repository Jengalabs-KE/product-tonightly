// Which state each Seen page shows, as plain functions the pages switch on (and node tests check).
import type { InvitePreview, SeenFeed } from "./seen-api";

export type FeedState =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "cold" }
  | { kind: "empty" }
  | { kind: "items"; feed: SeenFeed; more: boolean };

export function feedState(feed: SeenFeed | null, error: string | null): FeedState {
  if (!feed) return error ? { kind: "error", message: error } : { kind: "loading" };
  if (feed.coldStart) return { kind: "cold" };
  if (feed.items.length === 0) return { kind: "empty" };
  return { kind: "items", feed, more: feed.nextPage !== null };
}

export type ListState<T> = { kind: "loading" } | { kind: "error"; message: string } | { kind: "empty" } | { kind: "list"; items: T[] };

export function listState<T>(items: T[] | null, error: string | null): ListState<T> {
  if (!items) return error ? { kind: "error", message: error } : { kind: "loading" };
  return items.length === 0 ? { kind: "empty" } : { kind: "list", items };
}

export type Viewer = { status: "loading" } | { status: "signed-out" } | { status: "signed-in"; member: boolean };

export type InviteState =
  | { kind: "bad-link" }
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "mine"; invite: InvitePreview }
  | { kind: "following"; invite: InvitePreview }
  | { kind: "sign-in"; invite: InvitePreview }
  | { kind: "get-app"; invite: InvitePreview }
  | { kind: "can-follow"; invite: InvitePreview };

export function inviteState(token: string | null, invite: InvitePreview | null, error: string | null, viewer: Viewer): InviteState {
  if (!token) return { kind: "bad-link" };
  if (!invite) return error ? { kind: "error", message: error } : { kind: "loading" };
  if (invite.mine) return { kind: "mine", invite };
  if (invite.following) return { kind: "following", invite };
  if (viewer.status !== "signed-in") return { kind: "sign-in", invite };
  if (!viewer.member) return { kind: "get-app", invite };
  return { kind: "can-follow", invite };
}
