-- B08 schema v1, part 20 (final review, fix 6): payments.
--   * Refunds on one payment could add up to more than was paid. services/payments (B23) checks
--     "what is left" before raising a refund, which is safe in its in-memory store where nothing
--     waits. With a real database two requests at once both read the same "left" and both insert.
--     Now the database holds the rule: the payment's row is locked while a refund is added or
--     changed, and refunds that have not failed may never add up to more than the amount paid.
--   * payment_intents.approval_id was NOT NULL, but an intent is prepared before the payer taps
--     (B23: prepare, tap, start), so every intent needed a made-up approval ID. It is now empty
--     until the claim, and an intent can only leave `created` (except to expire or be cancelled)
--     with an approval on it.
--   * claim_payment_intent raised a unique-violation error when the same payer already had an open
--     prompt for the same booking (D5). The README promises "no row back": it now returns no row.
--     It also no longer treats any plain error raised inside it as a refused tap.

create or replace function private.refund_within_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  paid bigint;
  others bigint;
begin
  if new.state = 'failed' then
    return new;
  end if;
  -- Lock the payment: refunds for one payment are added one at a time.
  select amount_minor into paid from public.payment_intents where id = new.intent_id for no key update;
  select coalesce(sum(amount_minor), 0) into others from public.refunds
   where intent_id = new.intent_id and state <> 'failed' and id <> new.id;
  if others + new.amount_minor > paid then
    raise exception 'refunds on payment % would add up to % of % paid', new.intent_id, others + new.amount_minor, paid
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger refunds_within_payment before insert or update of amount_minor, state, intent_id on public.refunds
  for each row execute function private.refund_within_payment();

alter table public.payment_intents alter column approval_id drop not null;
alter table public.payment_intents add constraint payment_intents_tap_needed
  check (approval_id is not null or state in ('created', 'timed_out', 'cancelled'));
comment on column public.payment_intents.approval_id is
  'The payer''s tap (D3). Empty while the pay sheet is only prepared; set by private.claim_payment_intent in the same step that spends the tap.';

create or replace function private.claim_payment_intent(p_intent uuid, p_approval uuid, p_payer uuid, p_details jsonb)
returns setof public.payment_intents language plpgsql security definer set search_path = '' as $$
declare
  r public.payment_intents;
begin
  begin
    update public.payment_intents set state = 'prompt_sent', prompt_sent_at = now(), approval_id = p_approval
     where id = p_intent and payer_id = p_payer and state = 'created'
    returning * into r;
    if not found then
      return;
    end if;
    if not private.use_approval(p_approval, p_payer, 'payment_start', 'payment_intents', p_intent, p_details) then
      raise exception 'approval refused' using errcode = 'TN001';
    end if;
  exception
    when sqlstate 'TN001' then
      return;            -- the claim is undone with the block; nothing was spent
    when unique_violation then
      return;            -- this payer already has an open prompt for this target (D5); the tap stays unspent
  end;
  return next r;
end $$;
