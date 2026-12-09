# Review pt41lf, round 1 (draft, tests not yet run)

Reviewed: `git diff e0de478b010ba81ea9da929ea5a5a457c6737b33...oracle/pt41lf` (oracle/pt41lf at 483b5d6).
Reviewer: a fresh session, opus, effort high. Report only, nothing fixed.

Round: 1
Findings: 2
Blockers: 0
Majors: 0
1. [minor] apps/api/src/modules/night/album.ts:219 The report's target is built from the `photoId` in the URL, not the stored row id. The contract's `z.uuid()` accepts upper case, and the row lookup (`id = ${photoId}`) ignores case, so a report sent with the id in upper case is filed with an upper-case id. The "already open" check (`targets @> ...`) compares text, so the same photo reported once in lower and once in upper case is filed twice; staff targeting (`admin_takedown_targets` lower-cases ids) has the same gap. Needs a forged URL, not normal use. Fix: build the target from `r.id` (the row's own id), or lower-case `photoId`.
2. [low] apps/api/test/contract/album.test.ts:214 "a guest can report a member's photo" checks only `{ received: true }`, not that one request naming the photo was filed, and no case checks that a member's report and a guest's report of the same photo still file one request. Fix: count `takedown_requests` for the photo there, after a member and a guest both report.
Tests: (not yet run)
Verdict: (pending tests)
