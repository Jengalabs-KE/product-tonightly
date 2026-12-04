# plmn06-rev1 hand-over

Status: finished
Model: opus, effort: high (attempt 1)

## Result
Report: `.review/plmn06-r1.md`. Round 1 of `oracle/plmn06` (fix1, guest web page), diff against `origin/main` (base 56b566e0).

- Findings: 7. Blockers: 0. Majors: 1. Minors: 5. Low: 1.
- Tests: pass. Verdict: fix needed.

The major: the fix for finding 5 also moves `pick_both` (shape C) plans to the "Are you coming?" panel only. Shape C has places open in the same round as the time slots, and the API takes place votes on it, so a shape C guest can no longer pick a place. Before this change they could. Fix: `asksComingOnly` for `rsvp` and `pick_time` only.

## The ten fix findings
| # | Answer |
|---|---|
| 1 | Fixed on the page (happened plan keeps the guest's answer; no "Message ..." line for a guest who never joined). Link card text left, named, off the list. Accepted. |
| 2 | Not done, named as a new feature (name chips, claim call). Accepted. |
| 3 | Not true on `main`, checked in `apps/api/src/modules/guests/routes.ts` (join and claim refuse `approval_needed`; every light guest is approved). Accepted. |
| 4 | Partly fixed: every change bumps the counter, but the `plan_closed` refresh and poll-vs-poll order are not covered (report finding 3, minor). No test. |
| 5 | Fixed for `pick_time`; wrong for `pick_both` (report finding 1, major); open `pick_time` wording misleading (finding 2, minor). |
| 6 | Not done, named. A real but deployment-dependent gap, unchanged by this diff: not a new blocker (report finding 6, minor). |
| 7 | Mostly true on `main`, checked: unmapped codes pass the API's own message through. README line is a run-on (finding 7, low). |
| 8 | Fixed ("It happened.", no buttons); its test passes without the fix (finding 4, minor). |
| 9 | Not true on `main`, same evidence as 3. Accepted. |
| 10 | Fixed; fills guest-state fields too, with no log (finding 5, minor; not reachable with today's API). |

## Tests
All targeted runs passed after building four workspace packages with their own build scripts (`turbo run build` could not spawn processes here): unit 6/6, guest web 147/147 in 14 files, `tsc --noEmit` clean. Playwright e2e NOT RUN (not in the brief's list).

## Files changed
- `.review/plmn06-r1.md` (new)
- `.handover/plmn06-rev1.md` (new)

## Founder said
(nothing typed during this session)
