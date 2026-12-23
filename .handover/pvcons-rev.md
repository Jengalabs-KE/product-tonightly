# pvcons-rev: first review of pvcons (consent and saving in one step)

Status: finished
Model and effort: opus, high.

## What changed

- Report only: `.review/pvcons-r1.md`. 0 blockers, 3 majors, 4 minors. Tests: pass. Verdict: fix needed.
- No code changed. The merge with `main` was local and was not pushed.

The three majors:

1. A WhatsApp number can still be linked after the person turned WhatsApp off in Settings, and it stays linked.
2. Voice notes and push tokens are saved without looking at their consent. The builder's list misses both.
3. A taste pick is saved after a "no" to personalisation, and the taste profile is never deleted.

The food and health needs, the start point and the location checks are right. The new lock on Plans can make an account deletion fail in a rare case (minor 4).

## Tests run

Local PostgreSQL 17 (Supabase in Docker), branch merged with `main` at f4032ee60.

- Type check and lint of `apps/api`: pass.
- Race tests, people, consent-switch, plan-rules: `Tests  51 passed (51)`
- Plans, limits-pt38, privacy: `Tests  31 passed (31)`
- Takes: `Tests  134 passed (134)`
- WhatsApp: `Tests  53 passed (53)`
- Consent unit tests: `Tests  30 passed (30)`
- sc-04, sc-19, no-leak, plans-lifecycle, plans-guests: `Tests  50 passed | 3 expected fail (53)`
- Seen, guests, member-gone-pitches: `Tests  105 passed (105)`
- The new race tests on `main`'s code, as they should: `Tests  7 failed (7)`, `Tests  3 failed (3)`, `Tests  2 failed (2)`

## Done when

- Branch merged locally with `main` and reviewed: yes.
- The must checked for food and health needs, the start point and every other save in `apps/api`: yes. Met for the first two, not for all others (majors 1 to 3).
- A save the list misses: yes, two (major 2), and one wrongly marked right (major 3).
- Deadlocks and errors from the new lock, account deletion included: yes (minors 4 and 5).
- Diff tests with the database, and type check: yes, pass.
- Report in `.review/pvcons-r1.md` with counts and "Tests" at the top: yes.

## Known limits

- The full suite was not run.
- `main` moved to 01594096b during the review. The merge is still clean, but the tests did not run on it.
- The extra checks were throwaway tests and are not committed.
- The WhatsApp gateway's own consents (posters, planning chats) and the guest limits were checked by reading only.

## What is left

- A fix round for major 1, and for minors 4 and 5 if `plans/routes.ts` may be touched.
- The orchestrator decides if majors 2 and 3 go in this fix round or in their own task.
- For Nilay: may a taste pick be saved before the person has answered? Should the server refuse a question to Tilly after a "no"?
