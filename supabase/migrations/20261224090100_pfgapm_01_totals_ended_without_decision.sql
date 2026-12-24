-- GD-10 (DECISIONS #38): a plan cancelled or expired with no decision is not "decided", so it gives
-- no counts to someone who never voted, the same as while the vote is open.

-- The totals view members read through the data API. Same columns and body as
-- 20261222160000; the last condition now asks for a decision, not for a closed vote.
create or replace view public.plan_vote_totals with (security_barrier = true) as
  select p.plan_id, p.id as pitch_id,
         count(v.*) filter (where v.value = 'love')  as love,
         count(v.*) filter (where v.value = 'in')    as in_count,
         count(v.*) filter (where v.value = 'maybe') as maybe,
         count(v.*) filter (where v.value = 'pass')  as pass,
         count(v.*)                                  as total
  from public.pitches p
  left join public.votes v on v.pitch_id = p.id
  where p.status = 'active' and private.is_plan_member(p.plan_id)
    and (not private.plan_votes_hidden(p.plan_id) or private.is_plan_organiser(p.plan_id))
    and (exists (select 1 from public.plans pl
                  where pl.id = p.plan_id and pl.status in ('locked', 'booking', 'booked', 'happened'))
         or exists (select 1 from public.votes mine where mine.plan_id = p.plan_id and mine.user_id = auth.uid()))
  group by p.plan_id, p.id;

-- One message reaches every member on the plan's topic, voted or not, so until the plan is decided it
-- carries no counts. It says only that the totals moved (and "hidden" when the organiser hid them);
-- each app then asks the API, which answers for that person.
create or replace function private.broadcast_plan(p uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p is null then
    return;
  end if;
  if p_event = 'totals' then
    if private.plan_votes_hidden(p) then
      perform realtime.send(jsonb_build_object('planId', p, 'hidden', true), 'totals', 'plan:' || p::text, true);
    elsif not exists (select 1 from public.plans where id = p and status in ('locked', 'booking', 'booked', 'happened')) then
      perform realtime.send(jsonb_build_object('planId', p), 'totals', 'plan:' || p::text, true);
    else
      perform realtime.send(private.plan_totals_payload(p), 'totals', 'plan:' || p::text, true);
    end if;
  else
    perform realtime.send(
      (select jsonb_build_object('planId', id, 'status', status, 'version', state_version)
         from public.plans where id = p),
      p_event, 'plan:' || p::text, true);
  end if;
end $$;
