/**
 * "I decide" (plan/25), in your own words: a guest types one short suggestion and the organiser reads
 * it. Nothing here, or anywhere else, reads the text to change a plan. The organiser changes the plan
 * themselves, by the ordinary time or place change.
 *
 * The words are in `plan_guest_words`, not in the plan's settings, which others on the plan can read.
 * This file is the only one that reads or writes them, apart from the nightly deletion and the desk's
 * copy of a reported one. Never log them, and never pass them to a model, a venue or a message.
 */
import { GUEST_WORDS_ALL_GUESTS, GUEST_WORDS_MAX, GUEST_WORDS_PER_PLAN, tidyWords, wordCount, type GuestIDecide, type IDecideWords } from "@tonightly/contracts";
import type { Tx } from "../../lib/db";
import { ApiError, bad, notFound } from "../../lib/errors";
import { handler, type Handlers } from "../../lib/http";
import { categoryOf, dueTimes } from "../takes/shared";
import { lockPlanRow } from "./engine";
import { iDecideOver, isIDecide, readIDecide, type IDecideRow } from "./i-decide-state";
import { requireOrganiser } from "./read";

/** As for the other suggestions: never more waiting than a full plan could hold. */
const MAX_WAITING = 40;

/** What this guest typed, for their own "What Plansy keeps about you" page. */
export const typedBy = async (tx: Tx, guestId: string): Promise<string | null> =>
  (await tx<{ text: string }[]>`select text from public.plan_guest_words where guest_id = ${guestId}`)[0]?.text ?? null;

/** The typed part of the guest card: this guest's own words, and whether the plan takes any. */
export async function guestWords(tx: Tx, planId: string, s: IDecideRow, guestId: string | null, switchOn: boolean): Promise<NonNullable<GuestIDecide["words"]>> {
  const [g] = guestId === null ? [] : await tx<{ typed: number; mine: string | null }[]>`
    select g.words_typed as typed, w.text as mine
      from public.plan_guests g left join public.plan_guest_words w on w.guest_id = g.id where g.id = ${guestId}`;
  const [all] = await tx<{ typed: number }[]>`select words_typed as typed from public.plan_guest_counts where plan_id = ${planId}`;
  const planLeft = Math.max(0, GUEST_WORDS_ALL_GUESTS - (all?.typed ?? 0));
  return {
    open: switchOn && s.facts.phase === "asking" && s.organiserId !== null && planLeft > 0,
    left: Math.min(planLeft, GUEST_WORDS_PER_PLAN - (g?.typed ?? 0)),
    mine: g?.mine ?? null,
  };
}

/** The caller holds the plan and guest rows and has checked the token, so two sent together are taken one by one. */
export async function sayWords(tx: Tx, planId: string, guestId: string, raw: string, switchOn: boolean): Promise<void> {
  const s = await readIDecide(tx, planId);
  if (!s) throw new ApiError(409, "conflict", "This plan takes no suggestions here.");
  if (!switchOn) throw new ApiError(409, "conflict", "You can't type a suggestion right now. The other ways to suggest still work.");
  if (s.facts.phase === "over" || s.facts.phase === "off") throw iDecideOver();
  if (s.facts.phase === "on") throw new ApiError(409, "plan_closed", "It's on, so suggestions are closed.");
  if (s.organiserId === null) throw new ApiError(409, "conflict", "This plan has no organiser now, so nobody would read it.");
  const text = tidyWords(raw);
  if (text === "") throw bad("Type something first.");
  if (wordCount(text) > GUEST_WORDS_MAX) throw bad(`Keep it to ${GUEST_WORDS_MAX} characters.`);
  const [same] = await tx`select 1 from public.plan_guest_words where guest_id = ${guestId} and text = ${text}`;
  if (same) return;
  const [others] = await tx<{ n: number }[]>`select count(*)::int as n from public.plan_guest_words where plan_id = ${planId} and guest_id <> ${guestId}`;
  if (others!.n >= MAX_WAITING) throw new ApiError(409, "conflict", "This plan has all the suggestions it can take.");
  const [counted] = await tx`update public.plan_guests set words_typed = words_typed + 1 where id = ${guestId} and words_typed < ${GUEST_WORDS_PER_PLAN} returning 1 as ok`;
  if (!counted) throw new ApiError(409, "conflict", `You have typed ${GUEST_WORDS_PER_PLAN} suggestions on this plan, and that is the most.`);
  // The plan's own count: a guest who deletes their data and joins again starts at none, the plan does not.
  const [room] = await tx`
    insert into public.plan_guest_counts as c (plan_id, words_typed) values (${planId}, 1)
    on conflict (plan_id) do update set words_typed = c.words_typed + 1 where c.words_typed < ${GUEST_WORDS_ALL_GUESTS} returning 1 as ok`;
  if (!room) throw new ApiError(409, "conflict", "This plan has taken all the typed suggestions it can. The other ways to suggest still work.");
  // One suggestion at a time: a new one replaces the last, typed or picked. A new id, so a report or a
  // hide on the old text never lands on the new one.
  await deleteWords(tx, guestId);
  await tx`insert into public.plan_guest_words (plan_id, guest_id, text) values (${planId}, ${guestId}, ${text})`;
  await tx`update public.plans set settings = jsonb_set(settings, '{i_decide,suggestions}',
             (select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements(coalesce(settings #> '{i_decide,suggestions}', '[]'::jsonb)) x
               where x ->> 'guest_id' is distinct from ${guestId}::text)) where id = ${planId}`;
}

/** Gone for good, at once. A copy the desk holds from a report is not touched. */
export async function deleteWords(tx: Tx, guestId: string): Promise<void> {
  await tx`delete from public.plan_guest_words where guest_id = ${guestId}`;
}

/** The organiser alone: a co-organiser and members get 403, anyone else 404. The plan row is locked for a change. */
async function asOrganiser(tx: Tx, planId: string, userId: string, change: boolean): Promise<void> {
  const row = await lockPlanRow(tx, planId, change);
  await requireOrganiser(tx, row, userId);
  if (!isIDecide(row)) throw notFound("No such Plan.");
}

async function list(tx: Tx, planId: string): Promise<{ words: IDecideWords[] }> {
  const words = await tx<IDecideWords[]>`
    select w.id, g.first_name as by, w.text, w.hidden_at is not null as hidden
      from public.plan_guest_words w join public.plan_guests g on g.id = w.guest_id
     where w.plan_id = ${planId} order by w.created_at, w.id`;
  return { words: [...words] };
}

const goneWords = () => notFound("That suggestion is gone.");

export const iDecideWordsHandlers: Handlers = {
  listIDecideWords: handler("listIDecideWords", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await asOrganiser(tx, params.planId, user.userId, false);
      return list(tx, params.planId);
    })),

  hideIDecideWords: handler("hideIDecideWords", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await asOrganiser(tx, params.planId, user.userId, true);
      const [w] = await tx`update public.plan_guest_words set hidden_at = ${body.hidden ? tx`coalesce(hidden_at, now())` : null}
                            where plan_id = ${params.planId} and id = ${params.wordsId} returning id`;
      if (!w) throw goneWords();
      return list(tx, params.planId);
    })),

  removeIDecideWords: handler("removeIDecideWords", ({ deps, user, params }) =>
    deps.db.service(user.userId, async (tx) => {
      await asOrganiser(tx, params.planId, user.userId, true);
      const [w] = await tx`delete from public.plan_guest_words where plan_id = ${params.planId} and id = ${params.wordsId} returning id`;
      if (!w) throw goneWords();
      return list(tx, params.planId);
    })),

  // The row moves: off the plan for everyone, and into a copy that only desk staff can read.
  reportIDecideWords: handler("reportIDecideWords", ({ deps, user, params, body }) =>
    deps.db.service(user.userId, async (tx) => {
      await asOrganiser(tx, params.planId, user.userId, true);
      const [w] = await tx<{ guestId: string; text: string; createdAt: Date }[]>`
        delete from public.plan_guest_words where plan_id = ${params.planId} and id = ${params.wordsId} returning guest_id, text, created_at`;
      if (!w) {
        // A second tap finds it reported already.
        const [done] = await tx`select 1 from public.reports where reporter_id = ${user.userId} and target_table = 'plan_guest_words' and target_id = ${params.wordsId}`;
        if (!done) throw goneWords();
        return list(tx, params.planId);
      }
      const category = categoryOf(body.reason);
      const { dueBy, firstLookBy } = await dueTimes(tx, category);
      const [r] = await tx<{ id: string }[]>`
        insert into public.reports (reporter_id, target_table, target_id, reason, category, source, due_by, first_look_by)
        values (${user.userId}, 'plan_guest_words', ${params.wordsId}, ${body.reason}, ${category}, 'user', ${dueBy}, ${firstLookBy}) returning id`;
      await tx`insert into public.plan_guest_word_reports (report_id, plan_id, guest_id, text, written_at)
               values (${r!.id}, ${params.planId}, ${w.guestId}, ${w.text}, ${w.createdAt})`;
      return list(tx, params.planId);
    })),
};
