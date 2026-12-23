# pxterms-rev: first review of the terms page

Status: finished
Model and effort: as set in the brief, effort high. The model name is given in the session's closing message, not here.

## What changed
- New report: `.review/pxterms-r1.md`. Nothing else. No product file was touched, and the test merge was not pushed.

## Result
Blockers 0, majors 2, minors 6. Tests: pass. Verdict: fix needed.
- The new web page `/terms` is right: same words as the document, right version, marked Draft, reads signed out, on a phone width and in print.
- Major 1: the site's own `/terms/` page now also says TOU-1, but its words differ from the document. The phone's link is meant to open that page. It also lists our open questions to the public.
- Major 2: five legal links on the web (privacy notice at guest and venue sign-in, three takedown links) open `127.0.0.1` when the site address is not set. Nothing in the repository sets it, staging included. Older than this branch, but one of the musts.
- One older fault, not counted: the phone asks people to agree to community rules that no page shows. It needs its own task.

## Tests
- Diff tests, web: `Test Files  3 passed (3)`, `Tests  217 passed (217)`
- Diff tests, site: `# tests 24`, `# pass 24`, `# fail 0`
- Web, full suite: `Test Files  125 passed (125)`, `Tests  2080 passed (2080)`
- Phone (`src/shell`, `src/features/onboarding`): `Test Files  25 passed (25)`, `Tests  337 passed (337)`
- Type check: web 0, phone 0, site `astro check` 0
- Lint: the new web folder and the site package, clean
- First screen: `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.`

## Done when
The brief has no "Done when" list, so these are its asks:
- Review the branch merged locally with `origin/main`: done (`332840df0` on `bb73ac4fc`).
- Check each must: done, in the report's table.
- Diff tests, type check, first-screen check: done, all pass.
- Report only, in `.review/pxterms-r1.md`, with the counts and "Tests" at the top: done.

## Known limits
- Not checked: a real phone, Safari, a screen reader, the phone's link on a real build, and any deployed address.
- The plan page is at the 300.0 KB first-screen limit on main too. The next change to it may fail the check.

## What is left
- A fix round for the two majors, then a second review. Land `claude/pxname-fix-745ml6` before the fix to `SignIn.tsx` (finding 5).
- Two questions for Nilay or the advocate, in the report.
