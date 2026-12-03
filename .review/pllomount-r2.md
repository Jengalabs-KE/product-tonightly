Round: 2
Findings: 4
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/linkouts/index.ts:40 The module's own "What is stored" paragraph (lines 37 to 45) still says the signed-out visitor id is "a signed first-party cookie /out sets on the first tap (see visitor.ts)", and its list of what is never stored leaves out the user agent. The fix changed lines 30 to 33 of the same comment but not this paragraph. This is the comment that states the privacy promise major 1 was about, and it now describes a cookie that no longer exists. Fix: rewrite lines 40 to 45 to match visitor.ts:8 to 21 (Bearer, then `v`, else a keyed hash of day, network and user agent; no cookie; no raw IP or user agent stored), and say "today and the two days before" or fix the rule (round 1 finding 4).
2. [minor] apps/api/src/modules/linkouts/contract.ts:25 The comment on line 24 says a `to` answers 400, but `LinkOutQuery` is a plain `z.object`, which strips an unknown `to` and accepts the request. Anyone who validates against the route table (a client, the integrator's `mountRoutes`, a contract test) is told `to` is fine, while the handler refuses it (index.ts:131). Harmless for safety (the destination is never read from the query), but the table no longer says what the handler does. Fix: add `to: z.undefined()` (or `z.never().optional()`) to `LinkOutQuery`. Do not make the whole object strict: shared links pick up `utm_*` and `fbclid`, and those must keep working.
3. [minor] apps/api/src/modules/linkouts/visitor.ts:74 Round 1 finding 4, made worse. Before the fix, the signed-out visitor key in `linkout_seen` was a hash of a random id, which could not be tied back to anyone. Now it is a keyed hash of the day, the IP address (IPv4 in full, IPv6 /48) and the full user agent. Whoever holds `API_HASH_KEY` can now test whether a given address and browser opened a given listing on a given day, for as long as the rows stay (finding 4: no clean-up job; today and two days before). Nothing raw is stored or logged (checked: visitor.ts and index.ts log only kind, target and the error message), and the cookie note (`docs/legal/06-cookie-note.md:30`, "without cookies, using pseudonymous IDs") now holds. But `docs/legal/08-record-of-processing.md` still has no row for link-out counting, and its inputs now include IP and user agent. For the EU and UK launch (the cookie note promises consent there), a server-side hash of IP and user agent may still be treated as device tracking; the legal note does not cover it. Fix: add the record-of-processing row (inputs: IP, user agent, account hash; kept 3 days; purpose: count each person once), add the clean-up job from finding 4, and mix a random per-day secret into the signed-out hash and delete it after the third day. Then old rows cannot be matched to an address even with `API_HASH_KEY`. Ask the advocate about EU/UK before launch there.
4. [minor] apps/api/src/modules/linkouts/visitor.ts:70 Round 1 finding 7, made worse. A `v` token now always wins over the signed-out id, and no cookie is left to tell people apart. So everyone who opens a shared `v` link that day, on any network, counts as the sharer, with no cap. Before the fix, a friend with their own cookie counted as themselves. The new test `linkouts.test.ts:272` treats this as the intended rule ("friends on a shared `v` link count as the sharer"). The result is undercounting, not inflation, and nothing is live yet: no route or app mints `v` (grep: only `linkouts/index.ts`, `visitor.ts`, `contract.ts`). The `v` id still has no day in it (round 1 finding 7). Fix: before any screen mints `v`, put the day in the id. Also decide whether to trust `v` only on the first network it is seen on that day and fall back to the signed-out id elsewhere, and write that decision into the test name.
Tests: pass
Verdict: minors only

## The two round 1 majors

| Major | Judged | Evidence |
| --- | --- | --- |
| 1. `/out` set the counting cookie `lo_v` | **Fixed** | `visitor.ts` no longer imports `hono/cookie` or `randomBytes`. `grep -rni cookie apps/api/src` finds only comments. Probe: a signed-out tap, a Bearer tap, a `v` tap, a HEAD and a tap that sends `lo_v=...` all answer 302 with no `set-cookie`, and a sent `lo_v` changes no count (`lo_v` + UA A counted 1, then UA A with no cookie counted 0). Tests at `linkouts.test.ts:193` and `:222` assert the same and pass. |
| 2. `?to=` on a host match let anyone send a person elsewhere | **Fixed** | `resolveLinkout` no longer takes `to` (targets.ts:56). The redirect URL is always the record's link or a map or ride link built from the record's location. `index.ts:131` refuses any `to` with 400 before the rate limit and before counting. Probe on a shared host record (`ticketsasa.com/events/real-event`): `?to=<other page>`, `?to=`, `?to` (no `=`), `?%74o=`, `?t%6F=`, `?map=google&to=a&to=b` all answer 400 and count 0. `?TO=`, `?To=`, `?to[]=`, `&amp;to=` answer 302 **to the record's own link**: Hono reads only the exact key `to`, and nothing else in the request can set the destination. No spelling reaches another page. |

Did the fix do anything extra? No change outside the seven files it lists. Nothing in `packages/`, `linkouts.sql`, the migration, `pg-store.ts`, `app.ts` or `docs/` changed (`git diff --stat 8d878d94 2ec0d0db`). The signed-out hash is new behaviour, but the round 1 fix asked for it ("the daily network hash and the cap already exist"). Findings 1 and 2 above are comments the fix left stale.

## Attacks re-run (probe, outside the repo, memory store, stub record, changes nothing)

```
--- `to` under other spellings
?to=<other page>                             400 loc=- set-cookie=- counted=0
?to= (empty)                                 400 loc=- set-cookie=- counted=0
?to (no =)                                   400 loc=- set-cookie=- counted=0
?TO=<other page>                             302 loc=https://www.ticketsasa.com/events/real-event set-cookie=- counted=1
?To=<other page>                             302 loc=https://www.ticketsasa.com/events/real-event set-cookie=- counted=0
?%74o=<other page>                           400 loc=- set-cookie=- counted=0
?t%6F=<other page>                           400 loc=- set-cookie=- counted=0
?to[]=<other page>                           302 loc=https://www.ticketsasa.com/events/real-event set-cookie=- counted=0
?map=google&to=a&to=b                        400 loc=- set-cookie=- counted=0
?x=1&amp;to=<other page>                     302 loc=https://www.ticketsasa.com/events/real-event set-cookie=- counted=0
;to=<other page> (matrix)                    404 loc=- set-cookie=- counted=0
--- cookies, HEAD, tokens
lo_v cookie sent, UA A                       302 set-cookie=- counted=1
same UA A, no cookie                         302 set-cookie=- counted=0
HEAD, UA H                                   302 set-cookie=- counted=1
old v, UA A                                  302 set-cookie=- counted=0   (treated as signed-out UA A)
v minted 3 days ahead, UA A                  302 set-cookie=- counted=0   (refused, signed-out UA A)
v=garbage, UA A                              302 set-cookie=- counted=0
good v, net 1                                302 set-cookie=- counted=1
same good v shared, net 2                    302 set-cookie=- counted=0   (finding 4)
--- inflation past the network cap
100 made-up UAs from one IPv4: +21
100 taps, forged left-most XFF, one real IP: +21     (callerIp takes the right-most entry)
100 junk Bearer + made-up UAs, one IP: +21
100 taps, right-most XFF differs (100 real addresses): +100   (round 1's known limit: many addresses, many counts)
```

The `?TO=` line counts 1 only because it was the first empty-UA tap from that address.

- Made-up user agents: held at 20 + 1 per network, listing, target and day. Junk Bearer tokens fall back to the signed-out id and stay under the cap.
- Bad and old `v`: an expired token, one minted three days ahead, and garbage all fall back to the signed-out id and never block the link.
- HEAD: still counted (round 1 finding 6, not made worse, not raised again).

## Privacy

- The signed-out id is `hmac(API_HASH_KEY, "linkout-anon|day|ip|ua")` (visitor.ts:74). The stored key is a second HMAC of the day and that id. The network key is `hmac(API_HASH_KEY, "linkout-net|day|ip")`, as before. The user agent is cut to 300 characters.
- Not stored or logged raw: the only log line on `/out` (index.ts:152) holds kind, target and the error message. No request logger in `app.ts` logs the path or headers. The limiter key is an HMAC (limits.ts:84).
- Cookie note: line 30 ("without cookies, using pseudonymous IDs") now matches. Record of processing: still no row (finding 3).
- Not a finding, but worth knowing: the stated limit "two signed-out people on one network with the same browser count once" is wider than it reads. iOS Safari and Chrome on Android now send frozen, near-identical user agents. On a mobile carrier's shared address, many signed-out phones look like one browser. The per-network cap of 20 already limited such addresses before the fix, so the change is smaller than it looks. Signed-out counts are a floor, not a head count.

## `linkouts-db.test.ts`, read against the new code and the migration

Not run (no Docker: `docker ps` cannot reach `/var/run/docker.sock`). I read it line by line and found no expectation that would fail on a real database:
- Line 47 and the new line 48: `to` is refused at index.ts:131, before the record read, the limit and the count. The total on line 53 (`ticket: 1, directions: 1`) does not include them, which is correct.
- Lines 119 to 133: the 30 Bearer taps have `networkKey: null` (visitor.ts:71), so they count 30. The 30 made-up user agents from `203.0.113.78` share one network key, so they count 20 + 1 = 21. Right-most XFF is the address used (http.ts:45).
- Line 138: `mintVisitorToken(env.deps, ...)` uses the real clock, and the app's `now` is the real clock in `buildApp`. The tokens are valid, so the count is 4.
- All other taps in the file come from `203.0.113.50` with no user agent, on fresh listings. They are well under the `read` limit (600 a minute). The migration and `pg-store.ts` are unchanged since round 1.

## The test clock change (`linkouts.test.ts:50`)

Not weaker. Before, `mintVisitorToken` used the real time, while the app checked tokens against a fake clock (2 Dec 2026 18:00 UTC). From about 2 Dec 20:00 UTC, every token was more than two days ahead of that clock, so it was refused. Tests that expected a valid `v` would then fail, or pass for the wrong reason. Minting at the test clock makes the tokens valid as intended. The expired-token case still passes an explicit past time (line 247). The "forged id" test now proves an expired `v`, a junk `v` and a junk Bearer token are not trusted: if any were accepted, the count on line 251 would be 2, not 1. No test checks a token minted too far ahead (none did before either); my probe shows it is refused.

## Rules

- Commits 814bd8d and 2ec0d0d are by `Jenga Labs <jenga-cloud@users.noreply.github.com>` and name no tool or vendor. No secret, client data, real person's data or hard-coded path in the diff. Test IPs are from documentation ranges. No workflow touched. `main` is untouched (`origin/main` differs from the branch only by the pending `app.ts` mount lines, which came from the build part).
- Process: the fix hand-over says the four source files were changed with a one-off script, not the Edit tool as its brief asked. The diff is clean. Not a code finding.

## Tests

Ran here (node 22.23.5, no database):

```
$ pnpm install --frozen-lockfile --config.strict-dep-builds=false     exit 0
$ pnpm --filter @tonightly/huddle-engine --filter @tonightly/geo build   exit 0
$ TEST_DB_REUSE=1 timeout 900 pnpm --filter @tonightly/api exec vitest run test/route-table.test.ts test/contract/linkouts.test.ts
 Test Files  2 passed (2)
      Tests  38 passed (38)
   Duration  2.29s
$ timeout 900 pnpm --filter @tonightly/api typecheck
$ tsc --noEmit                                                        (no errors, exit 0)
```

Not run: `test/contract/linkouts-db.test.ts` (needs the database container; this cloud session has no Docker). Also not run: lint, pgTAP, the full suite, any CI.
