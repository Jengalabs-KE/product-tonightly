-- services/notify hands WhatsApp messages to the WhatsApp worker (B22) instead of calling the
-- gateway itself: the gateway runs only in that worker. A row moves to `whatsapp_queued` in the
-- same transaction that queues the worker's `whatsapp.command` job (name `notify`); the worker
-- sends it with the gateway's durable send key and records the outcome (sent, queued again, or
-- failed). `claimed_at` holds the hand-over time: the row counts against the person's limits
-- while it waits, and the notifier's drain fails it if the worker never answers.

alter table public.notifications drop constraint notifications_state_check;
alter table public.notifications add constraint notifications_state_check
  check (state in ('queued', 'sending', 'whatsapp_queued', 'sent', 'delivered', 'opened', 'suppressed', 'failed'));

create index notifications_whatsapp_queued_idx on public.notifications (claimed_at) where state = 'whatsapp_queued';

comment on column public.notifications.state is
  'B24: queued, sending, whatsapp_queued (waiting for the WhatsApp worker), sent, delivered, opened, suppressed or failed.';
