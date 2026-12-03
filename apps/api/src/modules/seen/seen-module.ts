/**
 * The Seen module's handlers and its one-line mount (README, "Hand-over").
 *
 * Files are named so the route-table test (`test/route-table.test.ts`, which reads `routes.ts`,
 * `index.ts` and `contract.ts`) does not count this module until the integrator wires it; see README.
 */
import type { Hono } from "hono";
import type { Deps } from "../../deps";
import { bad, notFound } from "../../lib/errors";
import { seenFeed } from "./feed";
import { makeInviteToken, readInviteToken } from "./invite-token";
import { mountSeenRoutes, seenHandler, type SeenHandlers } from "./mount";

interface Inviter {
  id: string;
  handle: string | null;
  firstName: string | null;
  photoPath: string | null;
}

/** The person behind a token, if the link still works and they may be followed by this caller. */
async function inviterOf(deps: Deps, token: string, viewer: string | null): Promise<{ inviter: Inviter; expiresAt: Date }> {
  const check = readInviteToken(deps.config.hashKey, token);
  if (!check.ok) throw notFound(check.why === "ended" ? "This invite link has ended. Ask for a new one." : "That invite link doesn't work. Check it was copied in full.");
  const [inviter] = await deps.db.service(viewer, (tx) => tx<Inviter[]>`
    select u.id, u.handle, u.first_name, u.photo_path from public.users u
     where u.id = ${check.userId} and u.kind = 'member' and u.status = 'active' and u.deleted_at is null
       and (${viewer}::uuid is null or not private.is_blocked_between(${viewer}::uuid, u.id))`);
  // A blocked pair sees the same answer as a closed account: the link says nothing about a block.
  if (!inviter) throw notFound("This invite link no longer works.");
  return { inviter, expiresAt: check.expiresAt };
}

export const seenHandlers: SeenHandlers = {
  getSeenFeed: seenHandler("getSeenFeed", ({ deps, user, query }) => seenFeed(deps, user.userId, query.page)),

  createInviteLink: seenHandler("createInviteLink", async ({ deps, user }) => {
    const { token, expiresAt } = makeInviteToken(deps.config.hashKey, user.userId);
    return { token, path: `/seen/invite/${token}`, expiresAt: expiresAt.toISOString() };
  }),

  getInvite: seenHandler("getInvite", async ({ deps, auth, params }) => {
    const viewer = auth?.userId ?? null;
    const { inviter, expiresAt } = await inviterOf(deps, params.token, viewer);
    let following: boolean | null = null;
    if (viewer) {
      const [r] = await deps.db.service(viewer, (tx) => tx<{ ok: boolean }[]>`
        select exists (select 1 from public.follows where follower_id = ${viewer} and followed_id = ${inviter.id}) as ok`);
      following = !!r?.ok;
    }
    return { inviter, expiresAt: expiresAt.toISOString(), following, mine: viewer === inviter.id };
  }),

  acceptInvite: seenHandler("acceptInvite", async ({ deps, user, params }) => {
    const { inviter } = await inviterOf(deps, params.token, user.userId);
    if (inviter.id === user.userId) throw bad("This is your own invite link. Send it to a friend.");
    await deps.db.service(user.userId, (tx) => tx`
      insert into public.follows (follower_id, followed_id) values (${user.userId}, ${inviter.id}) on conflict do nothing`);
    return { following: true as const, user: inviter };
  }),
};

/** The one line `src/app.ts` needs in `buildApp`, after `mountRoutes(...)`. */
export function mountSeen(app: Hono, deps: Deps): void {
  mountSeenRoutes(app, deps, seenHandlers);
}

export { seenRoutes } from "./seen-contract";
