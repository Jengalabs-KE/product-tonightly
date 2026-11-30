# privacy (owned by B37)

Empty on purpose. B37 puts the data-rights endpoints here: export (`private.export_user_data`), deletion within 14 days (set `users.deleted_at`; the nightly `system.retention_sweep` job deletes due accounts), correction and consent withdrawal.

- Ending sessions on deletion: call `endSessions(tx, { userId }, 'account')` from `modules/auth/sessions.ts`.
- Consents are recorded by `POST /me/consents` (B09); withdrawal of `sensitive_profile` and `location` already clears data at once.
