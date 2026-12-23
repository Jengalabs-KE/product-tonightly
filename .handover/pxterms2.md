# pxterms2: legal links, community rules and takedown pages

Status: finished

Run as: sonnet, effort medium. Started from `origin/main` at `43482c62a`. No `## Founder said`: nothing was typed in the session.

## What was checked on main first
All items were still true: both sign-ins and the terms opened the website-forms notice (with a site address); a phone build with no address opened an address on the phone; `/child-safety` and `/delete-account` were 404 on the web; no `/terms` in the footer or web sitemap; the web terms test ignored bold and counted the version mark as a gap; no page showed the community rules or the takedown policy. Drafts exist: `docs/legal/04` and `05`.

## What changed
- **Privacy link (finding 1):** with a site address it is `/privacy/app/` (`apps/web/src/legal-links.ts`), never `/privacy`. With none it is the web app's `/privacy`. Phone build notes (`apps/mobile/README.md`, `docs/store/eas-release.md`) name `/privacy/app/`.
- **Terms link name (finding 4):** the link is now "privacy notice [link]", all of it, with no hidden label.
- **Phone with no address (finding 2):** no link; the screen says "The privacy notice is not linked in this build." and "The Terms of use are not linked in this build." (Create account and the name screen).
- **`/child-safety`, `/delete-account` on the web (finding 3):** new pages with the words of the site's two pages; a test fails when they differ. The terms link to the site's pages once it has an address, else to these.
- **Footer and sitemap (finding 8):** `/terms` in both. The web sitemap also lists the four other legal pages.
- **Web test (findings 6, 7):** bold is compared; the version mark is not counted as a gap.
- **Community rules and takedown policy:** `/community-rules` and `/takedown-policy` on the web and on the site, the user part of each draft word for word, marked Draft. Both terms pages link to them. No legal words written; `docs/legal/` untouched.
- Finding 5 (`SignIn.tsx`) left alone. No database step.

## Tests
New tests failed first, for example: `expected [ 'https://site.example.test/privacy' ] to include 'https://site.example.test/privacy/app/'`; `Cannot find module './page'` (rules, takedown); site `# pass 0 # fail 5`; phone `expected 'http://127.0.0.1:5184/privacy' to be null`.

Passing now:
- Web, terms, rules, takedown, `_lib`, legal links, venue, guest, nav, signed-out, screen-claims, pf27: `Test Files  56 passed (56)`, `Tests  845 passed (845)`
- Web, pf27fix, page-loading, press, page-fade: `Test Files  4 passed (4)`, `Tests  65 passed (65)`
- Site, whole small set: `# tests 31`, `# pass 31`, `# fail 0`
- Phone, onboarding and plansy-build: `Test Files  11 passed (11)`, `Tests  152 passed (152)`
- Type checks (web, phone), site `astro check` (0 errors), lint on changed folders: clean. `next build`: exit 0; the five web pages answered 200 in Chromium at 360 px with no sideways scroll.

The full suite was not run (the brief's rule).

The bold check (finding 7) passes on today's page, so it could not fail first on the page; a test with made-up lines shows it catches bold taken off. The version-mark rule (finding 6) is the same: shown on a made-up document.

## Changed existing tests
These asserted the fault, so their expected values changed; none was removed or loosened:
- `legal-links.test.tsx`: site privacy address is now `/privacy/app/`, plus a check it is never `/privacy`.
- `plansy-build.test.tsx`: a blank address now gives `null`, not the local address.
- `terms/page.test.tsx`: the allowed links are the new ones, and each must have a page.
- `screens.test.tsx`, `reskin.test.tsx`: now set a privacy address before loading (snapshots unchanged).

## Done when
- Each item has a test that failed first and passes now: yes, with the two notes above on findings 6 and 7.
- No existing test weakened: yes (list above).
- Hand-over lists what was not reached: below.

## Known limits
- With no site address, "privacy notice" opens the web's "Privacy at a glance", which has no section 8 although the terms point to it. The web has no full notice.
- The takedown draft speaks of a "third-party data vendor"; DECISIONS #46 replaced paid vendor data. Shown word for word. **For Nilay or the advocate.**
- The drafts carry gaps ([number], [address]) and "not live yet" notes; all shown as written.
- The takedown draft says "On any listing: tap Remove or correct this"; not checked that every listing has it.
- The four web pages copy text by hand; the tests catch drift.
- `/child-safety` on the web links "support" only when the site has an address (the web has no support page).
- Not tried: a real phone, Safari, a screen reader, a Docker build, any deployed address.

## Not reached / left
- Finding 5 (with pxsignedout). Finding 2's other idea, stopping a release build with no address, was not done: the brief asked to hide or say so.
- The branch name was given by the session; the repository's rule asks for `cloud/...`, so rename at landing.

## STATUS.md line
pxterms2 (23 Dec): community rules and takedown policy pages are on the web and the site, word for word from docs/legal and marked Draft; privacy links open the app's notice; a phone build with no address shows no legal link; `/child-safety`, `/delete-account` and `/terms` are reachable on the web. Open: finding 5; the web has no full privacy notice.
