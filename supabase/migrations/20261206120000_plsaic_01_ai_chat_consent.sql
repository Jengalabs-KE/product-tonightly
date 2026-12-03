-- Store readiness (plsaic): a consent before the first request to Tilly (docs/legal/07, C-AI).
-- Apple 5.1.2(i): say that the person's words go to a third-party AI provider, and ask first.
-- The consents table already holds proof of each answer; this only allows one more type.
-- Nothing else changes: rows stay append-only, and the newest row for a type is the answer.
alter table public.consents drop constraint consents_type_check;
alter table public.consents add constraint consents_type_check
  check (type in ('location', 'contacts', 'microphone', 'notifications', 'sensitive_profile',
                  'personalisation', 'marketing', 'whatsapp_reminders', 'ai_chat'));
