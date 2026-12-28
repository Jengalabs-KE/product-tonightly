import type { Deps } from "../../deps";
import { iso, isoReq, type Tx } from "../../lib/db";
import { VERIFICATION_BADGE, type VerificationLevel } from "../../../../../services/trust/src";
import { readSignerFor, signedRead } from "../system/uploads";
import type { Take } from "./contract";
import { placeOrEvent } from "./shared";

interface TakeRow {
  id: string;
  placeId: string | null;
  eventId: string | null;
  authorId: string | null;
  formerUser: boolean;
  overall: number;
  criteria: Record<string, number>;
  body: string | null;
  language: string | null;
  tags: string[];
  customTags: string[];
  dishes: string[];
  verificationLevel: VerificationLevel;
  isSafetyReport: boolean;
  status: "live" | "hidden_pending" | "removed";
  commentsOff: boolean;
  createdAt: Date;
  editedAt: Date | null;
}

const COLS = `k.id, k.place_id, k.event_id, k.author_id, k.former_user, k.overall::float8 as overall, k.criteria, k.body,
  k.language, k.tags, k.custom_tags, k.dishes, k.verification_level, k.is_safety_report, k.status, k.comments_off, k.created_at, k.edited_at`;

/**
 * The Take's place or event is listed, or was merged into one that is. Once it is removed or held, only the author
 * still sees the Take. `takes_read` asks the same; it is repeated here because staff see every row there.
 */
const LISTED = "private.take_listed(k.place_id, k.event_id)";

/** The Take is about an 18+ place, or an event that is 18+ or at an 18+ venue. */
const ADULT = `exists (select 1 from public.places ap where ap.id = k.place_id and ap.age_limit >= 18)
  or exists (select 1 from public.events ae left join public.places ap on ap.id = ae.place_id
              where ae.id = k.event_id and greatest(ae.age_limit, ap.age_limit) >= 18)`;

/** Which Takes a list asks for. Every list is read as the caller, under row-level security. */
export type TakeFilter =
  | { placeId: string; network: boolean }
  | { eventId: string; network: boolean }
  | { authorId: string }
  | { mine: true };

/**
 * Reads Takes as the caller (signed out: as a visitor), so `takes_read` decides what is visible:
 * live Takes the author's privacy setting allows, plus the caller's own in any state. The same
 * rule is repeated in the query, because `takes_read` lets staff see every row: on these routes a
 * moderator sees what everyone sees (hidden Takes are only on the queue).
 */
export async function listTakes(
  deps: Deps,
  viewer: string | null,
  filter: TakeFilter,
  page: { before?: string; limit: number },
  /** Leave out Takes on 18+ places and events (lib/age.ts). The person's own always stay. */
  young = false,
): Promise<{ takes: Take[]; nextBefore: string | null }> {
  const rows = await deps.db.asCaller(viewer, async (tx) => {
    const where: string[] = ["k.deleted_at is null"];
    const args: unknown[] = [];
    const arg = (v: unknown) => {
      args.push(v);
      return `$${args.length}`;
    };
    if ("mine" in filter) {
      where.push(`k.author_id = ${arg(viewer)}::uuid`);
    } else {
      // Staff see what everyone sees here: privacy settings and blocks apply to them too.
      const v = arg(viewer);
      where.push(`((k.status = 'live' and private.audience_allows(k.author_id, 'takes')) or (${v}::uuid is not null and k.author_id = ${v}::uuid))`);
      // A removed or held listing shows no Takes to others, on its own list or on a person's.
      const own = `${v}::uuid is not null and k.author_id = ${v}::uuid`;
      if ("placeId" in filter) where.push(`k.place_id = ${arg(filter.placeId)} and private.place_is_live(k.place_id)`);
      if ("eventId" in filter) where.push(`k.event_id = ${arg(filter.eventId)} and private.event_is_live(k.event_id)`);
      if ("authorId" in filter) where.push(`k.author_id = ${arg(filter.authorId)} and ((${own}) or ${LISTED})`);
      if (young) where.push(`((${own}) or not (${ADULT}))`);
      if ("network" in filter && filter.network) {
        where.push(`k.author_id in (select f.followed_id from public.follows f where f.follower_id = ${arg(viewer)}::uuid)`);
      }
    }
    if (page.before) {
      const b = arg(page.before);
      where.push(`(k.created_at, k.id) < (select b.created_at, b.id from public.takes b where b.id = ${b})`);
    }
    const sql = `select ${COLS} from public.takes k where ${where.join(" and ")}
                 order by k.created_at desc, k.id desc limit ${arg(page.limit + 1)}`;
    return (await tx.unsafe(sql, args as never[])) as unknown as TakeRow[];
  });
  const more = rows.length > page.limit;
  const shown = rows.slice(0, page.limit);
  const takes = await decorate(deps, viewer, shown);
  return { takes, nextBefore: more ? shown.at(-1)!.id : null };
}

/** One Take as the caller sees it, or null when they may not see it. */
export async function readTake(deps: Deps, viewer: string | null, takeId: string, young = false): Promise<Take | null> {
  const rows = await deps.db.asCaller(viewer, (tx) =>
    tx.unsafe(`select ${COLS} from public.takes k where k.id = $1 and k.deleted_at is null
                and ((k.status = 'live' and private.audience_allows(k.author_id, 'takes') and ${LISTED}${young ? ` and not (${ADULT})` : ""}) or ($2::uuid is not null and k.author_id = $2::uuid))`, [takeId, viewer]) as unknown as Promise<TakeRow[]>,
  );
  if (!rows[0]) return null;
  return (await decorate(deps, viewer, rows))[0]!;
}

/**
 * This comment, or the one it answers, is by somebody the reader shares a block with. The policy asks the same;
 * it is said again in the queries because staff see every row there, and counts are read as the service.
 */
export const commentAcrossBlock = (tx: Tx, a: "c" | "take_comments", reader: string | null) => tx`(${reader}::uuid is not null and (
  private.is_blocked_between(${tx(a)}.author_id, ${reader}::uuid)
  or exists (select 1 from public.take_comments up where up.id = ${tx(a)}.parent_id and private.is_blocked_between(up.author_id, ${reader}::uuid))))`;

/** Is this Take visible to the caller (under row-level security)? Live only, unless it is theirs. */
export async function visibleTake(deps: Deps, viewer: string | null, takeId: string, liveOnly = false) {
  const [r] = await deps.db.asCaller(viewer, (tx) => tx<{ id: string; authorId: string | null; status: string; placeId: string | null; commentsOff: boolean }[]>`
    select k.id, k.author_id, k.status, k.place_id, k.comments_off from public.takes k
     where k.id = ${takeId} and k.deleted_at is null
       and ((k.status = 'live' and private.audience_allows(k.author_id, 'takes')
             and private.take_listed(k.place_id, k.event_id)) or (${viewer}::uuid is not null and k.author_id = ${viewer}::uuid))`);
  if (!r || (liveOnly && r.status !== "live")) return null;
  return r;
}

/**
 * Adds what the takes rows do not hold: authors, photos, reaction counts, comment counts and the
 * venue reply. Read with the service key, but only for Takes the caller was just allowed to see.
 */
async function decorate(deps: Deps, viewer: string | null, rows: TakeRow[]): Promise<Take[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const authorIds = [...new Set(rows.map((r) => r.authorId).filter((x): x is string => !!x))];
  const extra = await deps.db.service(null, async (tx: Tx) => {
    const authors = await tx<{ id: string; handle: string | null; firstName: string | null; photoPath: string | null }[]>`
      select id, handle, first_name, photo_path from public.users where id = any (${authorIds}::uuid[]) and deleted_at is null`;
    const media = await tx<{ id: string; takeId: string; storagePath: string; moving: boolean; dishTag: string | null; shareConsent: boolean }[]>`
      select id, take_id, storage_path, move_from is not null as moving, dish_tag, share_consent from public.take_media where take_id = any (${ids}::uuid[]) order by created_at, id`;
    const reactions = await tx<{ takeId: string; kind: string; n: number; mine: boolean }[]>`
      select take_id, kind, count(*)::int as n, bool_or(user_id = ${viewer}::uuid) as mine
        from public.take_reactions where take_id = any (${ids}::uuid[]) group by take_id, kind`;
    const comments = await tx<{ takeId: string; n: number }[]>`
      select take_id, count(*)::int as n from public.take_comments
       where take_id = any (${ids}::uuid[]) and status = 'live' and not ${commentAcrossBlock(tx, "take_comments", viewer)} group by take_id`;
    const replies = await tx<{ id: string; takeId: string; placeId: string; body: string; createdAt: Date; updatedAt: Date; editedUntil: Date | null }[]>`
      select id, take_id, place_id, body, created_at, updated_at, edited_until from public.venue_replies where take_id = any (${ids}::uuid[])`;
    return { authors, media, reactions, comments, replies };
  });
  const author = new Map(extra.authors.map((a) => [a.id, a]));
  // A kept photo that has not moved to its new name yet has no file there: no link for now (worker, moveKeptPhotos).
  // Signed read links, only for Takes the caller may already see (rows came from visibleTake / audience rules).
  const signer = readSignerFor(deps);
  const photoUrls = new Map<string, string | null>();
  const avatarUrls = new Map<string, string | null>();
  await Promise.all([
    ...extra.media.map(async (m) => photoUrls.set(m.id, m.moving ? null : await signedRead(signer, "takes", m.storagePath))),
    ...extra.authors.map(async (a) => avatarUrls.set(a.id, a.photoPath ? await signedRead(signer, "avatars", a.photoPath) : null)),
  ]);
  return rows.map((r) => {
    const rs = extra.reactions.filter((x) => x.takeId === r.id);
    const reply = extra.replies.find((x) => x.takeId === r.id);
    const a = r.authorId ? author.get(r.authorId) : undefined;
    const media = extra.media.filter((m) => m.takeId === r.id);
    const mine = !!viewer && r.authorId === viewer;
    return {
      id: r.id,
      target: placeOrEvent(r),
      author: a ? { id: a.id, handle: a.handle, firstName: a.firstName, photoPath: a.photoPath, photoUrl: avatarUrls.get(a.id) ?? null } : null,
      formerUser: r.formerUser || !r.authorId,
      mine,
      overall: Number(r.overall),
      criteria: r.criteria ?? {},
      text: r.body,
      language: r.language,
      tags: r.tags ?? [],
      customTags: r.customTags ?? [],
      dishes: r.dishes ?? [],
      photos: media.map((m) => ({ id: m.id, ...(mine ? { path: m.storagePath } : {}), url: photoUrls.get(m.id) ?? null, dishTag: m.dishTag })),
      // ps204: only the author sees whether they shared the photos with the place page.
      ...(mine ? { photoConsent: media.length > 0 && media.every((m) => m.shareConsent) } : {}),
      verification: { level: r.verificationLevel, badge: VERIFICATION_BADGE[r.verificationLevel] },
      isSafetyReport: r.isSafetyReport,
      status: r.status,
      commentsOff: r.commentsOff,
      commentCount: extra.comments.find((c) => c.takeId === r.id)?.n ?? 0,
      reactions: {
        counts: Object.fromEntries(rs.map((x) => [x.kind, x.n])),
        mine: rs.filter((x) => x.mine).map((x) => x.kind) as Take["reactions"]["mine"],
      },
      reply: reply
        ? { id: reply.id, takeId: reply.takeId, placeId: reply.placeId, body: reply.body, createdAt: isoReq(reply.createdAt), updatedAt: isoReq(reply.updatedAt), editableUntil: iso(reply.editedUntil) }
        : null,
      createdAt: isoReq(r.createdAt),
      editedAt: iso(r.editedAt),
    };
  });
}

export async function reactionSummary(deps: Deps, viewer: string, takeId: string) {
  const rs = await deps.db.service(null, (tx) => tx<{ kind: string; n: number; mine: boolean }[]>`
    select kind, count(*)::int as n, bool_or(user_id = ${viewer}) as mine from public.take_reactions
     where take_id = ${takeId} group by kind`);
  return { counts: Object.fromEntries(rs.map((x) => [x.kind, x.n])), mine: rs.filter((x) => x.mine).map((x) => x.kind) as Take["reactions"]["mine"] };
}
