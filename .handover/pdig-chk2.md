# Hand-over: pdig, targeted check 2

Status: finished

Model and effort I ran as: opus, effort high. Fresh review session; report only, nothing fixed.

## Result

- Report: `.review/pdig-c2.md`. Check 2, Fixed 1, Still open 0, Tests pass.
- Round 2 finding 1 (Instagram takedown URL forms) is fixed. 43 offline probes were run through the real
  `discovery takedown --url` with the fake config and no network. Each of these is now blocked from the saved file
  alone and from `discovery_optouts` alone, has its rows deleted, and is skipped by the next run:
  - the four forms named in the finding;
  - query strings (`?igsh=`, `?hl=en`);
  - URLs with no trailing slash, `http://`, no `www`, an upper-case host, or no scheme;
  - `/reels/` and `/tagged/` under a handle.

  No look-alike host, post, reel or reserved page blocked another target.
- Targeted tests: 90 passed, 11 skipped (Postgres variants). No existing test was weakened; the fix only adds tests.
- New minors are named in the report and not counted:
  1. Contradictory output for `instagram.com/`, `/explore/` and `/explore/tags/`.
  2. `instagram.com/_u/<handle>` (app deep link) records handle `_u` and misses silently. `/terms/` and
     `help.instagram.com` paths are also read as handles.
  3. The hashtag search URL `/explore/search/keyword/?q=%23tag` is not parsed, but the output does say no match.
  4. A stories URL is reported as no target.
  5. A post URL under an account blocks the whole account (privacy side).

## Files changed

- `.review/pdig-c2.md`
- `.handover/pdig-chk2.md`

## Founder said

(nothing)
