# Hand-over: ps01, review round 2

Status: finished
Model: opus, effort: high
Branch: claude/ps01-rev2-a1-pdrghy (from origin/oracle/ps01 at 0a902b29)
Report: `.review/ps01-r2.md`. 9 findings: 0 blockers, 1 major, 5 minors, 3 lows. Verdict: fix needed.

## Round 1 majors

- Major 1 (Instagram hashtag refresh): **fixed.** `plan/18-free-source-plan.md:128` sets "Hourly, for a fixed list of up to 30 tags" and quotes Meta's re-query rule. Lines 241 (2.8) and 245 (2.12) agree. I re-read Meta's page on 8 Dec: "Subsequent queries on the same hashtag within this time frame will not count against your limit". The page also says fetching media counts as querying the tag. With the same 30 tags, that still fits the limit.
- Major 2 (the "200 calls per user" claim): **fixed.** `plan/18-free-source-plan.md:129` now gives "Calls within one hour = 200 * Number of Users" and "not a per User limit". The Business Discovery schedule is sized against it (one call per seed account per run, under half the cap, user count read from the dashboard). I re-read Meta's page on 8 Dec and both quotes match. What the page also says about a per-user limit for user tokens is minor 5.

## Look for, one line each

1. Round 1 majors: both fixed (see above, lines 128, 129, 241, 245).
2. New issues in the diff: no wrong fact found in what P2 relies on. Checked on the pages themselves (8 Dec): Google Maps Additional Terms (last modified 27 Jan 2026; "mass download or create bulk feeds of the content", "copy the content" and "create a new product or service based on Google Maps" are all there). TikTok terms (updated 1 Dec 2025: "use automated scripts to collect information"). Instaloader is MIT. Meta 3.a.iii is quoted in full and right. No invented numbers in section 3: every cell is "not measured", and TikTok is "country or city level only". No line contradicts #46. The `grep` hits for "hourly" and "per user" agree with #46 and plan/19. Line 225 "Not built" is about TikTok-Api, which #46 does not name. Findings 6 to 9 are minors and lows from the diff.
3. Guardrails for Google Maps, TikTok and Instaloader: login, CAPTCHA stop, kill switch, takedown and source tag are all in 2e (lines 141 to 155). Gaps: Instaloader can store people's handles through the accounts it reads (major 1). Instaloader saves photos and captions to disk by default (minor 2). Its session file is not protected (minor 3). Its own retry on a 429 goes against "no retry that day" (minor 4). No step has an agent see or type Nilay's password (line 143), but the session file needs the same care.
4. The Google API key risk (D2) is stated for Nilay at line 41 (D2 row) and line 65.
5. No secrets, personal data or client data in the diff. No AI product name in the plan. The fix hand-over names only a model tier ("sonnet, medium"), as the task asks.

Kenya on TikTok Creative Center: the plan states it as "not checked" (lines 32, 133, 155, 224, 348). My own single logged-out read on 8 Dec also loaded only the menu and a "Log in" button, with no country list.

## Tests

- `git diff --name-only 20e1ffc8...origin/oracle/ps01`: only `.handover/ps01-fix46.md` and `plan/18-free-source-plan.md`. Pass.
- `git diff --check 20e1ffc8...origin/oracle/ps01`: no output. Pass.
- The `grep` from the brief: hits at lines 56, 127 to 129, 131, 133, 134, 151, 241 and 245. I read each one. None says the three sources are forbidden, not built or Nilay's own lane. No line says "daily, inside" or "per user" in the old sense. Pass.
- No code changed, so no suite was run (repo rule 11).

## How I checked

Pages were read through a page reader, one request each, logged out, with no login and no scraper run. Pages: Meta rate limiting, Meta hashtag search, Meta Platform Terms, Google Maps Additional Terms, TikTok terms, the TikTok Creative Center hashtag page, and Instaloader's README, usage, CLI options and troubleshooting pages. Repo facts checked: the seed file header and the 5-second interval in `fetch.py`.

## Founder said

(nothing)
