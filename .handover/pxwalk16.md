Status: finished

Ran as: the model the brief set, effort high. The name is left out, so that no AI vendor or tool is named in a file. No helpers.
Started from `467162255` (still the tip of `origin/main` when I finished).

## The 18 small findings of `.review/pwalk16-r1.md`, on today's code

Count: 2 were closed already, 5 are mended now, 2 are partly closed, 9 are still open. None was simply untrue. 11 rows are back in `docs/OPEN-ITEMS.md` (the 9 open and the 2 partly closed).

| # | Finding, short | Today | Since which commit, and the test | If left, why |
| --- | --- | --- | --- | --- |
| 1 | Without scripts, a wrong contact is taken as sent | mended | this work: `walk-small.test.ts` (pattern; all four forms), browser check "a contact we could not use is not sent" | |
| 2 | Thank-you pages; no referral code without scripts; README wrong | mended | this work: `walk-small.test.ts` (thank-you page; no-code line). The not-sent page is still reached only from the local server, which misleads nobody | |
| 3 | Two example pages stay closed when built without the setting | closed already | `d6cfd0ac1`. Checked on a build made without the setting and started with it. No test holds these two pages directly; `apps/web/test/address-in-use.test.ts` holds that the layout reads each request | |
| 4 | Three of five example places do not open | open | seen again | example data in `packages/contracts`, not my files |
| 5 | Example photos are broken | open | seen again, 6 of 6 | web app or example data, not my files |
| 6 | Example "6am" times; back link touches the yellow line | open | seen again (1 px at 393) | same files, not mine |
| 7 | A closed page names itself in the tab | open | seen again | web app, not my files |
| 8 | Staging page has no side margins | open | seen again | web app, not my files |
| 9 | Staging: a badly formed code gets one raw line | open | seen again | web app, not my files |
| 10 | Phone header has no menu | mended | this work: `walk-small.test.ts` (links), browser check "phone header" | |
| 11 | A second waitlist sign-up gets a second code | open | read in the code; the local server does say "already on the list" | on the Netlify build it needs the database store: a database step |
| 12 | Button names that are not in the app | partly: home page mended | this work: `walk-small.test.ts` (report button) | terms page is not part of this work; takedown policy follows `docs/legal`, and both have web copies |
| 13 | Removal page gives no other way to reach us | mended | this work: `walk-small.test.ts` (removal form) | |
| 14 | Leaving the waitlist asks for a listing | mended | this work: `walk-small.test.ts` (leaving), browser check "asks for no listing" | |
| 15 | Privacy tables cut off on a phone | closed already | `9da3f1079`; `app-privacy.test.ts`, "every table cell has its column's name as its label" | |
| 16 | App privacy notice differs from the web app's page | open | read in the code | web app file, and legal words for the owner and advocate |
| 17 | Child safety page names a report reason a person's report lacks | open | read in the code | the web app holds a word-for-word copy, held by a test; that copy is not my file |
| 18 | Delete-account steps fit the phone app only | partly: the shared-bill line is there | line added in `884ffc8eb`; no test holds it on this page | the rest needs the same web copy changed |

Not part of this task: the walk's three majors. The one about "not open yet" reads as mended on today's pages. The two privacy majors have no row in `docs/OPEN-ITEMS.md` and I did not check them: somebody should.

## What changed (all in `apps/site`, plus the register)

- Contact fields carry an HTML pattern with the same rule as the script, so a browser with scripts off refuses a contact nobody can answer.
- Removal page: "What should we do?" comes first. For leaving the waitlist, the questions about a listing are put away; the entry is filled with "Waitlist details" and "It's about me". No database change: same columns, same allowed values.
- Header: on screens under 900 px the four links have a row of their own. The pages under it start lower.
- Thank-you page, one home page answer, one line on the waitlist form, one line on the removal page: words below.
- README: two sentences about scripts off corrected, the check counts updated.
- `package.json`: the test files now run one at a time (see "Red runs").

## Every changed word, for the owner

1. Header, narrow screens: "How it works", "Venues", "Organisers", "FAQ" now show (words unchanged, new place).
2. Waitlist form, scripts off, new: "With JavaScript off, you join the list but get no referral code."
3. Removal page, new: "Form not working? Email [the support address] with "Takedown" in the subject." The subject is the one the takedown policy already asks for. No time is promised in this line. Note: the policy draft says 24 hours; the support page says replies within 5 working days.
4. Thank-you page, small heading: "Sent" is now "Forms".
5. Thank-you page, title: "Thanks, we've got it." is now "Thank you."
6. Thank-you page, text: "We'll be in touch. You can close this page, or head back to Plansy." is now "If you just sent one of our forms, we have it and we'll be in touch. If you did not send one, nothing was sent from this page."
7. Home page answer: "Spot a mistake? Tap "This is wrong" in the app." is now "Spot a mistake? Tap "Report a problem" on the listing in the app."
8. A browser with scripts off now shows our existing contact message, "Add a phone number (like 0712 345 678) or an email address.", after its own.

## Tests run (on the final files)

- Website unit and build tests (`pnpm test`): `# tests 49` `# pass 49` `# fail 0` `# cancelled 0` `# skipped 0`
- Whole website build with its type check: `0 errors` `0 warnings` `0 hints`, `15 page(s) built`
- Lint: exit 0
- Browser form checks (`forms.e2e.mjs`): 12 `ok`, 0 `FAIL`, exit 0
- Accessibility scan (`a11y.e2e.mjs`): `No WCAG A/AA problems found.`
- `tests/unit/store-age-rating.test.ts`: `Tests  8 passed (8)`
- Word check (`copylint.py scan apps/site/src`): `2 banned`, both in deletion sentences this work did not touch ("only one left in").
- Look: all 15 pages at 320 and 1440 wide, light and dark: none wider than its screen, no script errors. Removal page with the waitlist choice, the home answer and the form with scripts off looked at in the same four.
- Web app, for findings 3 to 9 only: built once, unchanged, and looked at locally with the example settings off and on. Its own tests were not run: nothing of it, and no site file its tests read, was changed.

New tests are red without their change: with the old source, the new file failed 8 of 8 (with the two new names stubbed so it could load) and the three new browser checks failed. With only the waitlist rule taken out, its test failed.

### Red runs, and their causes

- First run of the unit tests: 10 failed with "Cannot find module .astro/renderers.mjs". Three files built the site at once into one shared folder. They now run one at a time.
- One older browser check ("6th send is rate limited") failed once, on the old source. It waited for the status line, which is always on the page, and could read it before the answer. It now waits for the words; what it asserts is the same.
- The first phone header check found the taller header covering the page at 320; the links were fitted to one row and the room under it corrected.
- Setup only: the browser check package expects another browser build than the installed one, so it was pointed at the installed one from outside the repository.

## Done when

- The table and the counts are in this file: yes.
- Every finding is closed or has its row: yes (7 closed; 11 rows, 2 of them for partly closed findings).
- Pushed: yes.
- No test is still running: yes, no test or preview server is left.

## Known limits

- The host's own handling of a plain form post was not tested.
- With scripts off, the other form rules (for example an event date in the past) still do not apply, and leaving the waitlist still asks the two listing questions.
- At 320 the chosen text "Remove my waitlist details" is cut inside its list box. The box is as it was; the note above it says the words in full.
- With large text the header links wrap and the header grows. Checked up to double size: nothing is covered. The home page is wider than 320 at double size, as before this work.
- The assigned branch's name does not follow the repository's branch-name rule. Rename or fast-forward when landing.
- `STATUS.md` was not touched: not one of my files.

## What is left

The 11 rows in `docs/OPEN-ITEMS.md`. Findings 4 to 9 are one small piece in the web app and example data; 12, 17 and 18 one piece in both copies of the pages; 11 and 16 wait for a database step and for the owner.
