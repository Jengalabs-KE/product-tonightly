# Hand-over: plg3n1 chkw (targeted check 2 of fixw)

Status: finished
Model: Opus 5.5 (claude-opus-5-5), effort: high
Branch: claude/plg3n1-chkw-a1-ti0esx
Base: origin/oracle/plg3n1 at 4e65561 (merge of fixw bb288b20)

## Result

Report: `.review/plg3n1-c2.md`. Check 2, fixed 1, still open 0, tests pass.

- A home-safe notice (`night_home_safe`) can no longer reach WhatsApp, first or as fallback. With `whatsapp: "never"`, `policy.ts` never sets `canWhatsApp`, and delivery only goes to WhatsApp on a decision that says so. No config, user setting or other producer can turn it back on.
- Only the `night_home_safe` row changed in the catalogue.
- Putting `"day_of"` back (working tree only, restored) fails the new policy case, the config-catalogue case and two apps/api notify-templates cases.
- Notify unit run: 220/220 pass. apps/api notify-templates: 4/4 pass.
- Confirmed: there is no "api config-catalogue test" under apps/api; the walker is `apps/api/src/modules/whatsapp/test-offline/notify-templates.test.ts`.

No code changed. Only the report and this hand-over are committed.

Note for the next session: a local `oracle/plg3n1` branch in a fresh clone may be stale; diff against `origin/oracle/plg3n1`.

## Founder said

Nothing during this session.
