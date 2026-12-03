Check: 1
Fixed: 1
Still open: 0
1. [fixed] r1 major 1 services/notify/src/templates.ts:166 `night_home_safe` now links to `planUrl(c.plan, "/directions")`. `directions` is in the phone's `PLAN_SECTIONS` (apps/mobile/src/shell/links.ts:11) and the route exists (`apps/mobile/app/plan/[planId]/directions.tsx`), so `readTap` (links.ts:62, used by shell/notifications.ts:39) and the in-app inbox (`features/activity/index.tsx:40`) both get `/plan/<id>/directions`, which is the phone's night page. The new `services/notify/test/phone-link.test.ts` runs the real template URL through the phone's own `pathFromLink`, as the review asked. The two pinned tests are updated (`templates.test.ts:113`, `db/delivery.test.ts:64-66`), and a no-plan case falls back to `tonightly://tonight`. No other template or API code still links to `/night` (`git grep` on services and apps/api/src). The diff e5dd506f..9ebae309 touches only the template, three test files and the hand-over.

New findings (minor, for open items):
- m1 services/notify/test/phone-link.test.ts:11 It covers only `night_home_safe`. One loop over every template type through `pathFromLink` would catch the next link the phone cannot open.
- m2 (carried, named by fix1b) The web has no handling of `tonightly://plan/<id>/...` links, and its night page is `/night/<planId>`, not `/directions`. If a web inbox opens notification links, it must map this one. Notifications already queued with `/night` still open nothing on the phone.
Round 1 findings 2 to 9 were outside this fix and stay open (finding 2 is the unrun database tests below).

Tests: pass on the fix's own runs, not rerun here (Mac load over 40). From `.handover/plnight2-fix1b.md`: services/notify `npx vitest run` 6 files, 142 passed; apps/mobile `src/shell/__tests__/phone-links.test.ts` 10 passed; `tsc` and `eslint` for notify and mobile pass.
`services/notify/test/db/delivery.test.ts`: pending (server DB). Also still unrun from round 1 finding 2: `apps/api` `test/contract/night-homesafe.test.ts`, `wiring2.test.ts`, `test/parties/privacy.test.ts`.
Checked commit: 9ebae309 (fix diff e5dd506f..9ebae309)
