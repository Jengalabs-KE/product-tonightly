# pfsecm-p1: small security gaps from the pssec review

Status: finished
Model: Sonnet 5.6, effort medium. Session pfsecm-p1-a1.

## Founder said

(nothing)

## For the orchestrator

- **I had fast-forwarded this branch to origin/main** (7 commits, to `0f6436e4c`) at the start, before your note not to merge main. It was a fast-forward, so there is no merge commit. I did not merge again. My own work is the commits titled `pfsecm-p1`.
- Nothing pushed. No GitHub Actions, no deploy, no sends. Made-up data only.

## What changed

| Finding | State | Commit |
|---|---|---|
| 3 staff routes | The API part was already fixed on main. Fixed one gap left in the admin console. | `cc20f9c95` |
| 5 link previews | Fixed. | `881c1bc11` |
| 7 phone sign-in | Fixed. | `9784e3341` |
| 8 README test name | Already fixed on main. No change. | none |
| 4 direct database | Still true. Written up below, not built. | none |
| 9 guest miss count | Not touched (`modules/guests/`). Change given below. | none |

**3.** The link-out route already refuses deletion pending and suspended (`modules/linkouts/index.ts`). I read every other API staff check: the main router, takes, self-booking, WhatsApp and admin actions all refuse both. The gap was `apps/admin/src/server/session.ts`: the console refused suspended staff but let in staff whose deletion was pending. It refuses both now. The database itself still counts them as staff (see finding 4, case F).

**5.** `GET /plans/link/:linkCode` and `GET /parties/link/:linkCode` now share the guest routes' limit (60 wrong codes an hour per address). Past it, both previews and every guest route answer 429. A place is taken before the code is looked up and given back if the code is not wrong (`lib/link-misses.ts`, `RateLimiter.reserve`), so a burst cannot get more answers than are left. The guest web server now sends the visitor's address on preview calls, and the API accepts it on these two paths (same secret). Without that, all visitors to the site would share one count.

**7.** Phone sign-in with deletion pending now opens Settings > Delete my account ("Keep my account"). So does opening the app while signed in that way. Saves kept on the phone stay there. Tapping Keep my account also clears the flag saved on the phone, so the next start is normal. Google and Apple sign-in have no screen in the phone app yet; when they get one it needs the same jump. A link that opens a screen directly still skips the start check.

## Tests

Each new test failed before its fix.

| Item | Before | After |
|---|---|---|
| 5, API | `security-t9`: 4 failed, 24 passed | 8 files: 111 passed |
| 5, web | `preview-address`: 2 failed, 1 passed | 7 files: 66 passed |
| 3, admin | `session-deletion`: 1 failed, 2 passed | 3 files: 18 passed |
| 7, phone | 3 failed, 97 passed | 3 files: 100 passed |

The first failing run of the phone sign-in test was for the wrong reason (the test never asked for a code). I corrected it, took the fix out, saw it fail (1 failed, 31 skipped), and put the fix back.

Typecheck and lint of api, web, admin and mobile: green (14 of 14 tasks; mobile run again on the final code, 6 of 6). No full suite. Nothing was tried on a real phone or in a browser.

## Finding 4: what a person can really do today

**Still true.** Proved locally: the real API gave the tokens, and a throwaway copy of the database's web API (PostgREST 16.6, the local stack's image) ran on my own database with all migrations. Staging and production were not touched or checked.

What a person needs: their own access token (the app receives it), the database's web address and its public ("anon") key, and a hand-made request. No Plansy app uses that door with a user's token; the phone uses the token only for live vote totals (Realtime). I did not check what the deployed sites expose.

| Case | API says | Direct to the database |
|---|---|---|
| A. Deletion pending, signed in again | 401 | Read own row, **renamed self**, wrote a profile, added and removed a save |
| B. Same token, someone else's row | n/a | Read nothing, changed nothing. Could not undo own deletion or make self staff |
| C. After Sign out everywhere, old token | 401 | **Renamed self** (until the token's 15 minutes end) |
| D. Suspended, token from before | 403 | **Renamed self** |
| E. Token older than 15 minutes | n/a | Refused |
| F. Staff with deletion pending, console-type token (second factor) | console now refuses | **Still read another person's row.** The API's own token did not |

**Also found, and worse than the review said:** in case A the direct door **saved allergies with no consent recorded** (201). The API refuses that without consent. The write rules on `user_sensitive` check only who you are, so this is open to any signed-in person for their own data, not only pending ones.

The role may also insert into `event_submissions`, `takedown_requests`, `venue_claims` and `waitlist`, and write `notification_prefs` (from the grants; I did not try these).

**Recommendation:** have the database's web API refuse the Plansy API's own tokens altogether, with one pre-request check (`pgrst.db_pre_request`: reject when the token's issuer is `tonightly-api`). It is one migration, covers every table and function, and closes A, C, D and the consent bypass, because no app reads or writes that way. Realtime does not run it, so live totals keep working (and keep the 15-minute tail). In the same migration, make `private.is_staff` ignore accounts with `deleted_at` set (case F). Before building: confirm the hosted project allows the setting and that nothing on the server calls it with these tokens. Not built.

## Finding 9: change for the owner of `modules/guests/`

In `apps/api/src/lib/link-misses.ts`, let the helper take the miss code:

```ts
export async function countingLinkMisses<T>(limiter: RateLimiter, ip: string, open: () => Promise<T>, missCode = "not_found"): Promise<T> {
  // ...
    missed = e instanceof ApiError && e.code === missCode;
```

In `apps/api/src/modules/guests/routes.ts`, `guardLinkMisses` becomes:

```ts
export function guardLinkMisses<N extends RouteName>(fn: Handler<N>): Handler<N> {
  return (ctx) => countingLinkMisses(ctx.deps.limiter, ctx.ip, () => fn(ctx), "link_gone");
}
```

Then drop the imports that are no longer used (`GUEST_LINK_MISSES`, and `ipKey` if nothing else uses it). Cost: two small database writes on each good guest request instead of one read. Test: with 5 misses left, 30 wrong codes at once give exactly 5 answers of 404 (copy the burst test in `security-t9.test.ts`).

## Left, and worth knowing

- **Staging without `GUEST_GATEWAY_SECRET`** (review finding 6): all visitors share the web server's address, so 60 wrong codes in an hour now shut the link previews too, not only guest actions. Set the secret on both sides.
- Signed-in routes that take a link code (`joinPlan`, party RSVP and view) still do not count wrong codes. They were not in this task. I did not test them.
- The privacy README already names real tests (`security-t9.test.ts`, `contract/privacy.test.ts`).

## Lines for STATUS.md (not edited by me)

> ## 23 Dec 2026: small security gaps (pfsecm-p1)
> Link previews count wrong codes under the guest limit; the phone takes a pending-deletion account to "Keep my account"; the admin console refuses pending-deletion staff. No migration. Open: the token still works directly on the database, including saving allergies with no consent (recommendation in `.handover/pfsecm-p1.md`); review finding 9.

## Shared lines other sessions may also touch

- `apps/api/src/lib/http.ts`: `guestClientIp` (paths that accept the visitor's address).
- `apps/api/src/lib/limits.ts`: new `RateLimiter.reserve`; one comment on `GUEST_LINK_MISSES`.
- `apps/api/src/modules/plans/routes.ts` (`planPreview`) and `modules/parties/routes.ts` (`partyPreview`): wrapper and one import each.
- `apps/mobile/src/shell/Gate.tsx`, `features/onboarding/screens/Code.tsx`, `features/settings/Data.tsx`.
- Test helpers: `apps/mobile/src/shell/__tests__/fakeApi.ts` and `features/onboarding/__tests__/harness.tsx` take `deleteAt`.
