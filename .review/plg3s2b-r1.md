# Review plg3s2b, round 1 (work in progress)

Reviewed: `git diff e5260c042...origin/oracle/plg3s2b` (24b4fc7). Report only; nothing fixed.

Round: 1
Findings: 2
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/plans/repick.ts:203 and :290 An ask made after a table was confirmed post-lock can stay open for ever. The K17 timer is set to the live K16 (3 hours before the table) when that is sooner, but `lapseAsks` only lapses an ask 30 minutes after it or at the stored `repick_close_at` (still the lock-time 90-minute value). The timer fires, finds "none_due", is marked fired, and no other timer exists. Fix: store the due time on the ask (or lapse by the timer's own due time), or have `lapseAsks` use the same `min(30 min, live K16, stored K16)` as `createAsk`.
2. [major] apps/api/src/modules/plans/repick.ts:208 The organiser and co-organiser are not told of an ask made within 15 minutes of any earlier ask, even one already kept or lapsed. If the organiser Keeps ask A at minute 5 and B asks at minute 10, nobody is told about B; it lapses silently at K17. Fix: skip the notice only when an earlier ask in the same group is still open (or an unread `plan_repick_ask` notice exists).
Tests: not run yet
Verdict: fix needed
