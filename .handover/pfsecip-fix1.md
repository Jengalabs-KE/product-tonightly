# pfsecip-fix1: guest routes hold the wrong-code limit when requests arrive together

Status: finished

Ran as: opus, effort medium.

Built on `origin/claude/rate-limit-audit-e7si7i` (e04edbce5) with `origin/main` (06399e11c) merged in, no conflicts. The review is copied to `.review/pfsecip-r1.md`.

## What changed

- **Finding 1, major.** `apps/api/src/modules/guests/routes.ts`: `guardLinkMisses` now uses `countingLinkMisses`, the same way as the previews. A try is taken before the link is looked up and given back unless the answer is "link gone". This covers every guest route, the guest album and the guest square-up. `countingLinkMisses` takes the error code that means a wrong code. The old check-only function in `limits.ts` had no other user and is gone.
- **Finding 2.** `docs/ops/STAGING.md`: step 8 and the redeploy section now say that the first deploy after the front door change needs the profile of the link in use, quick or fixed. The old "Public links share one rate limit" line under the known limits is corrected too.
- **Finding 3.** `infra/staging/deploy.sh`: with a public link on (`public`, `fixed-link` or `*`), a real deploy or rollback **stops** when `GUEST_GATEWAY_SECRET` is empty or under 32 characters. A dry run only says so. With no link profile nothing changes. The runbook and the settings template say it is required.
- **Finding 5.** `apps/api/src/config.ts`: the comment now says the last forwarded address is used, and why.
- **Finding 6.** The two preview comments in the web app's `(guest)/_lib/server.ts` and `(guest)/party/_lib/server.ts` now say how previews are counted, with and without the secret.

## Tests run

Only the changed files and those beside them. Not the full suite.

- API, real database, `security-t9` and `guest-site-ip`: `Test Files 2 passed (2)`, `Tests 60 passed (60)`
- API, `test/guests/`: `Test Files 6 passed (6)`, `Tests 74 passed (74)`
- API, `album`, `plans-guests`, `ps34-bill-split`: `Test Files 3 passed (3)`, `Tests 41 passed (41)`
- The new test on the old code fails, as it should (30 answers where 5 were left): `Tests 1 failed | 8 passed | 23 skipped (32)`
- Web, `guest-backend` and `preview-address`: `Test Files 2 passed (2)`, `Tests 15 passed (15)`
- `infra/staging/test-staging.sh`: 146 ok, 0 FAIL
- Type check of API and web: clean. Lint of the changed API files: clean.
- Not run: `infra/staging/test-front-door.sh` (the front door file did not change).

## Done when

- Guest routes hold the limit when requests arrive together, with a test: done.
- Minor 2, runbook wording: done.
- Minor 3, stop or warn with the secret empty: done, it stops.
- Minors 5 and 6, comments: done.
- Review copied into the branch: done.

## Known limits

- Each guest call now makes two small writes to the count, as the previews already did.
- A guest call holds one of its address's tries while it runs. An address close to its limit can be told to wait while many calls are open at once.
- If the API stops in the middle of a call, that one try stays counted until the hour ends.
- `deploy.sh` checks the profile it is given. A plain deploy while a link is already running is not checked; the runbook covers it. Starting the quick link by hand (step 7) is not checked either, but the deploy that follows it is.
- Nothing was tried on the server or through a live link.

## What is left

- Findings 4 (say so at start when `TRUST_PROXY` is unset) and 7 (ended links count as wrong codes) were not in this task. Both are open.
- On the server: set `GUEST_GATEWAY_SECRET` if it is missing, then deploy with the profile of the link in use.
