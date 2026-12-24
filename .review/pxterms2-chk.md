# pxterms2-chk: one check of pxterms2-fix and pwfix-sitepages together

Round: 1
Findings: 13
Blockers: 0
Majors: 3
Minors: 10
Tests: pass

Checked: `pxterms2-fix-pnu7cf` at `cf9e26c30` and `pwfix-sitepages-jx186j` at `b8c556687`, merged with `origin/main` at `43482c62a`.
The merge is on this branch at `ec28b6f9d`. No product file was changed after it.
Checker: a fresh session that built neither branch.

This repository is public. As in the walk report, privacy faults are named here by page, line and severity. What each sentence gets wrong is in this session's closing message.

**Verdict: fix needed.** Three lines of wording on two privacy pages. Everything else can land as merged.

## The merge

- **Lines that clash in git: none.** The two branches change no file in common. Both merges were clean, in either order.
- "pxterms2's page wins" never had to be used: pxterms2 changed no privacy page. Both `/privacy` and `/privacy/app` on the site come from pwfix-sitepages.
- **Lines that clash in meaning: one pair.** `apps/site/src/pages/privacy/index.astro:90` (pwfix-sitepages) and the "Records" sentence of pxterms2's new policy page, `apps/site/src/pages/takedown-policy/index.astro:65` and `apps/web/app/(consumer)/takedown-policy/page.tsx:62`. They give different keep times for the same requests.
- **How to settle it:** pxterms2's page wins. It has the words of `docs/legal/05-takedown-policy.md`, and the code agrees with it. Change line 90 of `/privacy`. Not done here: it changes a notice, and this was a check.

## The questions asked

| Question | Answer |
| --- | --- |
| Do privacy links open the right notice? | **Yes.** Details below. |
| Are the pages' claims true to the forms and the app? | **Not all.** Three majors, and minors 4 to 7. |
| M1 (opening date) | **Closed.** Tried in a browser at 393 px: the date is above the form on `/organisers` and `/venues` and in both sent messages. `/organisers` says what happens to an earlier event. |
| M2 (site `/privacy`) | **Not closed.** The new text on what is collected and who receives it matches the forms and both stores. One line is still untrue: major 1. |
| M3 (site `/privacy/app`) | **Not closed.** The corrected lines on position, photos, keep times and deletion match the code. Two statements are still untrue: majors 2 and 3. |
| pxterms2's own findings (1 to 8 of `pxterms-c2`) | **1, 2, 3, 4, 6, 7, 8 closed. 5 still open**, left out on purpose (minor 1). |
| Community rules and takedown policy pages | **There, on web and site**, word for word, marked Draft. |

The walk held back what it saw in M2 and M3, so "closed" here means "true to the code", not "the same fault the walker saw".

How the links were checked:

- **Site build:** 12 pages, 15 different internal links, all open. The forms link to the website's notice. Terms, support and delete-account link to the app's notice.
- **Web build with no site address:** terms and delete-account open the web's own `/privacy` (200). No built file names the old local address.
- **Web build with a made-up site address:** terms and delete-account go to `/privacy/app/` on that address, never `/privacy`. Guest and venue sign-in were checked by the tests, not in the browser.
- **Phone:** with no address there is no link and the screen says so. The build notes name `/privacy/app/`.

## Majors

1. [major] `apps/site/src/pages/privacy/index.astro:90`. Privacy wording, a keep time. Details held back. Fix: the pair of lines above.
2. [major] `apps/site/src/pages/privacy/app.astro:174`. Privacy wording, who sees what. New in pwfix-sitepages. Details held back. Fix: one sentence.
3. [major] `apps/site/src/pages/privacy/app.astro:74` and `:118`, with a row missing from the "How long we keep data" table (from `:200`). Privacy wording, what is kept. Older than both branches. Details held back. Fix: two sentences and one table row.

## Minors

1. `apps/web/src/consumer/session/SignIn.tsx:261,266,305`. The terms and privacy links open in the same tab, so Back can lose the typed number and the tick. This is finding 5 of `pxterms-c2`. pxsignedout has landed and did not change it. Read in the code, not tried.
2. `apps/web/app/(guest)/README.md:149` still says the privacy link goes to `/privacy` on the site. It is now `/privacy/app/`.
3. `apps/mobile/src/shell/RootLayout.tsx:32`. The log for a build with no privacy address says "it will use localhost". For that address this is no longer true: there is no link.
4. `apps/site/src/pages/privacy/app.astro:152,173`. Two privacy sentences are less exact than the web's own `/privacy`. Details held back.
5. `apps/site/src/pages/privacy/app.astro:221`. Booking records now have a keep time, but the "What we collect and why" table has no row for bookings.
6. `apps/site/src/pages/delete-account/index.astro:56` and `apps/web/app/(consumer)/delete-account/page.tsx:59`. "We keep only these" leaves out one thing the app notice now lists. This is the walk's minor 18, now on two pages.
7. Site `/privacy`, on a normal (Netlify) build: nothing in the repository deletes old entries, and no written step tells a person to. The keep times depend on someone doing it by hand. Write the step down before the site opens.
8. Community rules, on web and site: two bullets under "Respect other people's work" show our own build notes ("From P2 step 2.4; not live yet: ..."). They are the document's words, so the page is right to show them, but they are not for readers. **For Nilay or the advocate.**
9. Takedown policy, on web and site: three statements do not match the product. The button is called "Report a problem", not "Remove or correct this". The site's form gives no reference number. The part on a paid data vendor is out of date since DECISIONS #46. All are the document's words. **For Nilay or the advocate.**
10. The phone asks people to agree to the "Terms of use and Community rules" but links only the terms (`Phone.tsx`, `Name.tsx`). The rules can now be reached from inside the terms. A direct link would be better.

Also seen, not counted:

- `/privacy/app` covers the phone app and plan links. People with an account on the web app, and venue staff, still have no full notice of their own (the walk's minor 16).
- The search text of `/venues` still promises WhatsApp requests without "once we open". The page itself says it.
- "An event dated before we open will not be shown to anyone" is new wording. No founder's rule for it was found. **For Nilay to confirm.**

## Do the new tests catch a break?

Each was broken on purpose, then put back. All six failed, as they should.

| Break | Result |
| --- | --- |
| One word out of the web community rules | fails |
| Web privacy link back to `/privacy` on the site | fails |
| Bold off "18 or over" in the web terms | fails (it passed before pxterms2) |
| "24 hours" changed on the site's takedown policy | fails |
| Opening date taken off `/venues` | fails |
| Phone's local privacy address put back | fails |

No test compares the two privacy pages with the code, so none could catch the three majors.

## Tests

All on the merged code:

- Site, whole small set (it builds the site): `# tests 32`, `# pass 32`, `# fail 0`
- Web, changed files and their neighbours (legal links, terms, rules, takedown, `_lib`, venue, guest, shared components, signed-out, screen-claims, pf27): `Test Files  62 passed (62)`, `Tests  839 passed (839)`
- Phone, onboarding and build settings: `Test Files  11 passed (11)`, `Tests  152 passed (152)`
- Site build: `15 page(s) built`, exit 0
- Web build, with no site address and with a made-up one: both exit 0
- Type checks: web and phone exit 0; the site's runs inside its build
- Lint of the site and of the changed web and phone folders: exit 0

Not run: the full web and phone suites, the API and database tests, a real phone, Safari, a screen reader, any deployed address. Privacy claims were checked by reading the code and the database steps, not against a running server. What Netlify records was not tested.
