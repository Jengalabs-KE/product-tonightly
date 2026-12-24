-- pwfix-staffadd: two faults the console walk found.
--
-- B3. The founder could not add a new staff member: a role needs an account, the console makes none at sign-in
--     (on purpose), and an account made in the app has no email. private.admin_staff_add makes the account from a
--     work email and gives the role in one step. Only the founder may call it. It gives no way in by itself: the
--     person still signs in with the one-time code sent to that inbox (and the second factor, where it is on).
-- M4. Ops could not see who did what in the activity log, because ops may read only their own staff row.
--     public.admin_staff_names gives ops and the founder the ID and first name of people who are, or were, staff.
--     Nothing else about them, and nobody who was never staff.
-- Safe to run again.

create or replace function private.admin_staff_add(p_actor uuid, p_email text, p_first_name text, p_role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['founder']);
  v_email text := lower(btrim(p_email));
  v_name text := btrim(p_first_name);
  a record;
  u public.users;
  v_id uuid;
begin
  if p_role is null or p_role not in ('curator', 'moderator', 'ops', 'founder') then
    raise exception 'unknown role' using errcode = '22023';
  end if;
  -- The same rule as the sign-in form, so an address taken here can be used there.
  if v_email is null or length(v_email) > 200
     or v_email !~ '^(?!\.)(?!.*\.\.)[a-z0-9_''+.-]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$' then
    raise exception 'enter a work email' using errcode = '22023';
  end if;
  if v_name is null or length(v_name) not between 1 and 40 then
    raise exception 'enter a first name (40 characters at most)' using errcode = '22023';
  end if;
  -- One at a time for an address.
  perform pg_advisory_xact_lock(hashtextextended('staff_add:' || v_email, 0));

  select x.id, x.email_confirmed_at into a from auth.users x
   where lower(x.email) = v_email and not x.is_sso_user for update;
  if found then
    select * into u from public.users where id = a.id for update;
    if not found then
      -- Someone asked the sign-in service for an account with this address; it was never a Plansy account and holds
      -- nothing. It goes, with any password or session set on it, so no one keeps a way in made before today.
      delete from auth.users where id = a.id;
    elsif u.kind <> 'member' or u.status <> 'active' or u.deleted_at is not null or a.email_confirmed_at is null then
      raise exception 'the account with that email is suspended or closed' using errcode = '55000';
    elsif exists (select 1 from public.staff_roles where user_id = u.id and role = p_role) then
      raise exception 'they already have that role' using errcode = '55000';
    else
      v_id := u.id;
      -- Coming back to staff: the inbox is the only way in again, whoever held the address before.
      if not exists (select 1 from public.staff_roles where user_id = u.id) then
        update auth.users set encrypted_password = '', updated_at = now() where id = u.id;
        delete from auth.sessions where user_id = u.id;
        delete from auth.identities where user_id = u.id and provider <> 'email';
      end if;
    end if;
  end if;

  if v_id is null then
    v_id := gen_random_uuid();
    -- Marked confirmed because sign-in sends codes to confirmed addresses only. There is no password.
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data,
                            raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token,
                            email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, '', now(),
            '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '');
    insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
    values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now());
    insert into public.users (id, kind, first_name) values (v_id, 'member', v_name);
  end if;

  insert into public.staff_roles (user_id, role, granted_by) values (v_id, p_role, p_actor);
  -- The address is not written in the log.
  perform private.admin_log('staff.add', 'staff_roles', v_id::text, v_role,
                            jsonb_build_object('role', p_role, 'new_account', u.id is null));
  return jsonb_build_object('user_id', v_id, 'role', p_role, 'new_account', u.id is null);
end $$;

revoke all on function private.admin_staff_add(uuid, text, text, text) from public, anon, authenticated, service_role;
grant execute on function private.admin_staff_add(uuid, text, text, text) to service_role;

-- Runs as its owner, so it checks the reader itself, like the other console views. Every role change is in the log,
-- so someone whose role was removed keeps their name on what they did.
create or replace view public.admin_staff_names with (security_barrier = true) as
  select u.id as user_id, u.first_name
    from public.users u
   where private.is_staff(array['ops', 'founder'])
     and (exists (select 1 from public.staff_roles s where s.user_id = u.id)
          or exists (select 1 from public.audit_log l
                      where l.target_table = 'staff_roles' and l.target_id = u.id::text and l.action = 'staff_role.insert'));
revoke all on public.admin_staff_names from public, anon, authenticated, service_role;
grant select on public.admin_staff_names to authenticated;
