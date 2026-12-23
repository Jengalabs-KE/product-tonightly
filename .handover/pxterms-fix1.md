# pxterms-fix1: terms of use pages and legal links, first fix

Status: finished
Model and effort: opus, medium

Started from `origin/claude/pxterms-fix-ajdbsl` at `332840df0`, with `origin/main` merged at `2b0cc63`. The first review is copied to `.review/pxterms-r1.md`.

## What changed

**Major 1: two texts under one version mark. Fixed.**
- The site's `/terms/` (`apps/site/src/pages/terms/index.astro`) now shows the words of `docs/legal/02-terms-of-use.md`: every line, in order, bold included, gaps in [brackets] as written. The document itself was not touched.
- The list of our open questions is gone. The page has the same short Draft notice as the web.
- Links on the page: privacy notice to `/privacy/app/`, `/child-safety`, `/delete-account`, and "Remove or correct this" to `/takedown/`. "Community rules [link]" and "takedown policy [link]" stay plain text, because no page shows them.
- Company details and email are written out on this page. Before, a build setting could change the email inside the terms.
- The phone's "Read the Terms of use" opens `/terms` beside the privacy notice, on the site or the web app. Both now have the same words. The phone was not changed.

**Major 2: five legal links opened the visitor's own machine. Fixed.**
- New `apps/web/src/legal-links.ts` is the one place that reads `NEXT_PUBLIC_LANDING_URL`. There is no local address behind it.
- With no site address: both privacy links open the web app's `/privacy`. The three removal links show support@nucleus.business instead (the contact in `docs/legal/05`).
- With a site address: the links go to the same site pages as before.
- The setting now reaches the staging build: `STAGING_LANDING_URL` in `staging.env.example`, `compose.yaml`, `web.Dockerfile` and `docs/ops/STAGING.md`. It is empty by default.

**Minors.** None fixed: they are outside the changed lines. Numbers 3 to 8 of the review stay open. The new site test does not have the faults of 6 and 7: it leaves the version mark out of the open-mark check, and it compares bold.

## Tests

The new tests failed first, for the right reason:
- Site: `# tests 26`, `# pass 22`, `# fail 4` (different words, the open-questions list, the missing links).
- Web: `Tests  8 failed | 2 passed (10)`, for example `expected [ 'http://127.0.0.1:5184/privacy' ] to include '/privacy'`.

Now, with main merged:
- Site (the package's whole small set, it builds the site): `# tests 26`, `# pass 26`, `# fail 0`
- Web (`src/legal-links.test.tsx`, `(consumer)/terms`, `(venue)/_tests`, `(guest)/_tests`): `Test Files  33 passed (33)`, `Tests  376 passed (376)`
- Web type check: exit 0.

Before that last merge of main:
- `infra/staging/test-staging.sh`: exit 0, 146 lines ok, no fail line.
- Site `astro check`: 0 errors. Lint on the site and the changed web files: clean.
- Web build with no site address: exit 0, and 0 built files contain `127.0.0.1:5184`. Web build with a made-up address: exit 0, and the address is in the browser files.
- Site `/terms/` in Chromium at 320, 390 and 1200 px: no sideways scroll, no console errors. Its four page links return 200.
- Taking the bold off "18 or over" makes the site's words test fail, as it should. Put back.

The full suite was not run (the brief's rule).

## Done when

- Start from the named branch and merge main: yes.
- Review read and copied in: yes.
- Every major fixed, each with a test that failed first: yes, both.
- No legal wording changed: yes. `docs/legal/` is untouched.
- Same version mark, same words: yes, on the web and the site, each held by a test.
- No steps to abuse anything: yes.

## Known limits

- With no site address, a removal request goes by email. The page keeps its "within 24 hours" promise, so someone must read that inbox.
- With a site address, guest and venue sign-in open the site's `/privacy/`, which says it covers the website and its forms. That target is not new. Check which notice is right before setting `STAGING_LANDING_URL`.
- A phone build with no `EXPO_PUBLIC_PRIVACY_URL` still points its legal links at the phone itself. The app logs this as a missing setting. Not changed.
- Venue and guest parts were tested as drawn pages, not clicked through in a browser.
- Not tried: a real phone, Safari, a screen reader, a Docker image build, any deployed address.
- The branch name was given by the session. The repository's rule asks for another form, so rename it when it lands.

## What is left

- Review minors 3 to 8.
- Its own task: publish the community rules (`docs/legal/04`), which the phone asks people to agree to, and the takedown policy (`docs/legal/05`).
- For Nilay or the advocate: the terms say "Settings → Privacy → Delete my account". The site's other pages say "Me, then Settings". One should change.
