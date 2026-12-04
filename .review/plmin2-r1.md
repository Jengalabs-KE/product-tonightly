Round: 1
Reviewed: `oracle/plmin2` at 2dbdde28 (diff `origin/main...2dbdde28`, forked from main at 801de84d)
Findings: 9
Blockers: 0
Majors: 2

1. [major] apps/api/src/modules/ask/suggest.ts:115, apps/api/src/modules/ask/suggest.ts:184, apps/api/src/modules/linkouts/index.ts:127, apps/api/src/modules/linkouts/pg-store.ts:32, apps/api/src/modules/linkouts/index.ts:162 **Four code fixes have no test at all, so the build's "Done when" line "each code fix has a test that failed before it and passes now" is not met.** Fix 4 (an `out` member gets 404, and P0002/42501 from the search map to 404), fix 5 (K3 refuses a friend's Tilly picks), fix 10 (a suspended or deleted staff account cannot read counts) and fix 11 (lock and statement time limits; the tap still redirects) changed behaviour with no test written. "Needs the database" explains why a test could not be run in the build container, not why it was not written: the repo already has database fixtures for each (`apps/api/src/modules/ask/test/`, `apps/api/test/` staff and link-out tests, `linkouts-db`), and they run on jenga-cloud. Fix 12 is tested only through the helper `countsAsPerson`; nothing checks that `/out` actually skips the count for HEAD or a preview, or sends `x-robots-tag` (index.ts:162 to 164), so removing that call would fail no test. Suggested fix: add one database test per fix (an `out` member asks for Tilly's picks: 404; a friend after K3: 409 `plan_closed`, the organiser still gets picks; a suspended staff account: 401 or 403 on `/places/:id/linkouts`; a count that hits `lock_timeout` still answers 302) and one `/out` test with the memory store (HEAD and a preview agent: 302, `x-robots-tag` set, no count), and run them on the server with Docker.
2. [major] .handover/plmin2-fix1.md (Tests run) **The round was not fully earned: lint was not run and typecheck was not clean.** The review brief requires the builder to run the tests its diff touches plus typecheck and lint and paste the output. The hand-over has no lint run at all, and its typecheck "fails in this container with errors in many files, including mine", put down to unbuilt workspace packages, with no rebuild and no clean run. `catalog-search.test.ts`, the one changed test file, was not run either (named, which is correct). A typecheck error in a changed line would not have been seen. Suggested fix: build the workspace packages the API needs (`@tonightly/huddle-engine`, `@tonightly/geo` and the others), then run `pnpm --filter @tonightly/api typecheck` and lint for the changed packages, and paste the count lines. See "Tests" below for what this review's own run showed.
3. [minor] apps/api/src/modules/ask/test/catalog-search.test.ts:81 **The new limit test cannot fail, so finding 6 is not "partly fixed".** `packages/ranking/src/client.ts:143` and 224 cut the rows to `limit` in the client, so `limit: 1` returns one row whether or not the SQL applies the limit; with four matching rows, `limit: 4` returns four with or without it. The test comment ("a limit of 1 that reached each kind separately would return 2") is untrue for that reason. This is exactly what finding 6 warned about, and the hand-over admits it under known limits, but still counts the finding as partly fixed. The `planId` and city tests are not written. Suggested fix: call it "left" in the hand-over, or write the tests finding 6 asked for: a `planId` test (a member's allergy leaves a place out), a city test, and a limit test that checks the SQL itself (for example the `more` flag, or a call to `ranking.search` without the client's slice).
4. [minor] apps/api/src/modules/linkouts/index.ts:97 **The not-a-person pattern also matches real people in some apps' built-in browsers.** `NOT_A_PERSON` matches the bare brand names `linkedin`, `pinterest`, `twitter`, `telegram`, `slack`, `discord` and `skype`. Several of these apps open links in their own browser and add their name to its user agent (for example LinkedIn's `[LinkedInApp]`, Pinterest's `[Pinterest/iOS]`, X's `TwitterAndroid`), so a real person tapping a shared Plansy link inside those apps is redirected but never counted. The counts feed income line H9, so this undercounts in a way nobody will notice. Suggested fix: match the preview and crawler tokens, not the brand (`LinkedInBot`, `Pinterestbot`, `Twitterbot`, `TelegramBot`, `Slackbot`, `Discordbot`, `SkypeUriPreview`, `facebookexternalhit`, `WhatsApp/`), and add one in-app browser agent to `tests/unit/linkouts-minor.test.ts` that must count.
5. [minor] apps/api/src/modules/ask/suggest.ts:117 **Finding 5's Simple-mode half is neither fixed nor named as left.** The finding says the bypass works "also in Simple mode where friends cannot suggest". `createPitch` (apps/api/src/modules/pitches/routes.ts:117 to 120) refuses a friend in Simple mode without `suggest_another` (403) and in shape `rsvp` or `pick_time` (409) at any time, not only after K3. `savePicks` now refuses a friend only after K3, so before K3 a friend in Simple mode can still add up to 3 places through Tilly's picks or "More ideas". The hand-over does not mention this. Suggested fix: apply the same host-only rules as `createPitch` in `savePicks` (Simple without `suggest_another`, and `rsvp` / `pick_time`), or record a founder decision that Tilly's picks are exempt, and name it under "What is left or risky".
6. [low] apps/api/src/modules/linkouts/index.ts:45 The rewritten "What is stored" paragraph still says, without a qualifier, that the store keeps an HMAC of the day and the network and that "one network may have at most 20 distinct visitors". In `visitor.ts` (lines 17 to 19, and `identify`, `networkKey: null`) both apply only to signed-out visitors; Bearer and `v` visitors have no network key and no cap. Finding 13 asked for this paragraph to match visitor.ts. Suggested fix: say the network HMAC and the cap apply to signed-out taps only.
7. [low] apps/api/src/modules/linkouts/index.ts:127 The comment says "Same test as resolveAuth", but a suspended staff account gets 401 "You were signed out. Sign in again.", where `resolveAuth` (apps/api/src/lib/http.ts:79) answers 403 "This account is suspended." A suspended staff member is told to sign in again, which will not help. Suggested fix: select `u.status` and answer 403 for `suspended`, as `resolveAuth` does.
8. [low] apps/api/src/modules/linkouts/contract.ts:73 The `linkOut` summary still says "Count the tap, then send the person...", but HEAD, prefetch and preview agents are now sent on without a count (and the module comment at index.ts:47 says so). Suggested fix: "Count a person's tap (not previews, crawlers, prefetch or HEAD), then send...".
9. [low] apps/api/src/modules/ask/suggest.ts:109 The K3 check in `savePicks` runs after the search, the scoring and the live-places filter. A friend who taps after K3 when none of the picks is live gets "nothing fits" instead of "Suggestions are closed", and the search runs for nothing. Suggested fix: check K3 for a non-host in `planForPicks` or the `tillyPicks` route before the agent runs, and keep the locked check in `savePicks` for the race.

## Each listed finding: claimed state against the code

| # | Hand-over says | Checked | Verdict |
|---|---|---|---|
| 1 | already fixed | `mountRoutes` keys class limits on `callerIp(c, trustProxy, guestGatewaySecret)` (http.ts:107); `guestClientIp` takes `x-guest-client-ip` only with the secret on `/guest/*`; test `apps/api/test/guest-site-ip.test.ts` exists on main | agree |
| 2 | already fixed | `searchOpenFirst` runs the search with `openAt` first (suggest.ts:28) | agree |
| 3 | already fixed | second search without `openAt` keeps unknown hours (suggest.ts:29) | agree |
| 4 | fixed, no test | `planForPicks` now requires `state <> 'out'` (suggest.ts:184); P0002 and 42501 map to 404 like `fromRanking` (places/discovery.ts:65). The SQL raises these only with a `plan_id` (b25_02_search.sql:155, 160), so the other caller (`plans/tilly-pick.ts:137`, no plan) is not affected | code right; no test (finding 1) |
| 5 | fixed, no test | K3 refusal for non-hosts in `savePicks` (suggest.ts:115 to 120), same code and words as `createPitch`; the error propagates out of `SuggestAgent.run` to the route | K3 half right; Simple half open (finding 5); no test (finding 1) |
| 6 | partly fixed | new test cannot fail (finding 3) | not fixed |
| 7 | left | needs the area id in the places/consents contract, outside the file list | agree, named |
| 8 | fixed (comments) | header now says `mountRoutes` cannot take the table and bad ids answer 404; "deeper link" is not on main | agree (summary wording: finding 8) |
| 9 | fixed, tested | `to: z.undefined().optional()`; object not strict; unit test refuses `to` and `to: ""`, accepts `utm_*` and `fbclid` | agree |
| 10 | fixed, no test | `requireStaff` joins `users`, refuses `deleted_at is not null` and `status = 'suspended'` (`users.status` is `not null`) | code right; wrong status code (finding 7); no test (finding 1) |
| 11 | fixed, no test | `set_config('lock_timeout', '500ms', true)` and `statement_timeout` 1500 ms, transaction-local, first statement of the count transaction; `lock_timeout` covers `pg_advisory_xact_lock`; the handler catches the error and redirects | code right; no test (finding 1) |
| 12 | fixed, helper tested | `countsAsPerson` skips HEAD, prefetch and bot agents; `x-robots-tag: noindex, nofollow` on the redirect (Hono 4 `c.redirect` keeps headers set by `c.header`) | in-app browsers caught (finding 4); wiring untested (finding 1) |
| 13 | fixed | paragraph now matches visitor.ts on Bearer, `v`, hash, no cookie, no raw IP or user agent, "today and the two days before" | cap wording still off (finding 6) |
| 14 | partly fixed | words agree in index.ts and pg-store.ts; daily clean-up job, the record-of-processing row and `linkouts.sql:6` / migration line 6 ("for two days only") left, named | agree, named |

## The build's "Done when"

- Every numbered finding has one line in the hand-over: **met** (14 lines, one each).
- Each code fix has a test that failed before it and passes now: **not met**. Only 9 and 12 (helper) have one; 4, 5, 10 and 11 have none; 6's new test cannot fail (findings 1 and 3).
- No existing test weakened; any changed expectation named: **met**. The diff only adds a test to `catalog-search.test.ts` and a new unit file; no expectation changed.
- Only listed files changed, the commands pass, hand-over `Status: finished` and pushed: **partly met**. Files: only the six listed plus the hand-over. Hand-over finished and pushed. Commands: lint not run and typecheck not clean in the build (finding 2).

## Round earned?

- Build brief "Done when" with a test per edge case: present.
- Builder ran tests, typecheck and lint and pasted output: tests yes (unit 6/6, contract 29/29); typecheck run but not clean; lint missing (finding 2).
- Self-check and known limits: present.

## Rules

- No secrets, personal data or hard-coded paths in the diff. No workflow or CI change. `main` not touched. No vendor or AI name in the changed files or the builder's three commits (all signed "Jenga Labs" with the part token).
- Note for the orchestrator (not counted as a finding, not the builder's): the merge commit 2dbdde28 message names the build session's branch, whose prefix is the AI vendor's name. CLAUDE.md rule 8 says no vendor name in commits; the branch name was assigned by the cloud platform, so the fix is in the merge step's wording, before it reaches `main`.

## Tests

Tests: pending (filled in after the run)

Verdict: fix needed
