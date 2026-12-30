# pxwalk16, check round 1 of 2: the 18 small findings of the website walk

Reviewed commit: `80aff2bae` on `claude/pxwalk16-tonightly-build-bltz4j`, against `origin/main` `467162255`. It sits straight on `main`.
Blockers: 0
Majors: 0
Minors: 4 (3 from this work or its papers, 1 that `main` has too)
Tests: pass
Verdict: may it land: **yes**

The checker did not write the code. Made-up data only. Nothing was sent anywhere.

## 1. The table, finding by finding

"Tried" means done in a browser or on a running build at this commit. "Read" means in the code only.

| # | The hand-over says | Found here | How |
| --- | --- | --- | --- |
| 1 | mended | True for the contact, on all four forms. Other rules with scripts off: minor 2 | tried |
| 2 | mended | True. The thank-you page is true opened directly and after a send; the form says there is no code; the README is right | tried, and read |
| 3 | closed already | **Only partly.** Minor 1 | tried, two builds |
| 4 | open | True: the same three of five do not open | tried |
| 5 | open | True: 6 of 6 broken | tried |
| 6 | open | The fixed 6am time is still there. The spacing was not measured | read |
| 7 | open | True, on all three pages | tried |
| 8 | open | True: the heading starts at 0 px | tried |
| 9 | open | True | tried |
| 10 | mended | True: four links, 44 px high, at 320 | tried |
| 11 | open | True: this store never answers "already on the list" | read |
| 12 | partly | True. The row leaves out one page: minor 4 | read |
| 13 | mended | True | tried |
| 14 | mended | True with scripts on. With scripts off: minor 2 | tried |
| 15 | closed already | True: no table cell is off the screen at 320 on either page, and a test holds it | tried |
| 16 | open | True | read |
| 17 | open | True | read |
| 18 | partly | True: the shared-bill line is there, the steps still fit the phone app only | read |

- **Counts:** the hand-over's 2, 5, 2 and 9 add up to 18. With minor 1 it is 1 closed, 5 mended, 3 partly, 9 open.
- **Rows:** all 11 rows it promises are in `docs/OPEN-ITEMS.md`. No other row was changed or lost. The one old row "18 minor findings" is rightly gone.
- **The walk's three majors** were not part of the task, and the hand-over says so. The first is mended: both pages and both sent messages say when Plansy opens. The two privacy majors were not forgotten: `.review/pxterms2-chk.md` looked at them, and `.handover/pxterms2-fix1.md` says they were fixed, with a test, before this work. That hand-over asked for a short check of the changed lines. I found no record of one, and did not do it here.

## 2. Each change

| Change | Does what it says, and nothing else? |
| --- | --- |
| Contact pattern | Yes. It agrees with the script's own rule on 1,500,000 made-up inputs, 148,440 of them good: 0 differences. No slow input found |
| Leaving the waitlist | Yes. On the real build the entry carries the two filled-in values and nothing typed before the choice. Both values are allowed by the database today. Every other request still asks both questions |
| Header links | Yes. The header covers no heading on any of the 15 pages. Wide screens are unchanged |
| Email line, removal page | Yes. The address is the public support address already on the site. The subject is the one the takedown policy asks for. It promises no time |
| Home page answer | Yes. The app's place page and event page both have "Report a problem", on phone and web |
| Thank-you page, waitlist line, README | Yes. The README's 49 tests and 12 checks are the real numbers |
| Test files one at a time | Yes. It only stops several builds writing to one folder at once |

No name, number or address that is not meant to be public. No AI vendor or tool is named.

## 3. Every changed word

All eight on the hand-over's list are plain and so. One place where they show is missing from the list: minor 3.

## Findings

1. **[minor] Finding 3 is closed for one kind of build only.** `apps/web/app/(consumer)/trending/page.tsx:22`, `apps/web/app/(consumer)/sources/page.tsx:20`; the table in `.handover/pxwalk16.md`.
   - Trigger: build the web app with a fixed site address and without the example setting, then start it with the setting. `/trending` and `/sources` answer 404, the other example pages open. Without a fixed address both open.
   - Why: the pages became per-request only because the layout reads the request, and it does not when the address is fixed. The note "Read on each request" in `apps/web/src/consumer/lib/config.ts` is wrong for that build.
   - Who meets it: staff with example data only. The staging build fixes no address, so it is right there.
   - Smallest fix: `export const dynamic = "force-dynamic"` on both pages, as `/view-as` has. Until then, the row below.
   - The fault tried: yes. The fix tried: no. On `main` too: yes.
2. **[minor] Two leftovers with scripts off are in the hand-over only, with no row.** `apps/site/src/components/forms/FormShell.astro`, `apps/site/src/pages/takedown/index.astro:39-43`.
   - Trigger, scripts off: an event dated in the past is taken, and the thank-you page says we will be in touch. Leaving the waitlist still needs both questions about a listing.
   - The hand-over says both under "Known limits", so nothing was dropped without a word. The register is where the next person looks.
   - Smallest fix: the row below. For the second, one sentence in the "Leaving the waitlist?" note on what to put in those two boxes.
   - Tried: yes. On `main` too: yes, both. The missing row is this work's.
3. **[minor] The contact message now also shows with scripts on.** `apps/site/src/components/forms/Field.astro:28`.
   - Trigger: rest the mouse on a contact field on any form. The browser shows "Add a phone number (like 0712 345 678) or an email address." as a tip. The words are true. The comment at line 19 says "Only used with JavaScript off", and word 8 on the owner's list says the same.
   - Smallest fix: take the `title` off in `forms.ts`, where the browser's own checks are switched off, or correct the comment and the list.
   - Tried: the `title` is there with scripts on; the tip itself was not photographed. On `main` too: no.
4. **[minor] The row for finding 12 leaves out a page.** `docs/OPEN-ITEMS.md`, the row "minor 12".
   - Trigger: read the row and mend what it names. `apps/site/src/pages/takedown-policy/index.astro:34` still says "Remove or correct this". So does `docs/legal/02-terms-of-use.md:69`, the source of the terms.
   - Smallest fix: name both files in the row (text below).
   - Tried: read. On `main` too: the words yes, the row no.

## 4. Tests

Tests: pass

- **Website tests:** `# tests 49` `# pass 49` `# fail 0` `# cancelled 0` `# skipped 0`
- **Whole website build:** `0 errors` `0 warnings` `0 hints`, `15 page(s) built`. Lint: exit 0.
- **Browser form checks:** 12 `ok`, 0 `FAIL`, exit 0.
- **Accessibility scan:** `No WCAG A/AA problems found.`
- **Two store files in `tests/unit`:** `Test Files  2 passed (2)`, `Tests  82 passed (82)`
- **Web tests** for the shared site pages, the terms and the address in use: `Test Files  3 passed (3)`, `Tests  16 passed (16)`
- **Web app build:** exit 0, twice (without and with a fixed address).

**Red without the change: yes, each one.** Nine changes were taken out one at a time. Each time `# pass 7` `# fail 1`, and the one that failed was the test for that change. The nine: header, field, form frame, home answer, store, removal page, thank-you page, the waitlist rule, the pattern. The three new browser checks fail on the source of `main`.

**No older test is weaker.** One browser check now waits for the words of the status line before it reads them. What it asserts is the same.

**Red runs here, setup only:** the browser package expects another browser build than the installed one, so it was pointed at the installed one from outside the repository. The first web build ran before its own packages were installed. On the source of `main`, two older browser checks failed because the pictures had not been made yet, and a third failed because it needs their entry.

**Look:** all 15 pages at 320 and 1440, light and dark: none wider than its screen, no script errors. Pictures looked at: home, removal page and thank-you page, the form after "Remove my waitlist details", and the waitlist form with scripts off, in all four or in three of the four; the venues page and the home answer at 320 only. At 320 the chosen text is cut in its list box, as the hand-over says. It can be used.

## Not checked

- How the website's host treats a plain form post, and its own spam check.
- The two older privacy majors' changed lines, against the code.
- Real phones, other browsers than the installed one, large text, a screen reader.
- The room between the back link and the yellow line (finding 6).
- The app's full test suites. Nothing in the apps was changed.

## Ready rows for `docs/OPEN-ITEMS.md`

New rows:

| walk, website (pwalk16), minor 3 | apps/web/app/(consumer)/trending/page.tsx, /sources/page.tsx; apps/web/src/consumer/lib/config.ts | Example data only: a web build with a fixed site address and without the example setting keeps these two pages closed when it is started with the setting. Fix: `force-dynamic` on both, as `/view-as` has. | minor |
| walk, website (pwalk16), minors 1 and 14, scripts off | apps/site/src/components/forms/FormShell.astro; apps/site/src/pages/takedown/index.astro | With JavaScript off, only the contact is checked: an event dated in the past is taken and thanked for. Leaving the waitlist still asks the two questions about a listing. | minor |
| pxwalk16-r1, #3 | apps/site/src/components/forms/Field.astro:28 | The contact message also shows as a mouse tip with scripts on; the comment says scripts off only. | minor |

In place of the row "minor 12":

| walk, website (pwalk16), minor 12 | apps/site/src/pages/terms/index.astro (section 8); apps/site/src/pages/takedown-policy/index.astro:34; docs/legal/02-terms-of-use.md:69; docs/legal/05-takedown-policy.md; the web app's copies of both pages | Terms and takedown policy name a button "Remove or correct this"; the app's button says "Report a problem". The home page is mended. | minor |
