import { isoReq, type Tx } from "../../lib/db";
import { bad, forbidden, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { scheduleWeeklyPrompt } from "../plans/repeat";
import { crewLinkHandlers, MAX_CREW } from "./link";

/** A Crew as one of its members sees it, read as that member (row-level security applies). */
async function readCrew(tx: Tx, crewId: string, me: string) {
  const [c] = await tx<{ id: string; name: string; cityId: string | null; usualDay: number | null; createdAt: Date }[]>`
    select id, name, city_id, usual_day, created_at from public.crews where id = ${crewId} and deleted_at is null`;
  if (!c) throw notFound("No such Crew.");
  const members = await tx<{ userId: string; role: "owner" | "member"; joinedAt: Date; firstName: string | null; photoPath: string | null }[]>`
    select m.user_id, m.role, m.joined_at, p.first_name, p.photo_path
      from public.crew_members m left join public.public_profiles p on p.id = m.user_id
     where m.crew_id = ${crewId} order by m.joined_at, m.user_id`;
  const mine = members.find((m) => m.userId === me);
  if (!mine) throw notFound("No such Crew.");
  return {
    crew: {
      id: c.id,
      name: c.name,
      cityId: c.cityId,
      usualDay: c.usualDay,
      myRole: mine.role,
      createdAt: isoReq(c.createdAt),
      members: members.map((m) => ({ userId: m.userId, role: m.role, firstName: m.firstName, photoPath: m.photoPath, joinedAt: isoReq(m.joinedAt) })),
    },
  };
}

/**
 * You may add someone who follows you, or who is in a Crew with you; never across a block.
 * A Crew counts only if neither of you joined it by its invite link: a stranger who got a forwarded
 * link is not a person's say. A follow still counts for someone who joined by link.
 * Following someone yourself is not enough, and neither is a shared Plan (an invitation nobody
 * answered is not a person's say): either would let anyone pull a person into a group, and its
 * matching on their private limits, without their say.
 */
export async function canInvite(tx: Tx, inviter: string, invitee: string): Promise<boolean> {
  const [r] = await tx<{ ok: boolean }[]>`
    select exists (select 1 from public.users u where u.id = ${invitee} and u.status = 'active' and u.deleted_at is null)
       and not private.is_blocked_between(${inviter}::uuid, ${invitee}::uuid)
       and (exists (select 1 from public.follows f where f.follower_id = ${invitee} and f.followed_id = ${inviter})
            or exists (select 1 from public.crew_members a join public.crew_members b on b.crew_id = a.crew_id
                        join public.crews c on c.id = a.crew_id and c.deleted_at is null
                        where a.user_id = ${inviter} and b.user_id = ${invitee}
                          and a.joined_via is distinct from 'link' and b.joined_via is distinct from 'link')) as ok`;
  return !!r?.ok;
}

/**
 * A Plan for a whole Crew: who of the Crew's members an organiser may invite, and whether they may at all.
 * The Crew is the organiser's say about these people, so its members skip `canInvite`; only an active
 * account and no block between the two count. A member who fails either is left out, and the Plan is
 * still made. Only an organiser who is in the Crew by hand (or owns it) gets this: someone who came in
 * by a forwarded link must not pull the whole Crew into their own Plan (review 1, major 1).
 * Returns null when the organiser is not in the Crew, "link_joiner" when they may not, otherwise the
 * other members (`members`) and those of them to invite (`invite`).
 */
export async function crewPlanInvitees(tx: Tx, crewId: string, organiser: string):
  Promise<{ members: string[]; invite: string[] } | null | "link_joiner"> {
  const members = await tx<{ userId: string; joinedVia: string | null; role: string }[]>`
    select m.user_id, m.joined_via, m.role from public.crew_members m join public.crews c on c.id = m.crew_id
     where m.crew_id = ${crewId} and c.deleted_at is null order by m.joined_at, m.user_id`;
  const me = members.find((m) => m.userId === organiser);
  if (!me) return null;
  if (me.joinedVia === "link" && me.role !== "owner") return "link_joiner";
  const others = members.filter((m) => m.userId !== organiser).map((m) => m.userId);
  if (others.length === 0) return { members: [], invite: [] };
  const ok = await tx<{ id: string }[]>`
    select u.id from public.users u
     where u.id = any(${others}::uuid[]) and u.status = 'active' and u.deleted_at is null
       and not private.is_blocked_between(${organiser}::uuid, u.id)`;
  const okIds = new Set(ok.map((r) => r.id));
  return { members: others, invite: others.filter((id) => okIds.has(id)) };
}

async function ownerOf(tx: Tx, crewId: string, userId: string): Promise<void> {
  const [r] = await tx<{ role: string }[]>`
    select m.role from public.crew_members m join public.crews c on c.id = m.crew_id
     where m.crew_id = ${crewId} and m.user_id = ${userId} and c.deleted_at is null for update of c`;
  if (!r) throw notFound("No such Crew.");
  if (r.role !== "owner") throw forbidden("Only the Crew's owner can do that.");
}

export const crewHandlers: Handlers = {
  // The invite link: make, read, turn off, remake and join (link.ts).
  ...crewLinkHandlers,

  createCrew: handler("createCrew", async ({ deps, user, body }) => {
    const ids = [...new Set(body.memberIds ?? [])].filter((id) => id !== user.userId);
    if (ids.length + 1 > MAX_CREW) throw bad(`A Crew has at most ${MAX_CREW} people.`);
    const crewId = await deps.db.service(user.userId, async (tx) => {
      for (const id of ids) if (!(await canInvite(tx, user.userId, id))) throw bad("You can add only people you know on Plansy.");
      const [c] = await tx<{ id: string }[]>`
        insert into public.crews (name, created_by, city_id) values (${body.name}, ${user.userId}, ${body.cityId ?? null}) returning id`;
      // Schema v0's trigger makes the creator the owner.
      for (const id of ids) await tx`insert into public.crew_members (crew_id, user_id, role) values (${c!.id}, ${id}, 'member')`;
      return c!.id;
    });
    return deps.db.asUser(user.userId, (tx) => readCrew(tx, crewId, user.userId));
  }),

  listCrews: handler("listCrews", async ({ deps, user }) => {
    const rows = await deps.db.asUser(user.userId, (tx) => tx<{ id: string; name: string; memberCount: number; myRole: "owner" | "member" }[]>`
      select c.id, c.name, m.role as my_role,
             (select count(*)::int from public.crew_members x where x.crew_id = c.id) as member_count
        from public.crews c join public.crew_members m on m.crew_id = c.id and m.user_id = ${user.userId}
       where c.deleted_at is null order by c.created_at desc`);
    return { crews: rows };
  }),

  getCrew: handler("getCrew", ({ deps, user, params }) => deps.db.asUser(user.userId, (tx) => readCrew(tx, params.crewId, user.userId))),

  updateCrew: handler("updateCrew", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      await ownerOf(tx, params.crewId, user.userId);
      if (body.name !== undefined) await tx`update public.crews set name = ${body.name}, updated_at = now() where id = ${params.crewId}`;
      if (body.usualDay !== undefined) {
        // The usual day (ISO weekday, or null for none) drives K23: the prompt at 18:00 the evening before.
        await tx`update public.crews set usual_day = ${body.usualDay}, updated_at = now() where id = ${params.crewId}`;
        await scheduleWeeklyPrompt(tx, params.crewId, body.usualDay);
      }
    });
    return deps.db.asUser(user.userId, (tx) => readCrew(tx, params.crewId, user.userId));
  }),

  addCrewMember: handler("addCrewMember", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      await ownerOf(tx, params.crewId, user.userId);
      if (!(await canInvite(tx, user.userId, body.userId))) throw bad("You can add only people you know on Plansy.");
      const [n] = await tx<{ n: number }[]>`select count(*)::int as n from public.crew_members where crew_id = ${params.crewId}`;
      if (n!.n >= MAX_CREW) throw bad(`A Crew has at most ${MAX_CREW} people.`);
      await tx`insert into public.crew_members (crew_id, user_id, role) values (${params.crewId}, ${body.userId}, 'member')
               on conflict do nothing`;
      // Adding them back by hand clears the owner's removal.
      await tx`delete from public.crew_removals where crew_id = ${params.crewId} and user_id = ${body.userId}`;
    });
    return deps.db.asUser(user.userId, (tx) => readCrew(tx, params.crewId, user.userId));
  }),

  removeCrewMember: handler("removeCrewMember", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const [me] = await tx<{ role: string }[]>`
        select role from public.crew_members where crew_id = ${params.crewId} and user_id = ${user.userId}`;
      if (!me) throw notFound("No such Crew.");
      if (params.userId !== user.userId && me.role !== "owner") throw forbidden("Only the Crew's owner can remove people.");
      const rows = await tx<{ role: string }[]>`
        delete from public.crew_members where crew_id = ${params.crewId} and user_id = ${params.userId} returning role`;
      if (rows.length === 0) throw notFound("They're not in this Crew.");
      // The owner removing someone (not leaving) is remembered, so the same link cannot bring them back.
      if (params.userId !== user.userId) {
        await tx`insert into public.crew_removals (crew_id, user_id, removed_by) values (${params.crewId}, ${params.userId}, ${user.userId})
                 on conflict (crew_id, user_id) do update set removed_by = excluded.removed_by, removed_at = now()`;
      }
      if (rows[0]!.role === "owner") {
        // The owner left: the member who joined first takes over, someone who joined by the link only when
        // no hand-added member is left (so a link joiner cannot end up over the friends added by hand);
        // an empty Crew is deleted. Somebody blocked by a member who stays, or who blocked one, comes after the
        // others; if they own it all the same, the people they blocked leave it, as when they blocked them.
        const [next] = await tx<{ userId: string }[]>`
          select m.user_id from public.crew_members m where m.crew_id = ${params.crewId}
           order by (m.joined_via is not distinct from 'link'),
                    exists (select 1 from public.crew_members o where o.crew_id = m.crew_id and private.is_blocked_between(o.user_id, m.user_id)),
                    m.joined_at, m.user_id limit 1`;
        if (next) {
          await tx`update public.crew_members set role = 'owner' where crew_id = ${params.crewId} and user_id = ${next.userId}`;
          await tx`delete from public.crew_members m using public.blocks b
                    where m.crew_id = ${params.crewId} and b.blocker_id = ${next.userId} and b.blocked_id = m.user_id`;
        } else await tx`update public.crews set deleted_at = now() where id = ${params.crewId}`;
      }
    });
    return { ok: true as const };
  }),

  deleteCrew: handler("deleteCrew", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      await ownerOf(tx, params.crewId, user.userId);
      await tx`update public.crews set deleted_at = now(), updated_at = now() where id = ${params.crewId}`;
    });
    return { ok: true as const };
  }),
};

/**
 * "People you planned with" (plan/13 V13): people who share a Crew with you, or a Plan you both
 * answered (an invitation nobody answered is not a person's say, as in `canInvite`). Parties are left
 * out: who went to a party stays private (B31). Never across a block, never a web guest, a deleted or
 * a suspended account, and never you. Most shared first.
 */
export const plannedWithHandlers: Handlers = {
  plannedWith: handler("plannedWith", async ({ deps, user }) => {
    const people = await deps.db.service(user.userId, (tx) => tx<{
      userId: string; handle: string | null; firstName: string | null; photoPath: string | null;
      sharedCrews: number; sharedPlans: number; following: boolean;
    }[]>`
      with crews as (
        select b.user_id, count(distinct a.crew_id)::int as n
          from public.crew_members a
          join public.crew_members b on b.crew_id = a.crew_id and b.user_id <> a.user_id
          join public.crews c on c.id = a.crew_id and c.deleted_at is null
         where a.user_id = ${user.userId}
         group by b.user_id),
      plans as (
        select b.user_id, count(distinct a.plan_id)::int as n
          from public.plan_members a
          join public.plan_members b on b.plan_id = a.plan_id and b.user_id <> a.user_id
          join public.plans p on p.id = a.plan_id and p.kind = 'plan'
         where a.user_id = ${user.userId}
           and a.join_approved and b.join_approved and a.state <> 'invited' and b.state <> 'invited'
         group by b.user_id),
      both_ as (
        select coalesce(c.user_id, p.user_id) as user_id, coalesce(c.n, 0) as shared_crews, coalesce(p.n, 0) as shared_plans
          from crews c full join plans p on p.user_id = c.user_id)
      select u.id as user_id, u.handle, u.first_name, u.photo_path, x.shared_crews, x.shared_plans,
             exists (select 1 from public.follows f where f.follower_id = ${user.userId} and f.followed_id = u.id) as following
        from both_ x join public.users u on u.id = x.user_id
       where u.kind = 'member' and u.status = 'active' and u.deleted_at is null
         and not private.is_blocked_between(${user.userId}::uuid, u.id)
       order by x.shared_crews + x.shared_plans desc, u.first_name nulls last, u.id
       limit 100`);
    return { people };
  }),
};
