Status: finished
Model and effort I ran as: Sonnet 5.5, low
What I did: The "Home safe" notification now links to the plan's night page (`/directions`). Added a test that runs the
real template URL through the phone's `pathFromLink` (it failed before the fix).
Files changed: services/notify/src/templates.ts, services/notify/test/templates.test.ts,
services/notify/test/phone-link.test.ts (new), services/notify/test/db/delivery.test.ts
Wiring files touched: none
Tests run and result:
- services/notify `npx vitest run`: 6 files, 142 tests passed (phone-link.test.ts run again after a type fix: 1 passed)
- apps/mobile `npx vitest run src/shell/__tests__/phone-links.test.ts`: 1 file, 10 tests passed
- `tsc` for notify and mobile (both configs): pass
- `eslint` for notify and mobile: pass (notify src and root checked before the type fix, test folder after)
- DB tests pending (server): services/notify `pnpm test:db` (delivery.test.ts is updated, NOT RUN)
Self-check against the brief:
- Template renders `/directions`: templates.test.ts "a friend got home safe"
- Phone gives `/plan/<id>/directions`: services/notify/test/phone-link.test.ts
- No plan falls back to `tonightly://tonight`: new case in templates.test.ts
- `home_safe` still links to `/home-safe`: that test is unchanged and passes
- No notification link expects `/night`: `git grep '}/night`\|/night"' services/notify` shows nothing
- Database test expects the new URL: updated, not run
- README does not name the link, so it is unchanged
Known limits: the link test sits in services/notify and imports apps/mobile/src/shell/links.ts by relative path.
What is left or risky:
- Web: I found no web or phone inbox screen on this branch that opens notification links, and no web handling of
  `tonightly://` links for a plan. The web night page is `/night/<planId>`, not `/directions`. Any web inbox must map it.
- Notifications already queued or delivered with `/night` still open nothing.
- Review findings 2 to 9 are not part of this fix.

## Founder said
nothing
