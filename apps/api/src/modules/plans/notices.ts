/**
 * Who hears what in the group loop (plan/12 1.7, part plg3n2).
 *
 * The API writes a row in `notifications` for each message and the notify service decides, from its
 * catalogue, whether it goes out as a push, stays in the app, or is held by the per-plan cap. So
 * "within the cap" here means: write the right type to the right people, once, and write nothing
 * for what 1.7 says is in-app only. Types written here: `plan_locked`, `plan_place_changed`,
 * `plan_lock_prompt`, `plan_first_reply`, `plan_new_places` and `plan_nudge`.
 *
 * People Plansy cannot reach (guests who did not take WhatsApp updates, and named guests) hear
 * nothing from us. The organiser gets a line to post for them (`postLines`), worked out from the
 * Plan as it stands when the card is read, so there is nothing to store and nothing to go stale.
 *
 * The pure rules sit apart from the database calls, so the tests can read them without a database.
 * Everything here runs with the service key, inside the API or the worker.
 */
import { v2 } from "@tonightly/huddle-engine";
import type { Tx } from "../../lib/db";
import type { Loop } from "./loop";
import { enqueue } from "../../worker/queue";
import { tableTimeOf } from "./timers";

/** The Plan's lock prompts the organiser can be shown. `cutoff` is the timer's own (K1). */
export type PromptKind = "early_agree" | "everyone_voted" | "cutoff";

/** New places that arrive within this long of the last notice join it, so the group hears once. */
export const NEW_PLACES_WINDOW_MS = 30 * 60_000;

// ---------------------------------------------------------------------------
// Pure rules
// ---------------------------------------------------------------------------

/**
 * T3: a vote that meets K5, or that completes the vote when the number in equals the head count,
 * raises the prompt. A vote never locks, and the cutoff's own prompt belongs to the K1 timer.
 */
export function votePrompt(step: v2.LockStep): "early_agree" | "everyone_voted" | null {
  if (step.action !== "prompt") return null;
  return step.prompt === "cutoff" ? null : step.prompt;
}

/** Has anyone but the organiser answered: a pick or vote on a place, or a time slot? */
export function hasFriendReply(input: v2.PlanInput): boolean {
  const organiser = input.plan.organiserId;
  return input.votes.some((v) => v.personId !== organiser) || (input.slotAnswers ?? []).some((a) => a.personId !== organiser);
}

/** When the first person other than the organiser voted on a place. Undefined: nobody has yet. */
export function firstFriendVoteAt(input: v2.PlanInput): number | undefined {
  const organiser = input.plan.organiserId;
  const at = input.votes.filter((v) => v.personId !== organiser).map((v) => v.at);
  return at.length > 0 ? Math.min(...at) : undefined;
}

/**
 * Places added while people were already voting, that no notice has covered. Places the organiser set
 * up before anyone voted are not new: the vote had not started. Earlier votes stay (plan/12 1.5).
 */
export function newPlaces(input: v2.PlanInput, covered: ReadonlySet<string>): v2.Option[] {
  const since = firstFriendVoteAt(input);
  if (since === undefined) return [];
  return input.options.filter((o) => (o.addedAt ?? 0) > since && !covered.has(o.placeId));
}

/**
 * Who is told about new places: members who have already voted, except a person who added every
 * one of the new places themselves (they know). Guests are reached by the organiser's own words.
 */
export function newPlaceRecipients(input: v2.PlanInput, fresh: readonly v2.Option[]): string[] {
  const voted = new Set(input.votes.map((v) => v.personId));
  return input.people
    .filter((p) => p.kind === "member" && voted.has(p.id))
    .filter((p) => !fresh.every((o) => o.addedBy === p.id))
    .map((p) => p.id);
}

/** What a friend still owes, in the words the nudge template knows. */
export type Owed = "vote" | "answer_time";

/**
 * One reminder with everything (plan/12 5.3): each member who has not answered is listed once, with
 * all they still owe. The organiser is never nudged by this (their prompts are the lock prompts).
 */
export function owedByMembers(
  input: v2.PlanInput,
  members: readonly { userId: string; state: string }[],
): Map<string, Owed[]> {
  const out = new Map<string, Owed[]>();
  const { shape, organiserId } = input.plan;
  if (shape === "rsvp") return out;
  const voted = new Set(input.votes.map((v) => v.personId));
  const slotted = new Set((input.slotAnswers ?? []).map((a) => a.personId));
  for (const m of members) {
    if (m.userId === organiserId || m.state === "out") continue;
    const owes: Owed[] = [];
    if ((shape === "pick_place" || shape === "pick_both") && !voted.has(m.userId)) owes.push("vote");
    if ((shape === "pick_time" || shape === "pick_both") && !slotted.has(m.userId)) owes.push("answer_time");
    if (owes.length > 0) out.set(m.userId, owes);
  }
  return out;
}

export type PostLineKind = "lock" | "change" | "reminder";

export interface PostLineRow {
  kind: PostLineKind;
  line: string;
  linkPath: string | null;
  people: number;
}

/** "Sat 5 Dec, 8:00pm" in the Plan's own zone. */
export function whenWords(at: number, zone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
  }).formatToParts(new Date(at));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")}, ${get("hour")}:${get("minute")}${get("dayPeriod").toLowerCase()}`;
}

/** The words of a line to post. Short, plain, no names. */
export function postLineText(kind: PostLineKind, place: string | null, when: string | null): string {
  const where = place ?? "our pick";
  const at = when ? `, ${when}` : "";
  switch (kind) {
    case "lock":
      return `It's on: ${where}${at}.`;
    case "change":
      return `Change of plan: now ${where}${at}.`;
    case "reminder":
      return `Reminder: ${where}${at}. See you there.`;
  }
}

// ---------------------------------------------------------------------------
// The lock (T2 to T5, T20): "It's on" to reachable friends
// ---------------------------------------------------------------------------

/**
 * "It's on" to every reachable friend, or the one push for a changed place. Members are reachable
 * by push, so everyone who joined and has not said "out" hears it, an invited friend who never
 * answered included. The person who tapped the lock knows, so they are left out.
 */
export async function tellLock(
  tx: Tx,
  planId: string,
  pick: { pitchId: string; reason: string; changed: boolean; by: string | null },
): Promise<void> {
  await tx`insert into public.notifications (user_id, type, payload)
           select user_id, ${pick.changed ? "plan_place_changed" : "plan_locked"},
                  ${tx.json({ planId, winningPitchId: pick.pitchId, lockReason: pick.reason })}
             from public.plan_members where plan_id = ${planId} and join_approved and state <> 'out'
              and user_id is distinct from ${pick.by}`;
}

// ---------------------------------------------------------------------------
// A vote or a new place: the lock prompt, the first reply, new places
// ---------------------------------------------------------------------------

async function sent(tx: Tx, planId: string, type: string, where = tx``): Promise<boolean> {
  const rows = await tx`select 1 from public.notifications where type = ${type} and payload ->> 'planId' = ${planId} ${where} limit 1`;
  return rows.length > 0;
}

/**
 * The lock prompt ("Lock on X now?") to the organiser: once for each kind of prompt on a Plan, so a
 * second vote, a repeat of the job, or a second run of the timer never asks again. It is only ever a
 * prompt, never a lock. Returns true when a prompt was written now.
 */
export async function raiseLockPrompt(
  tx: Tx,
  planId: string,
  organiserId: string,
  prompt: PromptKind,
  pitchId: string | null,
): Promise<boolean> {
  // T3 is one prompt: `early_agree` and `everyone_voted` share one check. The K1 `cutoff` prompt is its own.
  const same = prompt === "cutoff" ? ["cutoff"] : ["early_agree", "everyone_voted"];
  if (await sent(tx, planId, "plan_lock_prompt", tx`and payload ->> 'prompt' = any(${same}::text[])`)) return false;
  await tx`insert into public.notifications (user_id, type, payload)
           values (${organiserId}, 'plan_lock_prompt', ${tx.json({ planId, prompt, pitchId })})`;
  return true;
}

/** The first friend's reply, told to the organiser once, with no name. */
async function tellFirstReply(tx: Tx, planId: string, organiserId: string): Promise<boolean> {
  if (await sent(tx, planId, "plan_first_reply")) return false;
  await tx`insert into public.notifications (user_id, type, payload) values (${organiserId}, 'plan_first_reply', ${tx.json({ planId })})`;
  return true;
}

/** A new place waits this long for more to join it before the check runs (the gathering delay). */
export const NEW_PLACES_GATHER_MS = 60_000;

/**
 * After `createPitch`: queue the check under the new-places key, a minute from now, so places added one
 * after another reach the group as one notice. A second place inside the minute shares the queued job.
 */
export async function queueNewPlacesCheck(tx: Tx, planId: string): Promise<void> {
  await enqueue(tx, "plan.check_lock", { planId }, {
    dedupeKey: `plan.check_lock:new_places:${planId}`,
    priority: 1,
    runAt: new Date(Date.now() + NEW_PLACES_GATHER_MS),
  });
}

/**
 * One grouped notice for places added while people are voting (plan/12 1.5), in the app only. Places
 * that arrive within `NEW_PLACES_WINDOW_MS` of the last notice wait for the next one, so three places
 * added in a row are one notice. Returns how many notices were written.
 */
async function groupNewPlaces(tx: Tx, loop: Loop): Promise<number> {
  const planId = loop.row.id;
  const before = await tx<{ payload: { pitchIds?: string[] }; createdAt: Date }[]>`
    select payload, created_at from public.notifications where type = 'plan_new_places' and payload ->> 'planId' = ${planId}`;
  const covered = new Set(before.flatMap((b) => b.payload.pitchIds ?? []));
  const fresh = newPlaces(loop.input, covered);
  if (fresh.length === 0) return 0;
  const last = Math.max(0, ...before.map((b) => b.createdAt.getTime()));
  if (last > 0 && loop.state.now - last < NEW_PLACES_WINDOW_MS) {
    // Held by the window: check again when it ends, with no vote needed. This job has its own key, so
    // it never swallows (or is swallowed by) a vote's immediate check.
    await enqueue(tx, "plan.check_lock", { planId }, {
      dedupeKey: `plan.check_lock:new_places:${planId}`,
      priority: 1,
      runAt: new Date(last + NEW_PLACES_WINDOW_MS + 1000),
    });
    return 0;
  }
  const to = newPlaceRecipients(loop.input, fresh);
  for (const userId of to) {
    await tx`insert into public.notifications (user_id, type, payload)
             values (${userId}, 'plan_new_places', ${tx.json({ planId, count: fresh.length, pitchIds: fresh.map((o) => o.placeId) })})`;
  }
  // When no one is left to tell (the only voters added the places themselves) nothing is written, and
  // the places stay new until a voter who did not add them has voted.
  return to.length;
}

/**
 * After a vote, a pick or a new place (the `plan.check_lock` job): tell the organiser about the first
 * reply, tell voters about new places, and raise the lock prompt when K5 is met or the vote is
 * complete. Routes queue the job after a vote, a pick or `createPitch`; places held by the 30-minute
 * window are sent by a delayed job when it ends. Never locks. `step` is the engine's `lockStep` for the Plan as it stands.
 */
export async function afterVote(tx: Tx, loop: Loop, step: v2.LockStep): Promise<{ prompted: boolean }> {
  const organiserId = loop.row.organiserId;
  if (organiserId && hasFriendReply(loop.input)) await tellFirstReply(tx, loop.row.id, organiserId);
  await groupNewPlaces(tx, loop);
  // Simple mode waits for the head count. With none set the head count is "everyone who is in", so
  // while a friend has not settled (still invited, or on "maybe") it is not known yet: "everyone voted"
  // and "more than half" would count only the few who tapped. Whether K5 may fire earlier on those two
  // is the founder's call, and so is treating "maybe" like "invited" (the safe reading). K5's two-hour
  // clause does not depend on the head count, so it still prompts.
  const waitsForHeadCount =
    loop.row.mode === "simple" && loop.row.headCount == null && loop.state.members.some((m) => m.state === "invited" || m.state === "maybe");
  const leader = leaderTally(loop, step);
  const twoHours = leader !== null && leader.in >= v2.K.K5.minInOnLeader && leader.pass === 0 && loop.state.now - (loop.input.plan.sharedAt ?? loop.state.now) >= v2.K.K5.sinceShareMs;
  let prompt = votePrompt(step);
  if (waitsForHeadCount && !(prompt === "early_agree" && twoHours)) prompt = null;
  const pitchId = step.action === "prompt" ? (step.placeId ?? null) : null;
  const prompted = prompt && organiserId ? await raiseLockPrompt(tx, loop.row.id, organiserId, prompt, pitchId) : false;
  if (!prompted) await queueTwoHourCheck(tx, loop);
  return { prompted };
}

/** The tally of the place that leads now (the prompt's own place, else the engine's leader). */
function leaderTally(loop: Loop, step: v2.LockStep): { in: number; pass: number } | null {
  const place = step.action === "prompt" && step.placeId ? step.placeId : v2.decidePlan(loop.input).place.placeId;
  return v2.decidePlan(loop.input).place.ranking.find((t) => t.placeId === place) ?? null;
}

/**
 * K5's two-hour clause fires with no vote to wake it, so when 2 are in on the leader and nobody passed,
 * queue a check for the moment the two hours pass. A later vote, or a repeat, shares the one key.
 */
async function queueTwoHourCheck(tx: Tx, loop: Loop): Promise<void> {
  const sharedAt = loop.input.plan.sharedAt;
  if (sharedAt === undefined) return;
  const at = sharedAt + v2.K.K5.sinceShareMs;
  const leader = leaderTally(loop, { action: "none" });
  if (!leader || leader.in < v2.K.K5.minInOnLeader || leader.pass > 0 || loop.state.now >= at) return;
  await enqueue(tx, "plan.check_lock", { planId: loop.row.id }, {
    dedupeKey: `plan.check_lock:two_hours:${loop.row.id}`,
    priority: 1,
    runAt: new Date(at + 1000),
  });
}

// ---------------------------------------------------------------------------
// The nudge timer: one reminder with everything
// ---------------------------------------------------------------------------

/**
 * The nudge timer on a group-loop Plan: each member who still owes an answer gets one `plan_nudge`
 * with everything they owe, and never a second one for this Plan. The nudge is not one of the capped
 * messages, so it uses none of a friend's slots.
 */
export async function nudgeLoop(
  tx: Tx,
  loop: Loop,
  expectedVersion: number | null,
  isOpen: (status: string) => boolean,
): Promise<{ nudged: number } | { skipped: string }> {
  if (!isOpen(loop.row.status)) return { skipped: "closed" };
  if (expectedVersion != null && expectedVersion !== loop.row.stateVersion) return { skipped: "stale" };
  const owed = owedByMembers(loop.input, loop.state.members);
  const had = await tx<{ userId: string }[]>`
    select user_id from public.notifications where type = 'plan_nudge' and payload ->> 'planId' = ${loop.row.id}`;
  const already = new Set(had.map((h) => h.userId));
  let nudged = 0;
  for (const [userId, missing] of owed) {
    if (already.has(userId)) continue;
    await tx`insert into public.notifications (user_id, type, payload) values (${userId}, 'plan_nudge', ${tx.json({ planId: loop.row.id, missing })})`;
    nudged++;
  }
  return { nudged };
}

// ---------------------------------------------------------------------------
// Lines to post, for the people we cannot reach
// ---------------------------------------------------------------------------

/**
 * The lines the organiser or co-organiser can post for guests we cannot reach: the decided line (or the
 * changed one) and the reminder. Nothing for anyone else, and nothing when everyone can be reached.
 */
export async function postLines(tx: Tx, loop: Loop, callerId: string): Promise<PostLineRow[]> {
  const { row } = loop;
  if (callerId !== row.organiserId && callerId !== row.coOrganiserId) return [];
  if (!["locked", "booking", "booked"].includes(row.status) || !row.decidedPitchId) return [];
  const [g] = await tx<{ n: number }[]>`
    select count(*)::int as n from public.plan_guests
     where plan_id = ${row.id} and join_approved and state <> 'out' and not reachable`;
  const people = g?.n ?? 0;
  if (people === 0) return [];
  const [latest] = await tx<{ what: string }[]>`
    select what from public.plan_changes
     where plan_id = ${row.id} and what = any(${["lock", "place", "time", "date"]}::text[])
     order by created_at desc, id desc limit 1`;
  const table = tableTimeOf(row);
  const zone = row.timeZone ?? "Africa/Nairobi";
  const place = loop.pitchName.get(row.decidedPitchId) ?? null;
  const when = whenWords(table, zone);
  const linkPath = row.linkCode ? `/p/${row.linkCode}` : null;
  const decided: PostLineKind = latest && latest.what !== "lock" ? "change" : "lock";
  const out: PostLineRow[] = [{ kind: decided, line: postLineText(decided, place, when), linkPath, people }];
  if (table > loop.state.now) out.push({ kind: "reminder", line: postLineText("reminder", place, when), linkPath, people });
  return out;
}
