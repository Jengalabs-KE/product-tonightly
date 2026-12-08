# Hand-over: ps15, review round 1

Status: finished
Model and effort: opus, high

I reviewed `origin/oracle/ps15` at `cc25b547` against `main` at `cee1baed`. The report is `.review/ps15-r1.md`.
It has 9 findings: 0 blockers, 3 majors, 5 minors and 1 low. Tests pass. Verdict: fix needed.

The three majors:
1. A plan brought back to `gathering` sends a `plan_reopened` notice. The notify catalogue treats that notice as stale outside `voting` and drops it, so members are never told the plan is back on.
2. "Invite later" on a decided plan sends `plan_invite`. The catalogue keeps that notice live only in open states, so it is dropped. The person invited is never told.
3. An organiser whose app invites went unanswered is not counted as alone. On an older plan they cannot lock early. With no place, the plan still extends and then locks with no winner (dead end 5).

What ran here:
- Engine tests: 20 of 20 passed.
- Web plan views: 311 of 311 passed, with the plan folder's own vitest config.
- Phone plan logic and screens: 37 of 37 passed.
- Typecheck: exit 0 for huddle-engine, contracts, api, web and mobile.
- The 22 refreshed web snapshots are explained. 19 already failed at `cee1baed`, one changed on purpose, and two only renumbered ids.

What did not run: the API database tests. There is no Docker or Supabase stack in this session, so I could not confirm the builder's base plans-cancel failures.

No code was changed. This part wrote only the report and this hand-over.

## Founder said

Nothing.
