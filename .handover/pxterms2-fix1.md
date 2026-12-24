# pxterms2-fix1: the privacy words from pxterms2-chk

Status: finished

Ran as: model sonnet, effort medium, as the brief names. The session cannot confirm its own effort setting.
Kind: fix. No `## Founder said`: nothing was typed in the session.
Base: `claude/pxterms2-chk-x4x5y6` with `origin/main` merged in.

The check's report holds back what each line got wrong. It was read from the checking session's closing
message and then confirmed against the code.

## What changed

- **Major 1**, site `/privacy`: the keep time for removal requests now matches the nightly clean-up and the takedown policy.
- **Major 2**, site `/privacy/app`: what a person with a plan's link can see now matches the plan link's card.
- **Major 3**, site `/privacy/app`: two lines corrected and one row added to the keep-times table, for visits.
  One sentence added that a review keeps that its visit check passed.
- **Minor 1:** the terms and privacy links on web sign-in open in a new tab.
- **Minor 2:** the guest README names `/privacy/app/`.
- **Minor 3:** the phone's build log says what really happens with no address.
- **Minor 4:** the two lines now match the code.
- **Minor 5:** a table-bookings row added to "What we collect and why".
- **Minor 6:** both delete-account pages list the shared-bill part that is kept.
- **Minor 7:** `docs/ops/SITE-FORM-DELETION.md`, the hand step for deleting old website form entries.
- App notice is now draft 0.4, dated 24 December. `CONSENT_VERSION` is `2026-12-24`, because the website notice changed.
- One new site test for majors 1 to 3.

## Tests run (changed files and their neighbours only)

- Site, its whole small set (builds the site): `# tests 33`, `# pass 33`, `# fail 0`
- Web (sign-in, legal links, delete-account and neighbours): `Test Files  13 passed (13)`, `Tests  238 passed (238)`
- Phone (`src/shell`, `src/features/onboarding`): `Test Files  35 passed (35)`, `Tests  464 passed (464)`
- `astro check`: `0 errors`; site build `15 page(s) built`
- `tsc --noEmit` for web and phone: no errors. Lint of the site and the changed web and phone files: clean.

In a fresh checkout the site tests failed (18 of 33) until `pnpm install` and one `pnpm build` had run, then passed.

Not run: full suites, API and database tests, a browser, a real phone.

## Done when

- Start from the check branch and merge `origin/main`: done.
- Three majors fixed: done.
- Minors fixed if small: 1 to 7 done; 8, 9 and 10 left (below).
- Claims true to the code, no new promise: checked by reading the code, not against a running server.
- Tests of changed files and site build: done, pass.
- Hand-over written: this file.

## Known limits

- The web's own `/privacy` was not changed. It is a short summary and does not mention visits.
- `docs/legal/01-privacy-notice.md` was not changed. It still says everyone in a plan sees live vote totals,
  and does not say the organiser's name shows on the plan link or how long visits are kept. For the advocate.
- The deletion step for Netlify is by hand. Nobody is assigned to it.

## What is left

- A short check of the changed privacy lines.
- For Nilay or the advocate: minors 8 and 9 (words that come from the legal documents), the wording on
  events dated before we open, and the legal draft above.
- Minor 10 (a direct Community rules link on the phone): not done. It needs a new link and its own test.
- Rename the branch at landing: the repository's rule asks for `cloud/...`.

## STATUS.md line

pxterms2-fix1 (24 Dec): the three privacy majors from pxterms2-chk are fixed, with minors 1 to 7. Needs a short check, then landing.
