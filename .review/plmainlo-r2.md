Round: 2
Findings: 2
Blockers: 0
Majors: 0

Reviewed: only what changed since round 1. The resolution `git diff 1ad1d85c..538a0b2f -- apps/api/test/contract/linkouts.test.ts`, what would land on main `git diff b93662a6..538a0b2f -- apps/ packages/`, and `.handover/plmainlo-resolvm.md`. Read against `apps/api/src/modules/linkouts/visitor.ts` on main.

1. [minor] apps/api/src/modules/linkouts/index.ts:42 The header comment still says the visitor id is "else a signed first-party cookie /out sets on the first tap". Main's `visitor.ts` sets no cookie and ignores any it is sent; the signed-out id is a keyed hash of the day, the network and the user agent. Doc mismatch only, the code is right. Not caused by this part (main already had it) and the file is off limits here. Suggested fix, in a later part: replace the phrase with "else a signed-out id worked out on the server from the day, the network and the user agent (see visitor.ts)".
2. [low] apps/api/test/contract/linkouts.test.ts:308 The case "made-up values replayed as `?v=`" uses expiry `9999999999`, so `validExp` refuses every value before the signature is checked, and nothing is replayed. The count of 21 is still right, and the forged-id case (line 264) already proves a tampered signature is refused. Suggested fix: give the junk values an expiry inside the window (for example `Math.floor(clock.getTime() / 1000) + 3600`) so the signature check is what refuses them, and name the case "made-up `?v=` values".

## The four resolved hunks

| Hunk | Side and case | Result | Verdict and proof |
|---|---|---|---|
| 1 | HEAD "4 different people on one IP, each with their own id, count 4" | Rewritten (line 233): 4 user agents count 4, a second round adds nothing, then two `v` people (one tapping twice) make 6 | Right. Cookie jars do not exist on main. If every `v` were refused, the two `v` taps (no user agent, same IP) would be one signed-out person: 5, not 6, so the case fails. HEAD's `acceptedAs` cookie check is replaced by that count. |
| 1 | main "Bearer and `v` visitors count once each ..." | Kept as is (line 246) | Same as main (`git diff b93662a6..538a0b2f` shows no change to it). |
| 2 | HEAD "a forged id is not trusted ... a bad cookie or v token is a new visitor" | Merged into main's case (line 257) | Right. HEAD's "3 new visitors" for `x-device-id` contradicted main (one person); main's wins, as `visitor.ts` says. Dropped "forged cookie gets a fresh cookie": no cookie on main, and the `lo_v` cookie case (line 222) proves a forged cookie value changes no count. Dropped "expired `v` gives flag 0 and a new id": main's expired token (minted at 1 Dec 00:00Z, fixed date) must stay the one signed-out person, count 1, so an accepted expired token would fail it. Added: a tampered signature keeps the count at 1 (would be 2 if accepted); the same token signed right makes 2 (would stay 1 if refused). |
| 2 | main "a forged id is not trusted ... a bad v token or Bearer is a signed-out visitor" | Kept, with the two added checks | Every main check is still there. |
| 3 | HEAD "friends with their own cookies on a shared `v` link count separately; a `v` tap then a plain tap is one person" | Dropped; main's "friends on a shared `v` link count as the sharer" kept (line 292) | Right. On main a cookie changes nothing, so friends on one `v` are the sharer, and a plain tap has nothing linking it to the `v` person. Neither HEAD rule is supported by `identify()`. |
| 3 | HEAD "25 `v` people ... with the cookie an earlier `v` tap set ... (with and without `v`)" | Merged into main's "25 `v` people on one IP count in full on two listings" (line 300) | Right. The "without `v`" half needs a cookie. If `v` were refused, 25 taps with no user agent from one IP would count 1, so 25 proves acceptance. |
| 3 | main "friends ..." and "25 `v` people ..." | Kept | Same as main. |
| 4 | HEAD "a cookie value replayed as `?v=` is not a valid `v`: ... still count 21" | Rewritten (line 308): 50 made-up `?v=` values with made-up user agents count 21 on the event and 21 on the place | Right count; cap untouched. HEAD's third loop (replaying the same values again on the event, still 21) was dropped and is not in the hand-over list; it added nothing the cap case does not prove. Finding 2 is about what this case exercises. |
| 4 | HEAD "a `v` token is not a valid cookie value either" | Rewritten (line 318): a `v` token as a cookie sets nothing and is the same signed-out person (1); as `?v=` it is a new person (2) | Right. Would fail if the cookie were read as a `v` (2 after the plain tap) and if `v` were refused (1 at the end). |

## Look-for list

1. Conflict markers: `git grep -n -E "^(<<<<<<<|=======|>>>>>>>)" -- apps/api` printed nothing (exit 1).
2. Lost coverage: against main nothing is removed. `git diff --stat b93662a6..538a0b2f -- apps/ packages/` is "1 file changed, 42 insertions(+)": three new cases and four new lines in one case. Every count, the cap of 20 per network (line 276, 21), IPv4 and IPv6 /48 (line 332, 21), and every rejection check on main is unchanged. Dropped HEAD checks are all cookie rules main removed (table above).
3. The new and rewritten cases would fail both if every `v` were refused and if a tampered signature were accepted (traced through `identify()` and `parseToken()`, table above).
4. Every `v` token in the file goes through the local wrapper at line 50, which mints at the frozen test clock; the one expired token has a fixed date. No `Date.now()` in the file. `git diff b93662a6..538a0b2f -- apps/api/src` and `1ad1d85c..538a0b2f -- apps/api/src` are empty.
5. Stale cookie comment in `modules/linkouts/index.ts`: true, finding 1.

## Round 1 findings

| Round 1 finding | Still applies? | Proof |
|---|---|---|
| 1 [minor] lint and typecheck not in the hand-over | No | `.handover/plmainlo-resolvm.md` pastes both (pass), and this round ran both again (Tests below). |
| 2 [low] lost space `const jar =(await` at line 272 | No | The line was in HEAD's 25-`v` cookie case, which was dropped. `grep -n "=(" apps/api/test/contract/linkouts.test.ts` finds nothing. |
| 3 [minor] `linkouts-db.test.ts` "4 people on one IP count 4" proves nothing about `v` | No, on main's code | Its `tap` (line 28) sends only `x-forwarded-for`. On main a refused `v` makes the tap a signed-out person keyed on day, network and user agent, so 4 refused taps would count 1. Count 4 now proves the tokens are accepted. The round 1 reasoning held only under the old cookie rules. |

## What this review ran (on 538a0b2f plus report commits, 4 Dec 2026, after the date the old test began to fail)

- `timeout 900 pnpm install --frozen-lockfile --config.strict-dep-builds=false`: "Done in 9.9s". esbuild and sharp builds await approval, as before. `git status --short` empty afterwards.
- `timeout 900 pnpm --filter @tonightly/geo build` and `timeout 900 pnpm --filter @tonightly/huddle-engine build`: `tsc -p tsconfig.build.json`, no errors.
- `timeout 900 env TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/contract/linkouts.test.ts`: "Test Files 1 passed (1) / Tests 32 passed (32)".
- `timeout 900 pnpm --filter @tonightly/api typecheck`: `tsc --noEmit`, no output, exit 0.
- `timeout 900 pnpm --filter @tonightly/api lint`: `eslint .`, no output, exit 0.
- DB test not run (`test/contract/linkouts-db.test.ts`): no database here; the batched server database gate covers it.

Tests: pass
Verdict: minors only
