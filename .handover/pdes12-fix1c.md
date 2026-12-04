Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), medium
What I did: Renamed the console's `field` class to `admin-field` in the CSS, all 19 files that use it, and the polish test.
Checked the console's CSS classes against main's kit (`origin/main` v2.css): no clash. Could not take the screenshots: no Docker here.
Major 1: fixed. Major 2: STILL OPEN (no Docker in this container)
Files changed: apps/admin/app/globals.css; apps/admin/test/unit/polish.test.tsx; className in 17 console pages (activity, agents, bookings, claims, collections/[id], cost, events, events/[id], events/series, moderation, places, places/[id], queue, sources, staff, takedowns/[id]), sign-in/SignInForm.tsx, sign-in/two-factor/TwoFactorForm.tsx, src/components/QueueBench.tsx; .handover/pdes12-fix1c.md
Wiring files touched: none (apps/admin/app and src only for the class name)
Tests run and result:
- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: pass. `pnpm --filter @tonightly/ui-web build`: pass.
- `pnpm --filter @tonightly/admin test`: pass, "Test Files 3 passed (3), Tests 41 passed (41)".
- `vitest run -c test/collections/vitest.config.ts --project unit`: pass, "Test Files 3 passed (3), Tests 33 passed (33)".
- `pnpm --filter @tonightly/admin typecheck`: pass. `pnpm --filter @tonightly/admin lint`: pass.
- Not run: `e2e` and `shots` (no Docker).
- Step 3 comparison, console `globals.css` against top-level `.p2 .<name>` rules: against this branch's kit `[]`; against `origin/main`'s v2.css `[]`. Main's kit does have 8 `.p2 .field` rules, so the old name would have clashed.
Self-check against the brief:
- No console element uses the bare class `field`: `git grep -nE 'className=.*[" ]field[" ]|\.field\b' -- apps/admin` now lists only data properties (`v.field`, `s.field`, `w.field` in queue code and db tests), no class. Met.
- Kit-clash check returns `[]` against this branch's kit and main's kit: met (test passes; Step 3 output above).
- "Mine" control and toolbar rules apply under the new name: met (polish test updated to `admin-field check` and the `.inline-form .admin-field.check` rules, passes).
- Sign-in, queue filter and edit forms keep their styles: met. Every old `.field` selector (6 rules) has an `admin-field` one; not seen in screenshots.
- Major 2: reported as still open, in those words. See below.
- Hand-over says `Status: finished` and is pushed: yes.
Known limits: styles were checked by tests only, not seen in a browser. The console's `.admin-field` rules were not tested against main's kit CSS in a rendered page.
What is left or risky:
- Major 2 is STILL OPEN. `docker ps` printed: `failed to connect to the docker API at unix:///var/run/docker.sock; check if the path is correct and if the daemon is running: dial unix /var/run/docker.sock: connect: no such file or directory`. So there is no database stack, no preview on 5186, and no JPEGs in `docs/design/fix-2026-12-04/pdes12/`. I made no screenshots and drew none.
- Commands to run where Docker works (see `apps/admin/README.md` for the database stack and seed steps): start the local database stack and seed made-up demo rows, then `pnpm --filter @tonightly/ui-web build`, `pnpm --filter @tonightly/admin e2e`, `pnpm --filter @tonightly/admin shots`. Look at every picture (Today with three cards and "All clear", queue filter on one line at 1440 and a clean wrap at 1280, no violet in dark, selected nav, 48/56 rows, capsule buttons). Commit the JPEGs under 150 KB each to `docs/design/fix-2026-12-04/pdes12/`, ideally on a checkout that has main merged so the shots show main's kit.
- Minors and lows of the report are left as they were.

## Founder said
nothing
