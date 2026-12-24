# pwfix-chk-o: hand-over

Status: finished

Kind: review. Model and effort: the ones the brief set, effort high. No helpers.

One check of the last wording repairs, web and phone, merged with `main` at `b474be546`.
**Ready to land from this branch: no blockers, one major found and fixed here, eight minors.** Report: `.review/pwfix-chk-o.md`.

## Founder said

Nothing was typed by Nilay in this session.

## What changed

- **Merge:** both branches with `origin/main`. No clash, in lines or in meaning.
- **Must (a), fixed here:** with none of the WhatsApp settings, the venue pages now show nothing about claims or WhatsApp, and no error. New public route `GET /venue-claims/open`. The web asks it on every visit, and hides those parts on a no or no answer.
- **Must (b):** already met. Nothing to change.
- Five saved pictures of the booking page now match the web branch's new page. A few venue tests know the new setting.

## Tests run

- Web: `Tests  2901 passed (2901)`
- Phone: `Tests  2507 passed | 2 skipped (2509)`
- Server with its database, three parts: `Tests  800 passed (800)`, `Tests  841 passed | 9 expected fail (850)`, `Tests  782 passed (782)`
- WhatsApp module with its database: `Tests  112 passed (112)`
- Contracts `378 passed (378)`, phone kit `1367 passed (1367)`, web kit `1405 passed (1405)`, agents `2747 passed (2747)`
- Type checks clean. Lint on changed files clean. First screens: 67 measured, 0 over 300 KB.

## Done when

- Both branches merged with main and pushed, each clash said: done, there were none.
- Each item checked: done for the twelve these branches hold. The other numbers of pwfix1 to pwfix36 are later tasks.
- Square up after a refused payment on web, phone and server: right, by code and tests.
- Must (a): done, fixed, and tried in a browser with the API running without the settings.
- Must (b): done, tried in a browser. No question, nothing sent, no row stored.
- Tests, database tests, type checks, first-screen check: done, pass.
- Report: done.

## Known limits

- Nothing was tried on a phone. Square up was not walked in a browser.
- The live server's settings were not looked at.
- The claim parts follow `WA_WITH_API` only. `WA_ENABLED` must be on too, or a WhatsApp message gets no answer.

## Left

- Land: database step `20261224070600` first, then the API, then web and phone. Rename the branch when landing (rule 8).
- The eight minors in the report.
