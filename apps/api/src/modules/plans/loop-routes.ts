/**
 * The group-loop actions on their own paths (plan/13 B52, G3). Each one calls the handler that
 * `PATCH /plans/:planId` and `POST /plans/:planId/result/pick-other` already call in loop.ts, so the
 * two ways in do the same thing:
 *
 * - `openPlanVote`   POST /plans/:planId/vote/open   "More options" (organiser)
 * - `lockPlanOnPlace` POST /plans/:planId/lock/place  "Just pick" / "We decided in the chat"
 * - `repickPlace`    POST /plans/:planId/repick      "Pick another" after the lock
 * - `swapPlace`      POST /plans/:planId/swap        swap to the runner-up after the lock
 *
 * The fifth action, `setPlanSlots`, sits in routes.ts beside `updatePlan` because it shares that
 * file's slot and deadline helpers. Who may do what is decided in loop.ts (a member who is not the
 * organiser, or co-organiser where allowed, gets 403; someone outside the Plan gets 404).
 */
import type { Tx } from "../../lib/db";
import { bad } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { isLoop, lockPlanRow, type PlanRow } from "./engine";
import { lockOnPlace, openVote, repickLoop } from "./loop";
import { readPlanView, requireMember } from "./read";

/** Locks the Plan row for the change and checks the caller is in it and the Plan is a group-loop Plan. */
export async function loopPlanRow(tx: Tx, planId: string, userId: string): Promise<PlanRow> {
  const row = await lockPlanRow(tx, planId, true);
  await requireMember(tx, row.id, userId);
  if (!isLoop(row)) throw bad("Modes, slots, the head count, \"Just pick\" and re-pick are for group-loop Plans only.");
  return row;
}

export const loopHandlers: Handlers = {
  openPlanVote: handler("openPlanVote", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await loopPlanRow(tx, params.planId, user.userId);
      await openVote(tx, row.id, user.userId);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  lockPlanOnPlace: handler("lockPlanOnPlace", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await loopPlanRow(tx, params.planId, user.userId);
      await lockOnPlace(tx, row.id, user.userId, body.pitchId, body.how);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  repickPlace: handler("repickPlace", async ({ deps, user, params, body }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await loopPlanRow(tx, params.planId, user.userId);
      await repickLoop(tx, row.id, user.userId, body.pitchId);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),

  swapPlace: handler("swapPlace", async ({ deps, user, params }) => {
    await deps.db.service(user.userId, async (tx) => {
      const row = await loopPlanRow(tx, params.planId, user.userId);
      await repickLoop(tx, row.id, user.userId);
    });
    return readPlanView(deps, params.planId, user.userId);
  }),
};
