Round: 2 (check of the first fix)
Blockers: 0
Majors: 0
Minors: 5 (3 new, 2 still open from round 1; 1 of the 5 is minor, 4 are low)
Tests: pass
Verdict: the major is closed. Ordinary visitors are not shut out in normal use. The deploy script still works. Ready to land, with one merge note (finding 2).

Reviewed: `origin/claude/pfsecip-fix1-wpuefk` (39c7c40cc) merged with `origin/main` (0730253ec). The merge was local and was not pushed. It is not a clean merge: three files conflict (finding 2).

## Is the major closed? Yes
I sent wrong codes together myself, over real HTTP to the API with a real database, before and after the fix.

| Sent together | Before the fix | After the fix |
|---|---|---|
| 150 wrong codes, 60 tries left | 150 answered | 60 answered, 90 refused |
| 150 wrong codes, 5 tries left | 150 answered | 5 answered, 145 refused |
| 150 wrong codes, 1 try left | 150 answered | 1 answered, 149 refused |
| 50 mixed over guest routes and previews, 5 left | 10 answered | 5 answered, 45 refused |
| 60 on the routes that write (vote, slots, still coming, claim, paid), 5 left | not run | 5 answered, 55 refused |

- With the calls split over two API instances on one database, 20 rounds with 5 tries left gave exactly 5 answers every time.
- Each guest route and both previews were tried once with a wrong code. Each counted exactly one, except the two album upload routes. My probe had no file storage, so they answered "unavailable" before looking at the link, for any code. That order is older than this fix.
- After each burst the count stood at 60, never above.

## Are ordinary visitors shut out? Not in normal use
- 160 good calls from one address over 15 seconds (100 phones checking a plan, 60 more opening it): all answered, nothing used up.
- 120 good calls inside half a second, and 200 inside two seconds: all answered.
- A real link, a missing guest token, a bad request and a join all give the try back. The count was 0 afterwards.
- The one side effect is finding 1.

## Does the deploy script still work? Yes
Run for real (`--apply`) in a throwaway copy, with a stand-in for docker:
- With the guest secret set, `deploy` finishes with no link, the quick link, the fixed link and every profile. `rollback` finishes too, also with the database restore.
- With no link and no guest secret, `deploy` and `rollback` finish as before.
- With a link on and the secret empty or 31 characters long, `deploy` and `rollback` stop before docker is called once. 32 characters pass, which matches the API's own rule.
- `status`, `down`, `plan` and a dry run are never stopped by it.
- A profile named inside the settings file is seen too.

## Findings
1. [minor, new] apps/api/src/lib/link-misses.ts:20 A good call holds one of its address's tries while it runs. So more good calls at the same instant than there are tries left get some refusals. Measured with no wrong codes used: 80 at the same instant gave 60 answers and 20 refusals; before the fix all 80 were answered. With 55 wrong codes already used at that address, 10 at once gave 5 refusals; 60 calls spread over one second gave 1. Nothing stays used up, and the plan page asks again within 15 seconds. It matters only for a crowd behind one address that is already near its limit. The previews on main already work this way. Fix, not urgent: when the limit is reached only because calls are still running, wait a moment and try once more before refusing.
2. [low, new] Landing: main took the earlier part as one commit, so `limits.ts`, `link-misses.ts` (both in apps/api/src/lib) and `apps/api/test/auth/security-t9.test.ts` conflict. Main's copies are the same, byte for byte, as the older copies this branch was built on. So take this branch's side for all three. Taking main's side of the test file would drop the new tests without any error.
3. [low, new] infra/staging/deploy.sh:76 (and :86, older) The check misses a profile written with a space in front of it, but docker accepts it and starts the link. Then neither secret is checked. It takes a typing slip on the server. Fix: remove spaces from `COMPOSE_PROFILES` before both checks.
4. [low, open from round 1, its finding 4] apps/api/src/config.ts The API says nothing at start when `TRUST_PROXY` is unset. Rated lower now: staging sets it, and no caller gains by it.
5. [low, open from round 1, its finding 7] apps/api/src/lib/limits.ts Ended links count as wrong codes, so a crowd on one mobile network opening an old link can use up the 60. Finding 1 makes the last few tries run out slightly sooner. Watch it at the first big night.

## Round 1 findings
| # | Was | Now |
|---|---|---|
| 1 | major | closed |
| 2 | minor, runbook | closed: step 8 and the redeploy steps name the profile for each link |
| 3 | minor, empty guest secret | closed: the script stops |
| 4 | minor | open (finding 4) |
| 5 | low, comment | closed |
| 6 | low, comments | closed |
| 7 | low | open, accepted for now (finding 5) |

## Tests, on the merged code
- API, real database, 57 files (sign-in, guests, and every file that uses links), six groups: 130 + 129 + 133 + 146 + 158 + 137 = 833 passed, 0 failed, 4 expected fails
- Web, guest pages: `Tests 125 passed (125)` and `Tests 188 passed (188)`, 29 files, 0 failed
- `infra/staging/test-staging.sh`: 146 ok, 0 FAIL
- `infra/staging/test-front-door.sh` with the Caddy image staging uses (2.10.2): 17 ok, 0 FAIL
- Type check of API and web: clean. Lint of the changed API files: clean.
- 9 probes of my own on the merged code, 6 of them also on the code before the fix. Not committed.

An earlier API run showed many failures. The cause was my set-up: groups run side by side shared one made-up phone number counter. With one counter per group, all passed.

## Not checked
- The live server, a live link and a real phone. Whether the guest secret is set on the server.
- A real image build or container start through `deploy.sh`.
- The phone app and the console: the fix does not touch them.
