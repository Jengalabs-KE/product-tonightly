# pr1 rev1 hand-over

Status: finished
Model: opus, effort: high
Part: pr1, review round 1 (solution architect, first pass), attempt 1
Base: oracle/pr1 at 9c124f40 (= main when the task opened)

## What I did

Architecture review of the plan and the code as they stand, before the P3b builds. Report only, no fixes. The report is `.review/pr1-r1.md`: one finding per line, then a note per area (what exists, the design the builds follow, open risks), a job-by-guardrail table for every 2.14 job, and the commit sha of every branch read.

Result: 33 findings, 1 blocker, 17 majors. Verdict: fix needed.

The blocker and the majors, in short:
1. (blocker) The saved Instagram session has no custody rule, and pdig's task says "business session" where #46 allows only Nilay's own account. Agents on the same server could read the cookie. Write the custody rule before Nilay logs in.
2. Instaloader's defaults write photos and usernames to disk; library mode, in memory, keyed poster hashes.
3. The rules disagree (plan/19 2.5, docs/product/08 on main, the shared fetcher's Google and social refusals vs #46). One source policy table; Google, TikTok and Instagram only in their own jobs.
4. GeoNames, Wikidata and Mapillary jobs collect nothing because robots.txt is applied to APIs and dumps. Nilay to decide the rule.
5. pdgpl (Google key) and pdgmp (Google Maps pages) cannot both run under the repo's own guards. Nilay to pick one.
6. pdall, pdgtr, pdrdt, pdmtp fall outside #46 or may need accounts or money; ship off.
7. No shared source runner: four kill-switch mechanisms, each job its own client. Proposed `services/sourcekit`.
8. Purge does not reach new job tables (GeoNames' `area_names`); a registry of source tables.
9. Parallel parts redefine `recompute_place_fields`; one owner.
10. No scheduler or freshness check for ingest and the new jobs.
11. The import route (plan/20) assumes Plansy never fetches; #46 changed that. Server-run own sources should deliver through it.
12. Three trending systems; the `trending` feed reads an unscheduled table.
13. Three scoring engines (ranking SQL, Finder weights, huddle engine); Explore SQL not built.
14. No shared going-out filter in ranking.
15. Three copies of the decision rule with different tie-breaks.
16. Booking agent and send keys in memory; two state models.
17. No free-AI provider fallback chain (FA2).
18. FA5 not met: no prompt-level test, the review transcript is not redacted, the venue-reply prompt carries the guest's first name.

**The Fable pass is still owed** for the decision rules (area 6), the booking agent and venue messages (area 7) and payments (`services/payments`). My notes on those are a first pass only.

## What ran

- No tests run: architecture review, no diff.
- Read-only git commands (`git fetch origin`, `git show`, `git diff --stat`, `git grep`) and one public read of google.com/robots.txt.
- Five read-only search helpers (Explore agents, sonnet) gathered code facts per area; I checked the load-bearing facts by hand. One helper claim was wrong (it said the Commons job had no people filter; it has a words-only one) and the report uses the corrected fact.

## Not reviewed

- `origin/oracle/ps05` and `origin/oracle/pdin3` were listed, not read in depth.
- Build branches with only a start hand-over, and tasks with no branch yet (pdgmp, pdgpl, pdven, pdnls, pdall, pdmtp, pdebr, pdmeta, pdytb, pdgtr), were judged on their task lines as quoted in the brief. pdswp was not in the brief's list and was not judged. The Sat 12 pass covers the built code.
- Storage-object deletion on purge; the mobile app's local use of the huddle engine.

## Founder said

(nothing; no message from the founder arrived in this session)
