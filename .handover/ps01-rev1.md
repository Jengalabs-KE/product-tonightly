# Hand-over: ps01 review, round 1

Status: finished
Model: opus (Opus 5.5), effort: high. Five web look-ups were done by Sonnet helpers (one request per page, logged out, none blocked).
Branch: claude/ps01-rev1-a1-cgrys2 (started from origin/oracle/ps01 at eeaefe0)

Report: `.review/ps01-r1.md`. Verdict: **fix needed**. 12 findings: 0 blockers, 2 majors, 6 minors, 4 lows.

## Round 1 earned (decision 144 (6))

All present. `.handover/ps01-build.md` pastes the output of its checks (the diff file list, the six `## ` headings, the Part-Token check) and has a self-check against the brief with a "Known limits" list. The builder ran the diff against `origin/main`, not `cee1baed`. I re-ran it against `cee1baed` and got the same two files.

## Tests (from the brief)

- `git diff --name-only cee1baed...origin/oracle/ps01`: pass. It lists `.handover/ps01-build.md` and `plan/18-free-source-plan.md` only.
- `grep -n "^## "`: pass. Six parts, at lines 19, 48, 130, 165, 182 and 200.
- The source-name grep: pass. 111 lines match, and every named source appears with a verdict.
- No code changed, so no suite, lint or Actions run (rule 11).

## "Look for", one line each

1. Does it do the job, and nothing extra? Yes. Every source in plan/19 0.1 and T51 has a row and a verdict. There is a by-area table, the TikTok options, the P2 map and sources with dates. Crawler tools are left to ps02. Nilay can decide from section 1, but findings 4 to 6 are gaps in what he sees.
2. Wrong facts: re-checked on the sources' own pages on 8 Dec 2026. Google pricing caps and prices: correct. Google policies (place ID kept forever, coordinates 30 days, review attribution with the avatar as the minimum, visual separation): correct. Tripadvisor Terra (1,000 free once, $0.009 to $0.015, only the location ID may be cached): correct. Foursquare pricing (500 against 10,000 free): correct. FSQ OS access (Portal account and token, Apache 2.0): correct. Overture licences: correct (credit optional, finding 11). Overpass limits, the Geofabrik 336 MB file, the OSM licence, Eventbrite's shutdown on 12 Dec 2019, and the TikTok terms and Research API eligibility: correct. Mookh, Madfun, allevents.in and Luma terms, Luma's city iCal feed, Madfun's content signal: correct. Wrong: the Instagram re-query rule and the refresh based on it (finding 1, major). The [own] claim "200 per hour per user", which the page contradicts (finding 2, major). The Meta surveillance clause, quoted without its purpose clause (finding 3). TikTok embeds should use the Embed Player (finding 7). The "never on a non-Google map" claim was not on the policies page. It rests on the Maps Platform terms page that the builder read. I did not re-read that page: not checked.
3. "Use" verdicts against terms, and paid or account steps: no "use now" source has terms that forbid the use. Mookh, Madfun and allevents.in are correctly held. Every account or paid step (Google billing, Foursquare account, Meta app, B27, Tripadvisor, allevents.in licence, Eat App partner) is marked as Nilay's.
4. Section 5 against plan/19, and D1 to D11: the steps 2.1 to 2.13 match plan/19's list. The decisions are used the same way in sections 1, 2 and 5. One mismatch: Instagram "daily" at line 197 against plan/19's hourly trends (finding 1). The summary's "free today" list does not match the verdicts for Luma and Wikidata (finding 5).
5. The helper's browser-like name tag: it is not a rule 1 breach. No block, CAPTCHA or login was got round, the Quicket check stopped the read, and no "use now" verdict rests on it. It does break the 3 Dec honest-name method and is not disclosed in plan/18 (finding 8, minor).
6. Secrets and personal data: a grep of the diff for emails, Kenyan phone numbers, keys, tokens and passwords found nothing. There are no AI vendor names in plan/18. The build hand-over's doc-copy line names one (finding 12, low).

## Founder said

(nothing)
