/**
 * Block, unblock and the list of people you blocked (App Store 1.2, Google Play user content).
 *
 * The rules, in one place:
 * - A block belongs to the person who made it. Only they can list it or undo it.
 * - The blocked person is never told: no notice, no chat line, no error that names a block. Every refusal
 *   reads like one they could get for another reason (`GET /users/:id` answers "no such person" for a hidden, a
 *   missing and a blocking person alike).
 * - Neither side sees the other's Takes, comments, profile or feed items. The database decides that with
 *   `private.is_blocked_between` (policies, views and feeds; migrations pxblock_01 to 03).
 * - Blocking ends the follows both ways, cancels invitations and requests to join that wait for an answer in
 *   Plans either of you organises, and takes the blocked person out of the Plans you organise (unless they are
 *   over), the parties you host and the Crews you own. In Plans and Crews somebody else runs both stay, and
 *   neither sees the other's chat lines. No booking is changed: `getBlockEffects` lets the phone say so first.
 * - Neither can invite or add the other: Crew and Plan invites, and joining by link, already refuse a blocked pair.
 * - Unblocking removes only your own block. If they blocked you too, that block stays, and you are not told.
 *   Nothing else comes back by itself.
 */
import { isoReq, type Tx } from "../../lib/db";
import { bad, notFound } from "../../lib/errors";
import { stillHere } from "../parties/read";
import { FINAL_STATES } from "../bookings/self/routes";
import { enqueue } from "../../worker/queue";
import { retrying } from "../consents/retry";
import { lockPlanRow } from "../plans/engine";
import { LIVE_STATUSES, takeOutQuietly, waiting } from "../plans/take-out";
import { takeHandler, type TakeHandlers } from "../takes/binder";

/** Statuses of a Plan that is over. A called-off one can be brought back; that takes them out then (plans/close.ts). */
const OVER = ["happened", "cancelled", "expired"];

/**
 * Any account that exists, whether or not its profile is visible to the caller: a person you met in a Plan may
 * keep their profile private and you can still block them. `stillHere`: which accounts exist, by the one rule the
 * parties use too. Your own ID in capitals is still you.
 */
async function requireOther(tx: Tx, me: string, asked: string): Promise<string> {
  const id = asked.toLowerCase();
  if (id === me.toLowerCase()) throw bad("You can't block yourself.");
  const [u] = await tx`select 1 from public.users u where u.id = ${id} and ${stillHere(tx)}`;
  if (!u) throw notFound("No such person.");
  return id;
}

/** The Plans of `organiser` that `person` leaves when `organiser` blocks them. */
const liveOwnPlans = (tx: Tx, organiser: string, person: string) => tx`
  p.kind = 'plan' and p.organiser_id = ${organiser} and p.status = any(${LIVE_STATUSES as string[]}::text[])
  and exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${person} and m.role <> 'organiser')`;

/** What waits between the two, in Plans that `organiser` runs. */
const waitingIn = (tx: Tx, organiser: string, person: string) => tx`
  p.kind = 'plan' and p.organiser_id = ${organiser} and p.status <> all(${OVER}::text[])
  and exists (select 1 from public.plan_members m where m.plan_id = p.id and m.user_id = ${person} and m.role <> 'organiser' and ${waiting(tx)})`;

export const SETTLE_BLOCK_JOB = "blocks.settle";
/** Seconds after a block. The second is well past the longest a request can run. */
const SETTLE_AGAIN = [10, 120];

/**
 * The answers of these two at each other's parties go. The parties are locked first: an answer on its way holds that
 * lock, so it is either there by now or reads the block when its turn comes.
 */
async function dropPartyAnswers(tx: Tx, me: string, them: string): Promise<void> {
  await tx`select p.id from public.plans p
            where p.kind = 'party' and p.organiser_id in (${me}, ${them}) and p.status <> all(${OVER}::text[]) order by p.id for update`;
  await tx`delete from public.party_rsvps r using public.plans p
            where p.id = r.plan_id and p.kind = 'party' and p.status <> all(${OVER}::text[])
              and ((p.organiser_id = ${me} and r.user_id = ${them}) or (p.organiser_id = ${them} and r.user_id = ${me}))`;
}

/** Everything a block ends, for a block that is there. Safe to run again: it only takes away. */
async function settleBlock(tx: Tx, me: string, them: string): Promise<void> {
    await tx`delete from public.follows
              where (follower_id = ${me} and followed_id = ${them}) or (follower_id = ${them} and followed_id = ${me})`;

    // Every Plan either of them runs is locked first, in one order, whoever is in it: an invitation or a join
    // on its way holds that lock, so it is either in the Plan by now or reads the block when its turn comes.
    const plans = await tx<{ id: string }[]>`
      select p.id from public.plans p
       where p.kind = 'plan' and p.organiser_id in (${me}, ${them}) and p.status <> all(${OVER}::text[])
       order by p.id for update`;
    const ids = plans.map((p) => p.id);
    if (ids.length) {
      const leave = await tx<{ id: string; who: string }[]>`
        select p.id, ${them}::uuid as who from public.plans p
         where p.id = any(${ids}::uuid[]) and ((${liveOwnPlans(tx, me, them)}) or (${waitingIn(tx, me, them)}))
        union all
        select p.id, ${me}::uuid from public.plans p
         where p.id = any(${ids}::uuid[]) and ${waitingIn(tx, them, me)}
        order by 1`;
      for (const l of leave) await takeOutQuietly(tx, await lockPlanRow(tx, l.id, true), l.who);
    }

    // Parties: neither sees the other's any more, so the answers go too, and an unblock does not bring them back.
    await dropPartyAnswers(tx, me, them);

    // Nor do they stay on as a co-host of a party the blocker hosts.
    await tx`delete from public.plan_members m using public.plans p
              where p.id = m.plan_id and p.kind = 'party' and p.organiser_id = ${me} and p.status <> all(${OVER}::text[])
                and m.user_id = ${them} and m.role <> 'organiser'`;

    // Crews the blocker owns. The row lock is the one joining by link takes.
    const crews = await tx<{ id: string }[]>`
      select c.id from public.crews c join public.crew_members o on o.crew_id = c.id and o.user_id = ${me} and o.role = 'owner'
       where c.deleted_at is null order by c.id for update of c`;
    if (crews.length)
      await tx`delete from public.crew_members where crew_id = any(${crews.map((c) => c.id)}::uuid[]) and user_id = ${them} and role <> 'owner'`;

    // A notice about one of them to the other, written before the block and not sent yet, is not sent.
    await tx`update public.notifications n
                set state = 'suppressed', suppression_reason = 'stale', claimed_at = null, updated_at = now()
              where n.user_id in (${me}, ${them}) and n.state in ('queued', 'whatsapp_queued')
                and private.notice_across_block(n.user_id, n.type, n.payload)`;
}

/** The job: again a little later, unless the block has been taken off since. */
export async function settleBlockAgain(tx: Tx, blockerId: string, blockedId: string): Promise<{ settled: boolean }> {
  // Held until this ends, so an unblock waits for it, and nobody let back in after one is taken out again.
  const [there] = await tx`select 1 from public.blocks where blocker_id = ${blockerId} and blocked_id = ${blockedId} for update`;
  if (there) await settleBlock(tx, blockerId, blockedId);
  return { settled: Boolean(there) };
}

export const blockHandlers: TakeHandlers = {
  listBlocks: takeHandler("listBlocks", async ({ deps, user }) => {
    // Only the caller's own rows, read as the service so the names of people hidden from them can be shown here.
    const rows = await deps.db.service(user.userId, (tx) => tx<{ id: string; handle: string | null; firstName: string | null; photoPath: string | null; blockedAt: Date }[]>`
      select u.id, u.handle, u.first_name, u.photo_path, b.created_at as blocked_at
        from public.blocks b join public.users u on u.id = b.blocked_id
       where b.blocker_id = ${user.userId} and ${stillHere(tx)}
       order by b.created_at desc, u.id`);
    return { blocked: rows.map((r) => ({ id: r.id, handle: r.handle, firstName: r.firstName, photoPath: r.photoPath, blockedAt: isoReq(r.blockedAt) })) };
  }),

  getBlockEffects: takeHandler("getBlockEffects", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      const them = await requireOther(tx, user.userId, params.userId);
      const plans = await tx<{ planId: string; title: string | null; planDate: string | null; booked: boolean; bill: boolean }[]>`
        select p.id as plan_id, p.title, to_char(p.plan_date, 'YYYY-MM-DD') as plan_date,
               p.status in ('booking', 'booked')
                 or exists (select 1 from public.bookings b where b.plan_id = p.id
                             and (b.state = 'confirmed' or b.state <> all(${FINAL_STATES as unknown as string[]}::text[]))) as booked,
               exists (select 1 from public.square_ups s where s.plan_id = p.id and s.status = 'open' and s.created_by = ${them}) as bill
          from public.plans p where ${liveOwnPlans(tx, user.userId, them)}
         order by p.plan_date nulls last, p.id limit 100`;
      const crews = await tx<{ crewId: string; name: string }[]>`
        select c.id as crew_id, c.name from public.crews c
          join public.crew_members o on o.crew_id = c.id and o.user_id = ${user.userId} and o.role = 'owner'
          join public.crew_members t on t.crew_id = c.id and t.user_id = ${them}
         where c.deleted_at is null order by c.name, c.id limit 100`;
      return { plans: [...plans], crews: [...crews] };
    })),

  blockUser: takeHandler("blockUser", async ({ deps, user, params }) => {
    const me = user.userId;
    // Again when the database broke a deadlock with somebody moving between two of these Plans. Nothing was written.
    await retrying(() => deps.db.service(me, async (tx) => {
      const them = await requireOther(tx, me, params.userId);
      await tx`insert into public.blocks (blocker_id, blocked_id) values (${me}, ${them}) on conflict do nothing`;
      await settleBlock(tx, me, them);
      // Something the other was doing in the same second (starting a Plan with you, following you, taking a Plan
      // over) may not have seen the block, and is not there to be seen here. Look again once it has ended.
      for (const [n, seconds] of SETTLE_AGAIN.entries())
        await enqueue(tx, SETTLE_BLOCK_JOB, { blockerId: me, blockedId: them },
          { runAt: new Date(Date.now() + seconds * 1000), dedupeKey: `${SETTLE_BLOCK_JOB}:${me}:${them}:${n}` });
    }));
    return { blocked: true };
  }),

  unblockUser: takeHandler("unblockUser", async ({ deps, user, params }) => {
    // Only the caller's own row. A block the other person made is never touched, and nothing here says there is one.
    await retrying(() => deps.db.service(user.userId, async (tx) => {
      const [mine] = await tx<{ them: string }[]>`
        select blocked_id as them from public.blocks where blocker_id = ${user.userId} and blocked_id = ${params.userId} for update`;
      if (!mine) return;
      // An answer that slipped in beside the block took no place at the party. It must not take one now.
      await dropPartyAnswers(tx, user.userId, mine.them);
      await tx`delete from public.blocks where blocker_id = ${user.userId} and blocked_id = ${mine.them}`;
    }));
    return { blocked: false };
  }),
};
