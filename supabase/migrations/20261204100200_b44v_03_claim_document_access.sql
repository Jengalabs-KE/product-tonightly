-- b44v fixe: staff can open the documents a venue uploaded to prove a claim (review round 3, major 2).
-- The console's server (service key) checks the right and writes the audit row here, then signs a short-lived link with the
-- service key on its server. The path must be one the claim itself lists, so no other file in the
-- private bucket venue-claims can be reached through this door.

create or replace function public.staff_claim_document_open(p_actor uuid, p_claim uuid, p_path text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_role text := private.admin_begin(p_actor, array['curator', 'ops', 'founder']);
  c public.venue_claims;
begin
  select * into c from public.venue_claims where id = p_claim;
  if not found then
    raise exception 'claim not found' using errcode = 'P0002';
  end if;
  if p_path is null or not (p_path = any (coalesce(c.evidence_paths, '{}'::text[]))) then
    raise exception 'that file is not part of this claim' using errcode = '22023';
  end if;
  perform private.admin_log('claim.document_open', 'venue_claims', p_claim::text, v_role,
    jsonb_build_object('path', p_path));
  return jsonb_build_object('bucket', 'venue-claims', 'path', p_path);
end $$;

-- Service key only (the console's server), never the browser's own token. The console passes the
-- staff member its session check found; admin_begin checks that person's role again here.
revoke all on function public.staff_claim_document_open(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.staff_claim_document_open(uuid, uuid, text) to service_role;
