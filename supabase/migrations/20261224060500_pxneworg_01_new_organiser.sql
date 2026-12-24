-- pxneworg (DECISIONS #59): when the organiser deletes their account the next organiser takes over at once.
-- The API and its worker do that (apps/api/src/modules/plans/organiser-gone.ts). This has the change they log,
-- and takes the deleted person's name out of what Plansy itself wrote in the plans they were in.
-- Safe to run again.

-- 1. The change on the card, which a guest's page also reads --------------------------------------------------
alter table public.plan_changes drop constraint if exists plan_changes_what_check;
alter table public.plan_changes add constraint plan_changes_what_check check (what in ('place', 'time', 'date',
  'head_count', 'lock', 'booking', 'co_organiser', 'mode', 'cancel', 'organiser'));

-- 2. The name in Plansy's own lines ------------------------------------------------------------------------------
-- The engine's lines say who decided: "Zuri picked Kito Grill.", "Plansy's pick, confirmed by Zuri."
-- (packages/huddle-engine/src/v2). Only the name in one of those sentences goes, never the same letters elsewhere.
create or replace function private.line_without_name(p_line text, p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  nm constant text := regexp_replace(p_name, '([\\^$.|?*+()\[\]{}])', '\\\1', 'g');
begin
  return regexp_replace(
    regexp_replace(p_line,
      '(^|[" ])' || nm || '(?=( picked | kept this place although | is asked to confirm\.| confirmed it\.| locked it on | picks\.|''s pick, ))',
      '\1A former member', 'g'),
    '(no pick from |confirmed by )' || nm || '(?=[,.])', '\1a former member', 'g');
end $$;

create or replace function private.user_leaves_plans() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  nm constant text := btrim(old.first_name);
  in_json text;
  plan_ids uuid[];
begin
  select coalesce(array_agg(distinct x.plan_id), '{}') into plan_ids from (
    select plan_id from public.plan_members where user_id = old.id
    union all select plan_id from public.plan_changes where by_user = old.id) x;

  if nm <> '' and cardinality(plan_ids) > 0 then
    in_json := substr(to_jsonb(nm)::text, 2, length(to_jsonb(nm)::text) - 2);
    update public.plan_messages m set body = private.line_without_name(m.body, nm), updated_at = now()
     where m.plan_id = any (plan_ids) and m.author_kind = 'system' and m.body is distinct from private.line_without_name(m.body, nm);
    update public.plan_results r
       set score_parts = private.line_without_name(r.score_parts::text, in_json)::jsonb,
           reasons = private.line_without_name(r.reasons::text, in_json)::jsonb,
           why = private.line_without_name(r.why::text, in_json)::jsonb, updated_at = now()
     where r.plan_id = any (plan_ids)
       and concat(r.score_parts, r.reasons, r.why) is distinct from
           concat(private.line_without_name(r.score_parts::text, in_json), private.line_without_name(r.reasons::text, in_json),
                  private.line_without_name(r.why::text, in_json));
    -- What friends were sent and still have in Activity ("Zuri started a plan for dinner").
    update public.notifications n
       set content = jsonb_set(n.content, '{body}', to_jsonb(
             case n.type when 'plan_invite' then 'A friend' else 'A former member' end || substr(n.content ->> 'body', length(nm) + 1))),
           updated_at = now()
     where n.user_id in (select user_id from public.plan_members where plan_id = any (plan_ids) and user_id <> old.id)
       and n.type in ('plan_invite', 'plan_reopened', 'plan_restored', 'plan_helper_request')
       and n.payload ->> 'planId' = any (plan_ids::text[])
       and starts_with(n.content ->> 'body', nm || ' ');
  end if;

  -- private.delete_account has just cleared the name on every table this person asked for, and the booking
  -- agent's copy of it. Two kinds were already under the new organiser's name, which goes back: a request the
  -- venue has not had, and a table the new organiser told the venue about.
  update public.bookings b
     set table_name = o.first_name, updated_at = now(),
         agent_memory = case when b.agent_memory is null then null
                             else jsonb_set(b.agent_memory, '{details,tableName}', to_jsonb(o.first_name)) end
    from public.plans p, public.users o
   where b.requested_by = old.id and b.table_name is null and p.id = b.plan_id and o.id = p.organiser_id and o.id <> old.id
     and not exists (select 1 from public.booking_handoffs h where h.booking_id = b.id and h.name_change_due)
     and (exists (select 1 from public.booking_handoffs h where h.booking_id = b.id)
          or (b.agent_memory is not null and b.state in ('draft', 'approved', 'send_failed')));
  return old;
end $$;
drop trigger if exists users_leave_plans on public.users;
create trigger users_leave_plans before delete on public.users
  for each row execute function private.user_leaves_plans();

revoke execute on function private.line_without_name(text, text), private.user_leaves_plans() from public, anon, authenticated;
