Check: 2
Fixed: 1
Still open: 0
Tests: pass

# pdig targeted check 2: Instagram takedown URL forms

Reviewer: fresh session (opus, effort high). It did not write this code. It read `git diff 098f1997 16fb38ba`,
`.review/pdig-r2.md` finding 1 and `.handover/pdig-fix2.md`. Report only: nothing was fixed.

## Verdict on round 2 finding 1 [major]: fixed

`instagram_target()` (`services/discovery/src/discovery/trends/job.py:58`) turns any `instagram.com` or
`*.instagram.com` URL into a key: tag (lower case), location id, or handle (lower case). `target_blocked` (job.py:109)
and `forget_by_url` (job.py:428) match on that key through `_listed` (job.py:79), so a long or mixed-case entry already
in the list also blocks. `record_instagram_takedown` (job.py:453) writes the canonical entry to the opt-out file and to
`discovery_optouts`. `cmd_takedown` (`services/discovery/src/discovery/cli.py:208-213`) prints a no-match line for
a post or reel URL.

Every form in the finding, and every everyday copy in "Look for" 2, now does all of these (probe rows 00-22):

- deletes that target's rows and only those;
- shows the target as "opted out" in the next plan, both from the saved opt-out file alone and from
  `discovery_optouts` alone;
- is skipped by the next `run` (no read).

## Tests

`timeout 900 uv run pytest tests/test_trends.py tests/test_trends_library.py tests/test_cli.py tests/test_store_freshness_takedown.py`
in `services/discovery`: **90 passed, 11 skipped in 1.89s**. This matches the fix's count. The 11 skips are the
Postgres variants, because no `DISCOVERY_TEST_DATABASE_URL` is set in this session.

The fix only adds tests: `tests/test_trends.py` is +82 −0 in the diff. The earlier URL, domain and venue takedown
tests are unchanged and still pass, so none was weakened.

## Probe table

How the probes ran: `/tmp` scratch test, not committed. Each case runs the real `discovery takedown --url <form>`
through the existing `_takedown_cli` fixture: fake Instagram, the fake Nairobi config, SQLite, and the conftest
network guard on (no request, no login). Afterwards each case checks four things:

- which rows were deleted;
- `plan_targets` from the saved file alone;
- `plan_targets` from `discovery_optouts` alone;
- what the next `run` read.

Venue A is `examplelounge.biz`, location `100000000000001`. "Tag" is `#testbrunch`. Venue B and `#testnightlife`
are the other targets. Venue B is a personal account with no own-post rows in the fixture, so that column is left out.

### Finding forms and everyday copies (want: that target blocked, rows gone, others kept)

| # | URL pasted | Key | Rows deleted | Next plan (file / DB) | Next run reads it | Result |
|---|---|---|---|---|---|---|
| 00 | `https://www.instagram.com/explore/locations/<id>/example-lounge/` | location | location A only | blocked / blocked | no | ok |
| 01 | `https://www.instagram.com/ExampleLounge.Biz/` | handle | account A only | blocked / blocked | no | ok |
| 02 | `https://www.instagram.com/explore/tags/TestBrunch/` | tag | testbrunch only | blocked / blocked | no | ok |
| 03 | `https://m.instagram.com/examplelounge.biz/` | handle | account A only | blocked / blocked | no | ok |
| 04 | `.../examplelounge.biz/?igsh=...` | handle | account A only | blocked / blocked | no | ok |
| 05 | `.../examplelounge.biz?hl=en` (no slash) | handle | account A only | blocked / blocked | no | ok |
| 06 | `.../examplelounge.biz` (no slash) | handle | account A only | blocked / blocked | no | ok |
| 07 | `http://instagram.com/examplelounge.biz/` | handle | account A only | blocked / blocked | no | ok |
| 08 | `https://INSTAGRAM.COM/examplelounge.biz/` | handle | account A only | blocked / blocked | no | ok |
| 09 | `https://WWW.Instagram.Com/examplelounge.biz/` | handle | account A only | blocked / blocked | no | ok |
| 10 | `instagram.com/examplelounge.biz` (no scheme) | handle | account A only | blocked / blocked | no | ok |
| 11 | `www.instagram.com/examplelounge.biz/` (no scheme) | handle | account A only | blocked / blocked | no | ok |
| 12 | same URL with spaces around it | handle | account A only | blocked / blocked | no | ok |
| 13 | `.../examplelounge.biz/reels/` | handle | account A only | blocked / blocked | no | ok |
| 14 | `.../examplelounge.biz/tagged/` | handle | account A only | blocked / blocked | no | ok |
| 15 | `.../@examplelounge.biz/` | handle | account A only | blocked / blocked | no | ok |
| 16 | `.../examplelounge.biz/#` | handle | account A only | blocked / blocked | no | ok |
| 17 | `.../explore/locations/<id>/?hl=en` | location | location A only | blocked / blocked | no | ok |
| 18 | `instagram.com/explore/locations/<id>` (no scheme) | location | location A only | blocked / blocked | no | ok |
| 19 | `https://m.instagram.com/explore/locations/<id>/example-lounge/?igsh=abc` | location | location A only | blocked / blocked | no | ok |
| 20 | `.../explore/Locations/<id>/Example-Lounge/` | location | location A only | blocked / blocked | no | ok |
| 21 | `.../explore/tags/testbrunch?hl=en` | tag | testbrunch only | blocked / blocked | no | ok |
| 22 | `instagram.com/explore/tags/TESTBRUNCH/` | tag | testbrunch only | blocked / blocked | no | ok |

### Less common forms

| # | URL pasted | Key | Rows deleted | Next plan | Output | Result |
|---|---|---|---|---|---|---|
| 23 | `.../explore/tags/%23TestBrunch/` | tag `%23testbrunch` | none | not blocked | plain "Taken down" | silent miss (forged-looking form; low) |
| 24 | `.../explore/search/keyword/?q=%23testbrunch` | none | none | not blocked | "matched no trends target" | not silent; minor 3 |
| 25 | `https://instagram.com/_u/examplelounge.biz` (app deep link) | handle `_u` | none | not blocked | plain "Taken down" | silent miss; minor 2 |
| 26 | `.../examplelounge.biz/p/AbC123xyz/` (post under the account) | handle | account A only | account blocked | "2 trend rows deleted" | wider than asked, safe side; minor 5 |
| 27 | `.../stories/examplelounge.biz/<id>/` | none | none | not blocked | "matched no trends target" | not silent; minor 4 |

### Over-blocking (want: nothing deleted or blocked)

| # | URL pasted | Key | Rows deleted | Next plan | Output | Result |
|---|---|---|---|---|---|---|
| 28 | `https://www.instagram.com/p/AbC123xyz/` | none | none | nothing blocked | "matched no trends target" | ok |
| 29 | `https://www.instagram.com/reel/AbC123xyz/?igsh=x` | none | none | nothing blocked | "matched no trends target" | ok |
| 30 | `https://notinstagram.com/examplelounge.biz/` | not Instagram | none | nothing blocked | plain | ok |
| 31 | `https://instagram.com.evil.example/examplelounge.biz/` | not Instagram | none | nothing blocked | plain | ok |
| 32 | `https://evil.example/?u=https://www.instagram.com/examplelounge.biz/` | not Instagram | none | nothing blocked | plain | ok |
| 33 | `https://instagram.com@evil.example/examplelounge.biz/` | not Instagram | none | nothing blocked | plain | ok |
| 34 | `.../explore/search/` | none | none | nothing blocked | "matched no trends target" | ok |
| 35 | `.../accounts/login/?next=/examplelounge.biz/` | none | none | nothing blocked | "matched no trends target" | ok |
| 36 | `.../terms/` | handle `terms` | none | nothing blocked | plain | no other target hit; junk handle entry (minor 2) |
| 37 | `https://help.instagram.com/581066165581870` | handle (the number) | none | nothing blocked | plain | no other target hit; junk handle entry (minor 2) |
| 38 | `https://www.instagram.com/explore/` | none | all tags, all locations | those blocked | "N rows deleted" **and** "no trend rows touched" | prefix rule (unchanged); message contradicts itself, minor 1 |
| 39 | `https://www.instagram.com/` | none | everything | everything blocked | "10 rows deleted" **and** "no trend rows touched" | same, minor 1 |
| 40 | `https://www.instagram.com/explore/tags/` | none | all tags | all tags blocked | "4 rows deleted" **and** "no trend rows touched" | same, minor 1 |
| 41 | another location id with a slug | location (other id) | none | nothing blocked | plain | ok (stated limit) |
| 42 | `https://www.instagram.com/personal.person.acct.x/` (look-alike handle) | handle (exact) | none | venue B not blocked | plain | ok |

No look-alike host, post, reel, reserved segment or near-miss handle deleted or blocked a different target. Rows
38-40 do delete broadly. That comes from the prefix rule in `OptOutList.url_blocked`, which was already there before
this fix and which treats an opted-out `instagram.com/explore` as covering every page under it. This fix did not
change it.

## New minors (not counted above)

1. **Contradictory output** (`cli.py:212-213, 226`). For `https://www.instagram.com/`, `/explore/` or
   `/explore/tags/`, the line says "10 trend rows deleted." and then "no trend rows touched". This happens because
   `record_instagram_takedown` returns `none`, but `forget_by_url` still deletes by URL prefix. Fix: print the no-match
   note only when `trend_rows == 0`.
2. **Non-profile first segments read as handles** (`job.py:74`, the fixed `_NOT_HANDLES` list). Three examples:
   - `instagram.com/_u/<handle>` is Instagram's app deep link, found on venue websites and link-in-bio pages. It
     records the handle `_u`, deletes nothing and prints no no-match note, so the account keeps being read while the
     operator sees a plain success line. This is the one form that misses silently. It is not what the address bar or
     the share sheet gives, so it is rated an edge case, not major.
   - `/terms/` records the handle `terms`.
   - `help.instagram.com/<number>` records the number as a handle.

   None of these blocks another target. Fix: treat `_u/<x>` as handle `x`, and accept only the `www` and `m` hosts as
   profile hosts.
3. **Hashtag search URL not parsed.** Instagram's web hashtag links now often land on
   `/explore/search/keyword/?q=%23<tag>`. That form is not read as the tag, but the output does say "matched no
   trends target", so it is not silent. Fix: read `q` when it starts with `#`.
4. **Stories URL.** `/stories/<handle>/<id>/` names the account but is reported as "no trends target". The output is
   honest, but this is a missed easy case.
5. **Post under an account blocks the whole account.** `/<handle>/p/<code>/` blocks and deletes that account's
   trend rows, which is wider than the one post asked about. This errs on the privacy side and touches no other
   target.

Low: a pasted URL with spaces around it is stored once as `instagram.com/examplelounge.biz/  ` by the older
`store.takedown`. This was already there before the fix, and the canonical handle entry still blocks the account.

Round 2 findings 2 to 4 were left alone on purpose and are not counted.
