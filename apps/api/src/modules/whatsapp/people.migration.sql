-- WG2 (free 1:1 Tilly): plans are kept in whatsapp_state as rows of kind 'peopleSession' (key = plan id,
-- value = the plan as JSON: who is in, what they picked, how many messages each got; hashes, never numbers,
-- never message text). One line to add to the table's check. Move this file into supabase/migrations
-- (it sits here because WG2 may touch only apps/api/src/modules/whatsapp). Safe to run twice.
alter table public.whatsapp_state drop constraint if exists whatsapp_state_kind_check;
alter table public.whatsapp_state add constraint whatsapp_state_kind_check
  check (kind in ('threadOut', 'planEnd', 'lastPlan', 'consentGone', 'pendingPoster', 'serviceMonth', 'alert',
                  'posterCount', 'media', 'approvalUse', 'peopleSession'));
