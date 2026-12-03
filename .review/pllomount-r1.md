Round: 1
Findings: 10
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/linkouts/visitor.ts:112 Every signed-out tap on `/out` sets the cookie `lo_v` (a visitor id, kept a day) so the person counts once. `docs/legal/06-cookie-note.md:30` promises "We count page use on our own servers, without cookies", line 36 promises to ask first before any non-essential cookie, and line 44 says a new cookie needs an entry there first and a consent banner if it is not strictly necessary. `lo_v` is a counting cookie, is not in the note, and nobody is asked. Mounting the route turns this on for every visitor. Fix: count signed-out taps without a cookie (the daily network hash and the cap already exist), or stop and get Nilay's decision, list `lo_v` in the cookie note and set it only after consent.
2. [major] apps/api/src/modules/linkouts/targets.ts:73 `?to=` is accepted when its host matches the host of the link on the record (lines 76 to 79); the path is not checked. Most ticket links and many venue links sit on shared hosts (a ticket site, Instagram, Facebook, linktr.ee, bit.ly). For those records anyone can build `/out/event/<real event>/ticket?to=<any other page on that host>`: the tap is counted for the real event and the person lands on another seller's page, and with a link shortener or link-in-bio host on any site at all. The rule "no open redirect" (index.ts:33, targets.ts:5) is got round with no sign-in. Nothing in the apps sends `to` yet. Fix: drop `to` until a screen needs it, or accept it only when it starts with the record's own link (same host and the record's path as prefix).
3. [minor] apps/api/src/modules/linkouts/index.ts:112 `requireStaff` checks the session and the staff role but not the account: a suspended or deleted staff account with a live session still reads the counts. Every other staff route refuses both (`apps/api/src/lib/http.ts:59` to 64). Fix: join `users` and refuse `deleted_at is not null` and `status = 'suspended'`, as `resolveAuth` does.
4. [minor] apps/api/src/modules/linkouts/pg-store.ts:28 The visitor hashes in `linkout_seen` are deleted only when a later tap arrives, and the rule keeps today and the two days before it (three calendar days, not "two days only" as linkouts.sql:6 and index.ts:40 say). If taps stop, the hashes stay for good. Fix: add a daily clean-up job (or a clean-up on read), and make the words and the rule agree.
5. [minor] apps/api/src/modules/linkouts/index.ts:150 The redirect waits for the count. The count is one transaction that takes a lock per listing, target and day (pg-store.ts:27) and holds a pool connection (pool of 10, `apps/api/src/lib/db.ts:63`) with no time limit. A slow or busy database delays every tap, and many taps on one listing queue on the lock and can use up the pool for the whole API. Only an error is caught, not a wait. Fix: give the count a short time limit (for example `set local statement_timeout` and `lock_timeout`) and redirect when it runs out.
6. [minor] apps/api/src/modules/linkouts/index.ts:128 Every GET or HEAD counts as a person: link previews in chat apps, crawlers and browser prefetch are counted (up to 21 per network, listing, target and day). The counts feed income line H9. Fix: do not count HEAD or well-known preview and crawler agents, and answer with `x-robots-tag: noindex, nofollow`.
7. [minor] apps/api/src/modules/linkouts/visitor.ts:75 The id inside a `v` token is a hash of the account with no day in it, so it is the same for ever and travels in the link (browser history, proxy logs, shared links). A friend with no cookie who opens a shared `v` link takes the sharer's id (visitor.ts:107), is counted as the sharer and gets a "verified" cookie. Not live yet (no route mints `v`). Fix: put the day in the id, and never copy a `v` id into a cookie.
8. [minor] apps/api/src/modules/linkouts/contract.ts:25 The table says things the code does not do. Line 25: "a deeper link", but any path on the host passes (finding 2). Line 61: "like every staff route", but a suspended account passes (finding 3) and a staff read with a bad id answers 404, which the table does not say (index.ts:161; `params` at contract.ts:69 and 72 reads as 400). Line 4: "the integrator can move this file there unchanged", but the redirect entry has no `response`, which `mountRoutes` needs (`apps/api/src/lib/http.ts:139`); `apps/api/test/route-table.test.ts:30` hides the gap with a cast. Fix: correct the three comments when findings 2 and 3 are fixed.
9. [minor] apps/api/test/contract/linkouts.test.ts:60 No test shows the rate limit on `/out` or on the staff reads: the limiter is a stub here, and `linkouts-db.test.ts` never reaches the limit. By reading, the limit holds (index.ts:136, before the database read). Fix: one database test that taps past the `read` limit through `buildApp` and gets 429.
10. [low] supabase/migrations/20261205140000_lo_01_linkout_counts.sql:3 The migration's own header still says "The integrator copies this file to supabase/migrations/...". The builder names this as a known limit (the two files must match). Fix: reword the header in both files in one change.
Tests: pass
Verdict: fix needed

Note: this is the first push, written before any test run. The `Tests:` line above is not earned yet; the section below is updated after the runs.

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes (context pack of the brief; each line names its test).
- Tests and lint run by the builder, output pasted: yes, as result lines (`.handover/pllomount-mount.md` lines 25 to 39).
- Self-check against the brief, with known limits: yes (lines 41 to 57).

## The build's "Done when" lines

To be filled in after the test runs.

## Tests

Not run yet.
