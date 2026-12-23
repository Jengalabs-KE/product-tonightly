-- pwfix-claims: the claims page can say whether a code came back, and a decision can record that staff
-- checked a claim another way. Safe to run again.

-- 1. A yes or no for each code claim. Never the code, its hash or the number. The roles that decide claims only.
create or replace view public.admin_claim_codes with (security_barrier = true) as
  select c.id as claim_id, c.status,
         exists (select 1 from public.whatsapp_claim_codes k
                  where k.claim_id = c.id and k.purpose = 'claim' and k.used_at is not null) as code_came_back
    from public.venue_claims c
   where c.method = 'code' and private.is_staff(array['curator', 'ops', 'founder']);

revoke all on public.admin_claim_codes from public, anon, authenticated;
grant select on public.admin_claim_codes to authenticated;
comment on view public.admin_claim_codes is
  'pwfix-claims: for each code claim, whether the code came back from the listed number. Yes or no only. Staff who decide claims.';

-- 2. The decision, as in b21 step 4, with one more input. The old form is dropped, so that a call without the
--    new input reaches this function too (the input is then false).
drop function if exists private.admin_claim_decide(uuid, uuid, text, uuid, text);

create or replace function private.admin_claim_decide(p_actor uuid, p_claim uuid, p_decision text,
                                           p_place uuid default null, p_reason text default null,
                                           p_checked_another_way boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  c public.venue_claims;
  place uuid;
  reason text;
  needs_check boolean := false;
begin
  if p_decision not in ('verify', 'reject') then
    raise exception 'unknown decision' using errcode = '22023';
  end if;
  select * into c from public.venue_claims where id = p_claim for update;
  if not found then
    raise exception 'claim not found' using errcode = 'P0002';
  end if;
  if c.status <> 'pending' then
    raise exception 'this claim is already %', c.status using errcode = '55000';
  end if;
  if p_decision = 'reject' then
    reason := private.admin_need_reason(p_reason);
    update public.venue_claims set status = 'rejected', ended_at = now() where id = p_claim;
  else
    needs_check := c.method = 'code' and not exists (
      select 1 from public.whatsapp_claim_codes k where k.claim_id = c.id and k.purpose = 'claim' and k.used_at is not null);
    needs_check := coalesce(needs_check, false);
    if needs_check and p_checked_another_way is not true then
      raise exception 'the code has not come back from the listed number; check the claim another way, tick the box and give a reason' using errcode = '55000';
    end if;
    place := coalesce(c.place_id, p_place);
    if place is null then
      raise exception 'pick the place this claim is for' using errcode = '22023';
    end if;
    if c.place_id is not null and p_place is not null and p_place <> c.place_id then
      raise exception 'this claim is for another place' using errcode = '22023';
    end if;
    perform 1 from public.places where id = place for update;
    if not found then
      raise exception 'place not found' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.places where id = place and claimed_by is not null and claimed_by is distinct from c.user_id)
       or exists (select 1 from public.venue_claims where place_id = place and status = 'verified' and id <> p_claim) then
      raise exception 'this place already has a verified claim; end that one first' using errcode = '55000';
    end if;
    update public.venue_claims set status = 'verified', verified_at = now(), place_id = place where id = p_claim;
    if c.user_id is not null then
      insert into public.venue_staff (place_id, user_id, role)
      values (place, c.user_id, case when c.role = 'manager' then 'manager' else 'owner' end)
      on conflict (place_id, user_id) do nothing;
      update public.places set claimed_by = c.user_id where id = place;
    end if;
    reason := case when needs_check then private.admin_need_reason(p_reason) else p_reason end;
  end if;
  perform private.admin_log('claim.' || p_decision, 'venue_claims', p_claim::text, v_role,
    jsonb_strip_nulls(jsonb_build_object('place_id', coalesce(c.place_id, p_place), 'channel', c.channel,
                                         'method', c.method, 'reason', reason,
                                         'checked_another_way', case when needs_check then true end)));
  return jsonb_build_object('id', p_claim, 'status', case p_decision when 'verify' then 'verified' else 'rejected' end);
end $$;

revoke execute on function private.admin_claim_decide(uuid, uuid, text, uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function private.admin_claim_decide(uuid, uuid, text, uuid, text, boolean) to service_role;
