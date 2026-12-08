-- Store readiness (8 Dec 2026): a consent type for Tilly, the AI helper (docs/legal/07 C-AI).
-- Apple 5.1.2(i): name the outside AI service and ask before the first question is sent.
alter table public.consents drop constraint consents_type_check;
alter table public.consents add constraint consents_type_check
  check (type in ('location', 'contacts', 'microphone', 'notifications', 'sensitive_profile',
                  'personalisation', 'marketing', 'whatsapp_reminders', 'ai_assistant'));
