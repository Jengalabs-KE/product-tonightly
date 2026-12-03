Round: 1
Findings: 10
Blockers: 0
Majors: 2
1. [major] apps/api/src/modules/linkouts/visitor.ts:112 Every signed-out tap on `/out` sets the cookie `lo_v` (a visitor id, kept a day) so the person counts once. `docs/legal/06-cookie-note.md:30` promises "We count page use on our own servers, without cookies", line 36 promises to ask first before any non-essential cookie, and line 44 says a new cookie needs an entry there first and a consent banner if it is not strictly necessary. `lo_v` is a counting cookie, is not in the note, and nobody is asked. Mounting the route turns this on for every visitor (seen in the probe below: the first tap answers with `set-cookie: lo_v=...; Max-Age=86400`). Fix: count signed-out taps without a cookie (the daily network hash and the cap already exist), or stop and get Nilay's decision, list `lo_v` in the cookie note and set it only after consent.
2. [major] apps/api/src/modules/linkouts/targets.ts:73 `?to=` is accepted when its host matches the host of the link on the record (lines 76 to 78); the path is not checked. Most ticket links and many venue links sit on shared hosts (a ticket site, Instagram, Facebook, linktr.ee, bit.ly). For those records anyone can build `/out/event/<real event>/ticket?to=<any other page on that host>`: the tap is counted for the real event and the person lands on another seller's page, and with a link shortener or link-in-bio host on any site at all. The rule "no open redirect" (index.ts:33, targets.ts:5) is got round with no sign-in (seen in the probe below). Nothing in the apps sends `to` yet. Fix: drop `to` until a screen needs it, or accept it only when it starts with the record's own link (same host and the record's path as prefix).
3. [minor] apps/api/src/modules/linkouts/index.ts:112 `requireStaff` checks the session and the staff role but not the account: a suspended or deleted staff account with a live session still reads the counts. Every other staff route refuses both (`apps/api/src/lib/http.ts:59` to 64). The contract marks the reads `access: "staff"` (contract.ts:68, 71), which means that check everywhere else. Fix: join `users` and refuse `deleted_at is not null` and `status = 'suspended'`, as `resolveAuth` does.
4. [minor] apps/api/src/modules/linkouts/pg-store.ts:28 The visitor hashes in `linkout_seen` are deleted only when a later tap arrives, and the rule keeps today and the two days before it (three calendar days, not "two days only" as linkouts.sql:6 and index.ts:40 say). If taps stop, the hashes stay for good. The hashes are pseudonymous, not anonymous: with `API_HASH_KEY` the visitor hash can be matched to an account and the network hash to an IP. `docs/legal/08-record-of-processing.md` has no row for this. Fix: add a daily clean-up job, make the words and the rule agree, and add the row to the record of processing.
5. [minor] apps/api/src/modules/linkouts/index.ts:150 The redirect waits for the count. The count is one transaction that takes a lock per listing, target and day (pg-store.ts:27) and holds a pool connection (pool of 10, `apps/api/src/lib/db.ts:63`) with no time limit. A slow or busy database delays every tap, and many taps on one listing queue on the lock and can use up the pool for the whole API. Only an error is caught, not a wait. Fix: give the count a short time limit (for example `set local statement_timeout` and `lock_timeout`) and redirect when it runs out.
6. [minor] apps/api/src/modules/linkouts/index.ts:128 Every GET or HEAD counts as a person: link previews in chat apps, crawlers and browser prefetch are counted (up to 21 per network, listing, target and day; a HEAD was counted in the probe below). The counts feed income line H9. Fix: do not count HEAD or well-known preview and crawler agents, and answer with `x-robots-tag: noindex, nofollow`.
7. [minor] apps/api/src/modules/linkouts/visitor.ts:75 The id inside a `v` token is a hash of the account with no day in it, so it is the same for ever and travels in the link (browser history, proxy logs, shared links). A friend with no cookie who opens a shared `v` link takes the sharer's id (visitor.ts:107), is counted as the sharer and gets a "verified" cookie (seen in the probe below: two people, one count). Not live yet (no route mints `v`). Fix: put the day in the id, and never copy a `v` id into a cookie.
8. [minor] apps/api/src/modules/linkouts/contract.ts:25 The table says things the code does not do. Line 25: "a deeper link", but any path on the host passes (finding 2). Lines 69 and 72: the `params` schemas read as "a bad id answers 400", but a staff read with a bad id answers 404 (index.ts:161); line 21 says so only for `/out`. Line 4: "the integrator can move this file there unchanged", but the redirect entry has no `response`, which `mountRoutes` needs (`apps/api/src/lib/http.ts:139`); `apps/api/test/route-table.test.ts:30` hides the gap with a cast. Fix: correct the comments when findings 2 and 3 are fixed.
9. [minor] apps/api/test/contract/linkouts.test.ts:60 No test shows the rate limit on `/out` or on the staff reads: the limiter is a stub here, and `linkouts-db.test.ts` never reaches the limit. By reading, the limit holds (index.ts:136, before the database read; index.ts:164 for the reads). Fix: one database test that taps past the `read` limit through `buildApp` and gets 429.
10. [low] supabase/migrations/20261205140000_lo_01_linkout_counts.sql:3 The migration's own header still says "The integrator copies this file to supabase/migrations/...". The builder names this as a known limit (the two files must match). Fix: reword the header in both files in one change.
Tests: pass
Verdict: fix needed

## Was round 1 earned (decision 144 (6))

- Definition of done with a test per edge case: yes (context pack of the brief; each line names its test).
- Tests and lint run by the builder, output pasted: yes, as result lines (`.handover/pllomount-mount.md` lines 25 to 39).
- Self-check against the brief, with known limits: yes (lines 41 to 57).

## The build's "Done when" lines

| Line | Judged | How |
| --- | --- | --- |
| The three routes are served by `buildApp`, once each | Met | `route-table.test.ts` ran here and passed; `apps/api/src/app.ts:105` mounts before `mountRoutes` (line 106). |
| `extraRouteTables.linkouts` lists exactly those routes | Met | Same test; `apps/api/src/app.ts:72`. No other route pattern in the contracts overlaps `/out/...`, `/places/:placeId/linkouts` or `/events/:eventId/linkouts`. |
| The migration builds the two tables from zero | Met by reading; not run here | No Docker in this session. The SQL needs nothing but the three roles. 49 migration files, as the builder's "Built ... from 49 migrations" says. It sorts last: after `20261205130000_plfeeds_event_collections.sql`, the newest on `main` (still 7cf1cff). |
| The migration's SQL equals `linkouts.sql`; `linkouts.sql` unchanged | Met | `cmp` of the two files prints nothing; the comparison test passed here; `git diff origin/main origin/oracle/pllomount` shows no change to `linkouts.sql`, `targets.ts`, `visitor.ts`, `pg-store.ts` or `packages/`. |
| Through `buildApp` on the real database a tap is counted and staff read; signed out 401, member 403 | Met by reading; not run here | `linkouts-db.test.ts` uses `testEnv().app` with no manual mount or SQL load, and checks 401 and 403 on both reads. The builder's 47 tests equal the 38 that passed here plus the 9 in this file. |
| anon and authenticated cannot read or write the two tables | Met by reading; not run here | `linkouts-db.test.ts:142` to 166 (select, insert, update, delete, both roles, 42501; RLS on) and `supabase/tests/001_coverage_test.sql:76`. The migration revokes all from public, anon and authenticated and has no policy. |
| The builder ran the whole API suite, typecheck, lint and the coverage pgTAP file on a private database | Met | Result lines in the hand-over (316 tests, tsc, eslint, pgTAP 1480). Not re-run here (the brief allows only the targeted tests). |

## What was tried on `/out` and held

- `to` on another host, a look-alike host, `user@host`, `//host`, a relative path, `javascript:`, `data:`, https to http, another port, a backslash before `@`, a trailing dot on the host, a line break in the link: all refused or made harmless.
- A stored link that is not http or https, or holds a user name: 404, never followed. A stored link with a line break is encoded, not passed on.
- `map=constructor`, `ride=__proto__`: 400. `to` on directions: 400. Encoded kind and target (`%65vent`, `%74icket`) work as the plain words. An upper-case id works and lands on the same row (the column is `uuid`).
- Counting: a made-up cookie, a made-up `v`, `x-device-id` and a replayed cookie do not add counts (tests in `linkouts.test.ts` lines 213 to 290, passed). Guest accounts need a phone code, so accounts are not cheap to make. A count that throws does not stop the redirect (test at line 153).
- Rate limit: `/out` hits the `read` limit per IP before the database read (index.ts:136). Bad kind, target, id, map and ride are refused before the limit, with no database work.

## Judged as asked

- Any staff role may read: fine. The counts are totals per listing and day, with nothing about a person. The four roles are curator, moderator, ops and founder.
- Staff reads counted per IP in the `read` class: fine for now, and the table says so. Signed-out and member callers are refused before the limit, as in `mountRoutes`.
- 404 for a bad kind, target or id on `/out`: fine for a public link, and the table says so. The staff reads do the same but the table does not say so (finding 8).
- What the tables store: `linkout_daily` holds listing, target, day and a number. `linkout_seen` holds day, a keyed hash of day and visitor id, listing, target and a keyed hash of day and network (IPv4 address or IPv6 /48). No raw id or IP. See findings 4 and 7 for how long and for the `v` id.
- `mountLinkouts` before `mountRoutes`, each route once: yes. `main` has not moved since the task started, so `app.ts` merges clean today. The held b44v work will touch the same three places in `app.ts` (the builder says so).
- Rules: commits are by `jenga-cloud`, with no tool or vendor named. No secret, client data or hard-coded path in the diff. Test IPs are from the documentation ranges. No workflow touched. `main` untouched.

Not counted as a finding: a stored link with no scheme (`www.venue.co.ke`) answers 404 (targets.ts:42). The discovery writer only stores http and https links; I did not check the staff edit and vendor import paths.

## Tests

Ran here (node 22.23.5, pnpm 12.23.0, no database):

```
$ TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts test/contract/linkouts.test.ts
 Test Files  2 passed (2)
      Tests  38 passed (38)
   Duration  2.90s
```

Not run: `test/contract/linkouts-db.test.ts`. This session has no Docker and so no `supabase_db_tonightly` container. I read the test and the builder's pasted output instead. Not run: typecheck, lint, pgTAP, the full suite, any CI.

Set-up, not committed: `pnpm install --frozen-lockfile` (it ended with `ERR_PNPM_IGNORED_BUILDS` for esbuild and sharp after adding all 1192 packages; the tests run without those build scripts) and a build of `@tonightly/huddle-engine` and `@tonightly/geo`.

Probe (a throw-away script outside the repo, memory store, stub records; it changes nothing):

```
record https://www.ticketsasa.com/events/real-event  to https://www.ticketsasa.com/events/someone-elses-event  -> ok
record https://www.instagram.com/realvenue/           to https://instagram.com/attacker_profile                 -> ok
record https://linktr.ee/realvenue                    to https://linktr.ee/attacker                             -> ok
record https://bit.ly/3realTix                        to https://bit.ly/attackerShort                           -> ok
record https://tickets.example/e/123                  to https://tickets.example/                               -> ok
GET /out/event/<id>/ticket?to=<someone-elses-event>: 302, set-cookie: lo_v=...; Max-Age=86400; Path=/out; HttpOnly; SameSite=Lax
  counted for the real event: ticket 1
HEAD /out/event/<id>/venue_site: 302, counted: venue_site 1
one `v` link opened by the sharer and by a friend on another IP: 302 and 302, ride count 1, friend's cookie flag 1
`v` id today and in five days: the same value
```
