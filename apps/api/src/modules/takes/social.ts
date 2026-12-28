import type { Deps } from "../../deps";
import { iso, isoReq, type Tx } from "../../lib/db";
import { bad, conflict, forbidden, notFound } from "../../lib/errors";
import { TAKE_RULES, findPhoneNumbers, findEmails, offersForChangedReview } from "../../../../../services/trust/src";
import { takeHandler, type TakeHandlers } from "./binder";
import { MUTUAL_REACTIONS, type ReactionKind } from "./contract";
import { autoHide, autoHoldsFor, configValue } from "./shared";
import { blockedBetween } from "../blocks/between";
import { commentAcrossBlock, reactionSummary, visibleTake } from "./views";

interface CommentRow {
  id: string;
  takeId: string;
  parentId: string | null;
  authorId: string | null;
  body: string;
  upCount: number;
  downCount: number;
  status: "live" | "hidden_pending" | "removed";
  createdAt: Date;
}

async function commentViews(deps: Deps, viewer: string | null, takeAuthor: string | null, rows: CommentRow[]) {
  if (rows.length === 0) return [];
  const authorIds = [...new Set(rows.map((r) => r.authorId).filter((x): x is string => !!x))];
  const { authors, votes } = await deps.db.service(null, async (tx) => ({
    authors: await tx<{ id: string; handle: string | null; firstName: string | null; photoPath: string | null }[]>`
      select id, handle, first_name, photo_path from public.users where id = any (${authorIds}::uuid[]) and deleted_at is null`,
    votes: viewer
      ? await tx<{ commentId: string; value: number }[]>`
          select comment_id, value from public.take_comment_votes where user_id = ${viewer} and comment_id = any (${rows.map((r) => r.id)}::uuid[])`
      : [],
  }));
  return rows.map((r) => {
    const a = authors.find((x) => x.id === r.authorId);
    const v = votes.find((x) => x.commentId === r.id)?.value ?? 0;
    return {
      id: r.id,
      takeId: r.takeId,
      parentId: r.parentId,
      author: a ? { id: a.id, handle: a.handle, firstName: a.firstName, photoPath: a.photoPath } : null,
      byTakeAuthor: !!takeAuthor && r.authorId === takeAuthor,
      body: r.body,
      up: r.upCount,
      down: r.downCount,
      myVote: (v === 1 ? 1 : v === -1 ? -1 : 0) as -1 | 0 | 1,
      status: r.status,
      createdAt: isoReq(r.createdAt),
    };
  });
}

/** A comment as its viewer may see it: live on a visible Take, or their own. */
async function readComment(deps: Deps, viewer: string, takeId: string, commentId: string) {
  const take = await visibleTake(deps, viewer, takeId);
  if (!take) throw notFound("No such Take.");
  const rows = await deps.db.asUser(viewer, (tx) => tx<CommentRow[]>`
    select id, take_id, parent_id, author_id, body, up_count, down_count, status, created_at from public.take_comments
     where id = ${commentId} and take_id = ${takeId} and (status = 'live' or author_id = ${viewer})
       and not ${commentAcrossBlock(tx, "take_comments", viewer)}`);
  if (!rows[0]) throw notFound("No such comment.");
  return { take, comment: (await commentViews(deps, viewer, take.authorId, rows))[0]! };
}

async function mutualFollow(tx: Tx, a: string, b: string): Promise<boolean> {
  const [r] = await tx<{ ok: boolean }[]>`
    select exists (select 1 from public.follows where follower_id = ${a} and followed_id = ${b})
       and exists (select 1 from public.follows where follower_id = ${b} and followed_id = ${a}) as ok`;
  return !!r?.ok;
}

async function notify(tx: Tx, userId: string | null, type: string, payload: Record<string, string>) {
  if (!userId) return;
  await tx`insert into public.notifications (user_id, type, payload, channel) values (${userId}, ${type}, ${tx.json(payload)}, 'in_app')`;
}

/** The claimed venue's staff (owner or manager) for this place. */
async function venueReplier(tx: Tx, userId: string, placeId: string): Promise<boolean> {
  const [r] = await tx<{ ok: boolean }[]>`
    select exists (select 1 from public.venue_staff s join public.places p on p.id = s.place_id
                    where s.place_id = ${placeId} and s.user_id = ${userId} and s.role in ('owner', 'manager') and p.is_claimed) as ok`;
  return !!r?.ok;
}

export const takeSocialHandlers: TakeHandlers = {
  reactToTake: takeHandler("reactToTake", async ({ deps, user, params }) => {
    const take = await visibleTake(deps, user.userId, params.takeId, true);
    if (!take) throw notFound("No such Take.");
    if (take.authorId === user.userId) throw forbidden("You can't react to your own Take.");
    await deps.db.service(user.userId, async (tx) => {
      if (MUTUAL_REACTIONS.includes(params.kind as ReactionKind) && !(take.authorId && (await mutualFollow(tx, user.userId, take.authorId))))
        throw forbidden("That reaction is for people who follow each other.");
      await tx`insert into public.take_reactions (take_id, user_id, kind) values (${params.takeId}, ${user.userId}, ${params.kind})
               on conflict do nothing`;
    });
    return reactionSummary(deps, user.userId, params.takeId);
  }),

  unreactToTake: takeHandler("unreactToTake", async ({ deps, user, params }) => {
    if (!(await visibleTake(deps, user.userId, params.takeId))) throw notFound("No such Take.");
    await deps.db.service(user.userId, (tx) => tx`
      delete from public.take_reactions where take_id = ${params.takeId} and user_id = ${user.userId} and kind = ${params.kind}`);
    return reactionSummary(deps, user.userId, params.takeId);
  }),

  listTakeComments: takeHandler("listTakeComments", async ({ deps, auth, params, query }) => {
    const viewer = auth?.userId ?? null;
    const take = await visibleTake(deps, viewer, params.takeId);
    if (!take) throw notFound("No such Take.");
    const rows = await deps.db.asCaller(viewer, (tx) => tx<CommentRow[]>`
      select c.id, c.take_id, c.parent_id, c.author_id, c.body, c.up_count, c.down_count, c.status, c.created_at
        from public.take_comments c
       where c.take_id = ${params.takeId} and (c.status = 'live' or (${viewer}::uuid is not null and c.author_id = ${viewer}::uuid))
         and not ${commentAcrossBlock(tx, "c", viewer)}
         and (${query.after ?? null}::uuid is null
              or (c.created_at, c.id) > (select a.created_at, a.id from public.take_comments a where a.id = ${query.after ?? null}::uuid))
       order by c.created_at, c.id limit ${query.limit + 1}`);
    const more = rows.length > query.limit;
    const shown = rows.slice(0, query.limit);
    return { comments: await commentViews(deps, viewer, take.authorId, shown), nextAfter: more ? shown.at(-1)!.id : null };
  }),

  createTakeComment: takeHandler("createTakeComment", async ({ deps, user, params, body }) => {
    const take = await visibleTake(deps, user.userId, params.takeId, true);
    if (!take) throw notFound("No such Take.");
    if (take.commentsOff) throw forbidden("The author has turned comments off.");
    const id = await deps.db.service(user.userId, async (tx) => {
      let parentAuthor: string | null = null;
      if (body.parentId) {
        // A comment is a conversation between the commenter and the Take's author: only the author replies.
        if (take.authorId !== user.userId) throw forbidden("Only the Take's author can reply to a comment.");
        const [p] = await tx<{ authorId: string; parentId: string | null; status: string }[]>`
          select author_id, parent_id, status from public.take_comments where id = ${body.parentId} and take_id = ${params.takeId}`;
        if (!p || p.status !== "live" || (p.authorId !== user.userId && (await blockedBetween(tx, p.authorId, user.userId)))) throw notFound("No such comment.");
        if (p.parentId) throw bad("Reply to the first comment in the thread.");
        parentAuthor = p.authorId;
      }
      const [c] = await tx<{ id: string }[]>`
        insert into public.take_comments (take_id, author_id, parent_id, body)
        values (${params.takeId}, ${user.userId}, ${body.parentId ?? null}, ${body.body}) returning id`;
      // A phone number or listed words: hidden until checked, and nobody else is told about it.
      const holds = autoHoldsFor(body.body);
      if (holds.length) {
        for (const reason of holds) await autoHide(tx, { table: "take_comments", id: c!.id, authorId: user.userId, reason });
      } else {
        if (body.parentId) await notify(tx, parentAuthor !== user.userId ? parentAuthor : null, "take_comment_reply", { take_id: params.takeId, comment_id: c!.id });
        else if (take.authorId !== user.userId) await notify(tx, take.authorId, "take_comment", { take_id: params.takeId, comment_id: c!.id });
      }
      return c!.id;
    });
    return { comment: (await readComment(deps, user.userId, params.takeId, id)).comment };
  }),

  deleteTakeComment: takeHandler("deleteTakeComment", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [c] = await tx<{ status: string }[]>`
        select status from public.take_comments where id = ${params.commentId} and take_id = ${params.takeId}
           and author_id = ${user.userId} for update`;
      if (!c) throw notFound("No such comment.");
      // Like Takes: a removed comment, or one a moderator is still checking, stays on record.
      // Replies go with their comment, so a removed reply under it, or one under review, keeps it too.
      // (As with Takes: an automatic or upheld automatic hide does not stop a delete.)
      const [held] = await tx`select 1 from public.take_comments c
                               where (c.id = ${params.commentId} or c.parent_id = ${params.commentId})
                                 and (c.status = 'removed'
                                      or exists (select 1 from public.reports r where r.target_table = 'take_comments'
                                                  and r.target_id = c.id and r.status = 'reviewing'))`;
      if (c.status === "removed" || held) throw conflict("conflict", "Our team removed or is checking this comment. You can appeal from your notices.");
      await tx`delete from public.take_comments where id = ${params.commentId}`;
    });
    return { ok: true as const };
  }),

  voteTakeComment: takeHandler("voteTakeComment", async ({ deps, user, params, body }) => {
    const { comment } = await readComment(deps, user.userId, params.takeId, params.commentId);
    if (comment.status !== "live") throw notFound("No such comment.");
    if (comment.author?.id === user.userId) throw forbidden("You can't vote on your own comment.");
    await deps.db.service(user.userId, (tx) =>
      body.value === 0
        ? tx`delete from public.take_comment_votes where comment_id = ${params.commentId} and user_id = ${user.userId}`
        : tx`insert into public.take_comment_votes (comment_id, user_id, value) values (${params.commentId}, ${user.userId}, ${body.value})
             on conflict (comment_id, user_id) do update set value = excluded.value`,
    );
    return { comment: (await readComment(deps, user.userId, params.takeId, params.commentId)).comment };
  }),

  putVenueReply: takeHandler("putVenueReply", async ({ deps, user, params, body }) => {
    const take = await visibleTake(deps, user.userId, params.takeId, true);
    if (!take) throw notFound("No such Take.");
    if (!take.placeId) throw bad("Venues reply to Takes on their place. Replies to Takes on events are not open yet.");
    const placeId = take.placeId;
    // Replies are public: no guest's personal details, and nothing offered for a changed review.
    if (findPhoneNumbers(body.body).length || findEmails(body.body).length)
      throw bad("Replies can't include phone numbers or email addresses. Invite the guest to message you instead.");
    if (offersForChangedReview(body.body))
      throw bad("Replies can't offer anything for changing or removing a review. Venues may invite the guest to talk instead.");
    const reply = await deps.db.service(user.userId, async (tx) => {
      if (!(await venueReplier(tx, user.userId, placeId))) throw forbidden("Only the claimed venue's owner or manager can reply.");
      const hoursCfg = (await configValue<{ reply_edit_hours?: number }>(tx, "takes.limits"))?.reply_edit_hours ?? TAKE_RULES.replyEditHours;
      // The window is fixed by the venue's first reply on this Take; deleting and posting again keeps it.
      const [win] = await tx<{ until: Date | null }[]>`
        select venue_reply_until as until from public.takes where id = ${params.takeId} for update`;
      const [old] = await tx<{ id: string; editedUntil: Date | null }[]>`
        select id, edited_until from public.venue_replies where take_id = ${params.takeId} for update`;
      if (!old && win?.until && win.until.getTime() < Date.now())
        throw conflict("conflict", `A reply can be posted or edited for ${hoursCfg} hours after the venue first replies.`);
      if (old) {
        if (!old.editedUntil || old.editedUntil.getTime() < Date.now())
          throw conflict("conflict", `A reply can be edited for ${hoursCfg} hours after it is posted.`);
        const [r] = await tx<{ id: string; takeId: string; placeId: string; body: string; createdAt: Date; updatedAt: Date; editedUntil: Date | null }[]>`
          update public.venue_replies set body = ${body.body}, staff_user_id = ${user.userId} where id = ${old.id}
          returning id, take_id, place_id, body, created_at, updated_at, edited_until`;
        return r!;
      }
      const [r] = await tx<{ id: string; takeId: string; placeId: string; body: string; createdAt: Date; updatedAt: Date; editedUntil: Date | null }[]>`
        insert into public.venue_replies (take_id, place_id, staff_user_id, body, edited_until)
        values (${params.takeId}, ${placeId}, ${user.userId}, ${body.body}, coalesce(${win?.until ?? null}::timestamptz, now() + make_interval(hours => ${hoursCfg})))
        returning id, take_id, place_id, body, created_at, updated_at, edited_until`;
      if (!win?.until) await tx`update public.takes set venue_reply_until = ${r!.editedUntil} where id = ${params.takeId}`;
      await notify(tx, take.authorId, "take_reply", { take_id: params.takeId });
      return r!;
    });
    return {
      reply: {
        id: reply.id,
        takeId: reply.takeId,
        placeId: reply.placeId,
        body: reply.body,
        createdAt: isoReq(reply.createdAt),
        updatedAt: isoReq(reply.updatedAt),
        editableUntil: iso(reply.editedUntil),
      },
    };
  }),

  deleteVenueReply: takeHandler("deleteVenueReply", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [r] = await tx<{ id: string; placeId: string }[]>`select id, place_id from public.venue_replies where take_id = ${params.takeId}`;
      if (!r) throw notFound("No reply on that Take.");
      if (!(await venueReplier(tx, user.userId, r.placeId))) throw forbidden("Only the claimed venue's owner or manager can do that.");
      await tx`delete from public.venue_replies where id = ${r.id}`;
    });
    return { ok: true as const };
  }),
};
