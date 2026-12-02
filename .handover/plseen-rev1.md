# Hand-over: plseen rev1 (review round 1)

Status: finished
Model and effort: Opus 5.5 (claude-opus-5-5), high
Branch reviewed: oracle/plseen at 08cd944, against main at c65455dd5 (`git diff c65455dd5...08cd944`)

## Result

Verdict: **fix needed**. 13 findings: 0 blockers, 1 major, 8 minors, 4 lows. The full list is in `.review/plseen-r1.md`.

- **Major:** Seen ignores takedowns. A friend's Take or visit at a place or event that was removed or hidden still shows in Seen, with the place's name and area. Seen reads places with the service key, which skips the "live listings only" rule that applies everywhere else. Attacks A1 to A3 proved it on a real database.
- **Minors:**
  - A party visit shows once its plan row is deleted.
  - A page can come back empty with more pages after it, and both apps then stop.
  - "Show more" fails with an error after page 49.
  - The invite wording promises "nights out show in Seen", but a link makes a one-way follow and visits default to mutual friends. The same goes for crew-mates' visits. Nilay should decide whether crew-mates or invite-link pairs count as friends for visits.
  - No age (18+) hard limits.
  - The routes are not mounted yet. The integrator still has 3 steps.
  - A test name mentions a guest, but the test has no guest case.
  - An invite link can't be taken back.

## Round 1 earned? (decision 144 (6))

- Done when, with a test per line: yes. The review brief lists the three Done-when lines, and the builder's hand-over names a test for each. The build brief itself is not in the repo, so its Rule lines could not be read (finding 12).
- The builder ran the full tests and lint and pasted the output: yes. API 198/198, Seen 18/18, mobile 410/410, web 139/139, typecheck and lint for all three.
- Self-check against the brief, with known limits: yes.

## Checks run here (cloud container, local Supabase Postgres in Docker)

- Seen API, own database `tonightly_seen`: `Test Files  2 passed (2)` / `Tests  18 passed (18)`.
- Full API: `pnpm --filter @tonightly/api test`: `Test Files  19 passed (19)` / `Tests  198 passed (198)`. API typecheck and lint pass.
- Mobile: `pnpm --filter @tonightly/mobile test`: `Test Files  23 passed (23)` / `Tests  410 passed (410)` (Seen file 19/19). Typecheck and lint pass.
- Web: `pnpm --filter @tonightly/web test`: `Test Files  13 passed (13)` / `Tests  139 passed (139)`. Web Seen config 11/11. Typecheck and lint pass.
- Setup notes:
  - `pnpm db:start` needed its Docker network made by hand.
  - `apps/api/scripts/test-db.sh` failed in this container with `schema "private" does not exist`.
  - So the test databases were built with `TEST_DB_FROM_TEMPLATE=1`, a copy of `postgres` with every migration applied, and run with `TEST_DB_REUSE=1`.
- 22 attacks, in a scratch test file that was deleted afterwards and never committed. One worked: the takedown leak (A1 to A3, one finding). These held:
  - A guest can't read Seen or accept a link.
  - A token with swapped bytes is refused.
  - Blocks and suspended accounts are respected.
  - only_me Takes don't show.
  - Hidden Takes from crew-mates don't show.
  - Bad page and token inputs are refused.
- Done when:
  - "Seen shows only people the user follows or shares a crew with": tested and holds.
  - "No contacts are read": the grep tests in the API, web and mobile pass. Seen has no contacts code. The app reads contacts elsewhere (Plans, onboarding), but that code was already on main and is outside this change.
- No CI and no GitHub Actions were run. Nothing was fixed. This was a report-only review.

## Founder said

(nothing)
