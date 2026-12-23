# pwfix-takedowns

Status: finished

Ran as: the model named in the brief, effort medium. Branch `claude/pwfix-takedowns-mnln5t`, from `origin/main` at `43482c62a`.
Next: a check by a session that did not write this.

## Founder said
Nothing typed in this session.

## What changed
- **B2:** privacy fault, details held back. Found: yes, one that fits, seen on two listings and in the production build, and fixed. The report does not say which fault it means, so the orchestrator must compare this branch with the held-back details.
- **M1:** nothing is chosen for the person on the decision form. Remove needs a choice, a reason and a yes to a question. The console, the API and the database all refuse a removal without a reason.
- **M2:** untick the wrong listing, tick the right one, save. The wrong one is shown again as it was, the right one is hidden, and the request stays open with its clock. The page says what happened.
  - It stays hidden if it was hidden before the request, was merged away, or another open request covers it.
  - On a legal notice, a platform or whole-source request, or an escalated one, only the founder can do this.
  - A listing that was already removed cannot be taken off the request.
  - Records merged into one are ticked and unticked together.
- **Also:** a listing that was not published yet used to be published when a request was rejected or corrected. It now goes back to waiting.
- **Database step:** `20261224080000_pwfix_takedowns_01_swap.sql`, safe to run twice (tested). Put it in before the API and the console. The web app must go out too: part of B2 is there.
- Scripts and drills that remove a listing now give a reason, because the database asks for one.

## Tests
Failed first, on the code before the change:
- `apps/admin/test/db/takedowns.test.ts`: 10 of 10 failed. `apps/web/test/listing-reads.test.ts`: `Tests  6 failed (6)`.
- `apps/admin/test/unit/takedowns.test.tsx`: the file could not load, because the new form was not there.

After:
- Console, database (all): `Test Files  10 passed (10)`, `Tests  252 passed (252)`
- Console, unit: `Test Files  19 passed (19)`, `Tests  202 passed (202)`
- Console, claims: `Test Files  2 passed (2)`, `Tests  58 passed (58)`
- API, `test/admin` and the takedown, album and privacy contracts: `Test Files  7 passed (7)`, `Tests  150 passed (150)`
- Web, place, event and thing-to-do pages and neighbours: `Test Files  10 passed (10)`, `Tests  208 passed (208)`
- Database, 14 files in `supabase/tests` that touch takedowns or reading rights: 2,883 ok, 0 not ok
- Browser, takedown flows 5 and 5b (new): `2 passed (22.3s)`
- Takedown drill (`infra/jobs/drill`), on a fresh database: `1 failed, 161 passed`. The failure is not from this branch: `private.source_switched_off_places`, already on main, is missing from the drill's list of tables.
- Type checks of console, API and web: clean. Lint of the changed files: clean. The web app builds.

## Done when
- B2 fixed: yes, for the fault found; to be compared with the held-back details.
- M1, no final removal without choosing it and confirming, with a reason: yes.
- M2, a wrong listing can be swapped and the request stays open: yes.
- A test that failed first for each: yes.
- Database step numbered from 20261224080000, safe to run twice: yes.

## Known limits and what is left
- Social counts of a listing that was hidden by mistake are deleted at the hide. They come back with the next data run, not with the swap.
- If two open requests cover a listing and both are later rejected, it can stay hidden until staff show it. It was so before.
- `scripts/takedown-drill-staging/*.sql` were changed (a reason added) and not run: they are for staging.
- The drill's list of tables needs `private.source_switched_off_places`. Not touched here.
- Not run: the full suite, per the brief. M3 and the minors of the report are not in this task.
