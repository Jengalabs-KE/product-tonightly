-- B08 schema v1, part 16 (final review, fix 2): no per-member data in columns the whole Plan reads.
-- plan/02 keeps private needs and raw votes in their own tables ("privacy by structure"). But the
-- worker writes the Huddle engine's result into plan_results.score_parts ("JSON from the engine"),
-- and the engine's full result carries each member's vote, budget fit and travel time
-- (PlaceScore.members) and who failed a hard limit (Constraint.memberIds, "server only"). Every
-- Plan member can read plan_results and pitches.hard_limit_flags, so storing the full result there
-- would leak votes (even with anonymous voting) and private needs to the group.
-- The database now refuses, in those member-readable columns:
--   * any key that names members (members, memberId, memberIds, member_id, user_id, voters ...);
--   * any Plan member's ID, under any key.
-- The worker stores group-level parts only (ScoreParts, vote totals, publicText). Per-member
-- detail, if it must be kept, belongs in a table members cannot read.

create or replace function private.no_member_data() returns trigger
language plpgsql set search_path = '' as $$
declare
  docs jsonb;
begin
  if tg_table_name = 'plan_results' then
    docs := jsonb_build_array(new.score_parts, new.reasons);
  else
    docs := jsonb_build_array(new.hard_limit_flags);
  end if;
  if jsonb_path_exists(docs, '$.** ? (@.type() == "object").keyvalue() ? (@.key like_regex "^(members?|member_?ids?|user_?ids?|voters?)$" flag "i")') then
    raise exception '% holds per-member data: store group-level values only (members can read this column)', tg_table_name
      using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.plan_members m
             where m.plan_id = new.plan_id and position(m.user_id::text in docs::text) > 0) then
    raise exception '% names a Plan member: members can read this column', tg_table_name
      using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger plan_results_no_member_data before insert or update of score_parts, reasons, plan_id on public.plan_results
  for each row execute function private.no_member_data();
create trigger pitches_no_member_data before insert or update of hard_limit_flags, plan_id on public.pitches
  for each row execute function private.no_member_data();

comment on column public.plan_results.score_parts is
  'Group-level score parts per pitch (the engine''s ScoreParts and vote totals). Never PlaceScore.members or Constraint.memberIds: every Plan member reads this.';
comment on column public.pitches.hard_limit_flags is
  'Hard-limit flags as public text and kind only. Never whose limit it is: every Plan member reads this.';
