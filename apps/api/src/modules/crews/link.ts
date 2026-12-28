import { isoReq, type Tx } from "../../lib/db";
import { linkCode } from "../../lib/crypto";
import { conflict, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";

/** The most people a Crew can hold. Adding by hand and joining by link share this one number. */
export const MAX_CREW = 40;

/** The same answer for a code that never existed, was turned off, belongs to a deleted Crew or one with no active owner, or is used by a blocked or removed person. */
const gone = () => notFound("This link has expired.");

interface LiveLink {
  code: string;
  createdAt: Date;
}

/** The caller must own this (live) Crew. Locks the Crew row, so link changes and joins take turns. */
async function lockCrewAsOwner(tx: Tx, crewId: string, userId: string): Promise<void> {
  await checkOwner(tx, crewId, userId, true);
}

/** The same check without the lock, for a read: opening the link screen must not wait behind joins. */
async function checkCrewOwner(tx: Tx, crewId: string, userId: string): Promise<void> {
  await checkOwner(tx, crewId, userId, false);
}

async function checkOwner(tx: Tx, crewId: string, userId: string, lock: boolean): Promise<void> {
  const [r] = await tx<{ role: string }[]>`
    select m.role from public.crew_members m join public.crews c on c.id = m.crew_id
     where m.crew_id = ${crewId} and m.user_id = ${userId} and c.deleted_at is null
     ${lock ? tx`for update of c` : tx``}`;
  if (!r) throw notFound("No such Crew.");
  if (r.role !== "owner") throw forbidden("Only the Crew's owner can do that.");
}

async function liveLink(tx: Tx, crewId: string): Promise<LiveLink | null> {
  const [l] = await tx<LiveLink[]>`
    select code, created_at from public.crew_invite_links where crew_id = ${crewId} and revoked_at is null`;
  return l ?? null;
}

const asResponse = (l: LiveLink | null) => ({ link: l ? { code: l.code, createdAt: isoReq(l.createdAt) } : null });

async function turnOff(tx: Tx, crewId: string, userId: string): Promise<void> {
  await tx`update public.crew_invite_links set revoked_at = now(), revoked_by = ${userId}
            where crew_id = ${crewId} and revoked_at is null`;
}

/** A new code. Codes are never reused: the table keeps every code ever made, and a clash tries again. */
async function makeNew(tx: Tx, crewId: string, userId: string): Promise<LiveLink> {
  for (let i = 0; i < 5; i++) {
    const [l] = await tx<LiveLink[]>`
      insert into public.crew_invite_links (crew_id, code, created_by) values (${crewId}, ${linkCode()}, ${userId})
      on conflict (code) do nothing returning code, created_at`;
    if (l) return l;
  }
  throw new Error("Could not make a unique Crew link code.");
}

export const crewLinkHandlers: Handlers = {
  getCrewLink: handler("getCrewLink", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await checkCrewOwner(tx, params.crewId, user.userId);
      return asResponse(await liveLink(tx, params.crewId));
    })),

  makeCrewLink: handler("makeCrewLink", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await lockCrewAsOwner(tx, params.crewId, user.userId);
      return asResponse((await liveLink(tx, params.crewId)) ?? (await makeNew(tx, params.crewId, user.userId)));
    })),

  turnOffCrewLink: handler("turnOffCrewLink", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await lockCrewAsOwner(tx, params.crewId, user.userId);
      await turnOff(tx, params.crewId, user.userId);
      return { ok: true as const };
    })),

  remakeCrewLink: handler("remakeCrewLink", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await lockCrewAsOwner(tx, params.crewId, user.userId);
      await turnOff(tx, params.crewId, user.userId);
      return asResponse(await makeNew(tx, params.crewId, user.userId));
    })),

  joinCrewByLink: handler("joinCrewByLink", async ({ deps, user, body }) => {
    // A code has about 58 bits, so guessing is out of reach; this limit stops hammering all the same.
    await deps.limiter.hit([{ name: "join.crewlink.hour", windowSeconds: 3600, max: 30 }], `user:${user.userId}`);
    return deps.db.service(user.userId, async (tx) => {
      // A link works only while the Crew has an active owner: nobody else can turn it off, and deleting
      // an account removes its membership without passing the Crew on.
      const live = (code: string) => tx<{ crewId: string }[]>`
        select l.crew_id from public.crew_invite_links l join public.crews c on c.id = l.crew_id and c.deleted_at is null
         where l.code = ${code} and l.revoked_at is null
           and exists (select 1 from public.crew_members m join public.users u on u.id = m.user_id
                        where m.crew_id = c.id and m.role = 'owner' and u.status = 'active' and u.deleted_at is null)`;
      const [found] = await live(body.linkCode);
      if (!found) throw gone();
      // Take turns with the owner: if they turn the link off while this waits, look again afterwards.
      await tx`select id from public.crews where id = ${found.crewId} for update`;
      const [still] = await live(body.linkCode);
      if (!still) throw gone();
      const crewId = still.crewId;

      // First: a member's own Crew opens, whoever in it they share a block with. Not once its owner has blocked
      // them: that takes them out of it (blocks/routes.ts), at the latest a few seconds after.
      const [already] = await tx`
        select 1 from public.crew_members me where me.crew_id = ${crewId} and me.user_id = ${user.userId}
           and not exists (select 1 from public.crew_members o join public.blocks k on k.blocker_id = o.user_id
                            where o.crew_id = me.crew_id and o.role = 'owner' and k.blocked_id = me.user_id)`;
      if (already) return { crewId, alreadyMember: true };

      // Never across a block with any member, and never for a person the owner removed.
      const [b] = await tx<{ refused: boolean }[]>`
        select (exists (select 1 from public.crew_members o
                         where o.crew_id = ${crewId} and private.is_blocked_between(o.user_id, ${user.userId}::uuid))
                or exists (select 1 from public.crew_removals r where r.crew_id = ${crewId} and r.user_id = ${user.userId})) as refused`;
      if (b?.refused) throw gone();

      const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.crew_members where crew_id = ${crewId}`;
      if (n!.n >= MAX_CREW) throw conflict("conflict", `This Crew is full (${MAX_CREW} people).`);

      await tx`insert into public.crew_members (crew_id, user_id, role, joined_via) values (${crewId}, ${user.userId}, 'member', 'link')
               on conflict do nothing`;
      return { crewId, alreadyMember: false };
    });
  }),
};
