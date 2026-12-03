Round: 2
Findings: 3
Blockers: 0
Majors: 0
1. [minor] apps/web/src/consumer/lib/windows.ts:146 (fed by the clamp at nightStart) Tonight with `includeStarted` never reaches back before 17:00, so at 18:00 an event that started at 16:00 and is still on (a sundowner, an afternoon-into-evening party) is not in Events tonight, Ask "tonight" or the home tonight read. The old `tonightRange` on main started Tonight at 15:00 and showed it. It is in the fix's known limits and follows the spec (Tonight is 17:00 to 05:00; the event is a Today event, and Today has ended), and "Next 7 days" still shows it, so minor. Fix: option (a) in the route (match events that overlap the range) removes it; until then, let the look-back reach before the window's start for event reads (from = max(now minus look-back, window start minus look-back)), or say plainly in the spec that Tonight lists only events that start from 17:00.
2. [minor] apps/web/app/(consumer)/events/events.test.tsx:80 (and apps/web/src/consumer/test/lookback.test.ts) The look-back limit itself: an event that started more than 3 hours ago and is still on is missed (Saturday 14:00, a market that opened at 10:00 is not in This weekend). Not a regression: main's `tonightRange` and `weekendRange` had the same 3 hours, so not a major. It stays until the route matches overlapping events (round 1's option (a), still Nilay's to decide). Fix: put option (a) on OPEN-ITEMS.md with this case as its test.
3. [minor] apps/web/app/(consumer)/ask/page.tsx:61 and apps/web/app/(consumer)/page.tsx:42 No test fails if Ask or the home page drops `includeStarted`: the hand-over quotes the lines, and only the events page has a render test with an event already on. Fix: one render test each (event at 20:00, clock 21:00, the title is on the page), or have the three pages call one shared `eventWindowRange(when, now)` that the events test already covers.

Round 1 major (finding 1): fixed. Evidence: see below.

Tests: (running)
Verdict: minors only
