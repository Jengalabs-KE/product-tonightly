-- B08 schema v1, part 14: function and table rights, last word.
-- The service key (API, worker, discovery writer) may call only the jobs below. Internal helpers
-- (triggers, sweep_step, make_audit, add_history, trim_audit, contact key) stay with the owner, so
-- a leaked service key cannot run SQL as the owner or switch an audit trigger off.

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

-- Policy helpers: yes/no answers used inside policies and views.
grant execute on function private.actor(), private.caller_role(), private.is_staff(text[]),
  private.is_blocked_between(uuid, uuid), private.flag_on(text, uuid), private.flag_on_country(text, char),
  private.place_is_live(uuid), private.source_readable(uuid), private.is_venue_staff(uuid, text[]),
  private.review_text_on(uuid, char), private.event_is_live(uuid), private.is_crew_member(uuid),
  private.is_plan_member(uuid), private.is_plan_host(uuid), private.is_plan_organiser(uuid),
  private.plan_setting(uuid, text), private.has_accepted_rsvp(uuid), private.audience_allows(uuid, text),
  private.take_visible(uuid), private.booking_plan(uuid), private.shares_group(uuid)
  to anon, authenticated, service_role;

-- Jobs for the service key.
grant execute on function
  private.config_value(text, uuid),
  private.recompute_place_fields(uuid, text[], boolean),
  private.purge_source(uuid, uuid),
  private.delete_switched_off_excerpts(),
  private.retention_sweep(),
  private.ensure_events_raw_partitions(integer),
  private.optout_violations(),
  private.user_columns(),
  private.export_user_data(uuid),
  private.delete_account(uuid, boolean),
  private.approval_hash(jsonb),
  private.use_approval(uuid, uuid, text, text, uuid, jsonb),
  private.claim_payment_intent(uuid, uuid, uuid, jsonb),
  private.claim_refund_send(uuid),
  private.release_refund_claim(uuid, uuid, text),
  private.verify_chain(text),
  private.audit_checkpoint(),
  private.chain_contains(text, bigint, text, timestamptz),
  private.decrypt_contact(bytea),
  private.contact_hash(text),
  private.delete_waitlist_contact(text),
  private.log(text, text, text, jsonb)
  to service_role;

-- Append-only proof in the discovery store: the service key may add, never change or remove.
revoke update, delete, truncate, trigger, references on public.discovery_history, public.discovery_takedowns from service_role;
revoke update, truncate, trigger, references on public.discovery_rechecks from service_role;

-- Refunds: the payer sees amount, reason, state and dates, not provider references.
revoke select on public.refunds from authenticated;
grant select (id, intent_id, amount_minor, percent, reason, state, who_acts, due_by, limit_by, sent_at, confirmed_at,
  failed_at, created_at, updated_at) on public.refunds to authenticated;
