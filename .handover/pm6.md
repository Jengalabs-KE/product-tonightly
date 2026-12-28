# PM6: landing page with a waiting list form

Status: finished (a draft on this branch only: nothing is published, deployed, posted or sent)

- Effort: high, as the row set. The model is the one the row set; it is not named here, because this repository takes no model or tool names.
- Started from `origin/main` at `27ffd33b4`. Main had not moved when the work ended.
- Work commit: `7cfc95f82`.
- The message guide is not approved by Nilay yet. The page follows its recommendations.
- The branch is the one this session was assigned. Its name breaks the naming rule in the repository's rules, so rename it when it is merged.

## Line for STATUS.md

## 28 Dec 2026: the landing page, rewritten from the message guide (pm6), a draft, not deployed

The home page of `apps/site` says only what the app does today, in light and dark. Its waiting list asks for a phone number or email and a yes, and saves nothing yet (one function, `saveEntry`). No database step. The guide still waits for Nilay. Details: `.handover/pm6.md`.

## What changed

- **Home page, rewritten:** the promise, a made-up example of a vote, the three messages, the doubts from the guide, and the form. "Plansy isn't open yet" is said plainly.
- **Removed:** the assistant, booking by us, events and listings, "checked today", prices, the 2027 date, allergy "hard rules", voice and WhatsApp asks, private votes, the referral queue. Eight unused files are deleted. The same claims are gone from the page title, description, share card and app manifest.
- **One place where today's app differs from the guide:** the guide says totals show "from 3 voters". Today's code shows them once you have voted (`packages/contracts/src/vote-totals.ts`). The page follows the code. Please fix the guide.
- **Brand:** v2 logo and colours, one blue button per screen, Figtree headings served from the site with its licence.
- **Form:** one field and one tick. No name, area or referral code. Storage is `saveEntry` in `apps/site/src/lib/waitlist.ts`. The test version keeps entries in memory only, and the page says nothing is saved. A too-fast send is asked to try again and is never shown as done.
- **Website privacy notice:** the waiting list row and retention line match the new form. The consent version is now `2026-12-28`.
- **Home page header and footer:** no links to the venue and organiser pages. Other pages keep them.
- **Two faults fixed on the way:** light pages showed a second, faint logo in the header, and in dark mode an information note was red.
- **Outside `apps/site`:** `docs/product/27-store-age-rating.md` named a deleted file, so two lines changed.

## Tests run

Only the tests for the changed files and those beside them. No full suite.

- `node --test` on `waitlist`, `screen-claims`, `forms`, `app-privacy` (builds the site) and `legal-docs`:
  `# tests 47` `# pass 47` `# fail 0` `# skipped 0`
- `vitest run tests/unit/store-age-rating.test.ts`: `Test Files  1 passed (1)` `Tests  8 passed (8)`
- Browser form test (`tests/e2e/forms.e2e.mjs`), against the dev server:
  7 lines `ok` (waiting list empty send; good entry says nothing was saved and nothing leaves the page; venue claim; event; takedown; no JavaScript; no console errors), 0 `FAIL`
- Accessibility (`tests/e2e/a11y.e2e.mjs`, every page, phone and desktop, light and dark): `No WCAG A/AA problems found.`
  Both browser tests ran from a temporary copy pointed at the installed browser. The test files are unchanged for this.
- `astro check`: `0 errors` `0 warnings` `0 hints`. `eslint .`: no output.
- Honest words, home page and its parts: `copylint: 29 files, 0 banned, 0 held, 0 waived, 0 to ask`
- Honest words, all of `apps/site/src`: `copylint: 42 files, 2 banned, 0 held, 0 waived, 0 to ask`. Both are old lines on other pages ("you were the only one left in", in `delete-account/index.astro` and `privacy/app.astro`). Not scarcity talk; not touched.

The old checks in `screen-claims.test.ts` for the removed sections are replaced by checks that the home page leaves out what the app does not do. `app-privacy.test.ts` now checks that the home page gives no date.

## Done when

| Line | Result |
| --- | --- |
| Works on a phone in light and dark | Yes, in an emulated phone at 390 and 320 px: no sideways scroll, theme from the device and from the button, the form flow in all four cases. **Not tried on a real phone.** |
| Loads under 300 KB | Yes: 38 KB over the wire, 74 KB uncompressed, 5 requests (local preview). |
| Passes the honest-words check | Yes for the landing page. Two old hits on other pages, above. |
| Nothing deployed | Yes. |

## What changes if Nilay chooses otherwise (guide, section 9)

| Choice | Page as built | If he picks otherwise |
| --- | --- | --- |
| 1. Signature line | "Everyone's in." and "From maybe to it's on." | "Tonight, sorted.": change the heading, page title, share card, footer, manifest and two tests that look for the heading |
| 2. The assistant in this month's content | Left out, and booking by us too | Add a block only after it answers on the test site and real venues can be booked; loosen the check in `screen-claims.test.ts` |
| 3. Swahili and Sheng | English only | Add a line such as "Form ni gani leo?" after a Nairobi speaker checks it |
| 4. What a viewer should do | "Join the waiting list" | No call to action: remove the form section, the two buttons and the footer link |
| 5. Food needs | Not mentioned | Mention them only with careful words, once places carry confirmed food data |

## Known limits

- The page saves nothing. Before it goes live it needs a real store behind `saveEntry`, a domain and the name check (guide, choice 4).
- The older, longer waitlist (area, persona, referral code) still exists in `lib/forms`, `apps/site/supabase/` and `supabase/migrations/20261130101000_b08_11_b05_site_forms.sql`. No page uses it. A real store needs it changed to one field, or removed.
- The venue and organiser pages were not rewritten. They still speak of events, booking requests on WhatsApp and opening in 2027. They need their own check before anything goes live.
- Canonical and share-card links still point to `plansy.netlify.app`, which was in the old draft.
- The share card is not in Figtree (its drawing tool cannot read the font file).
- The one-line promise keeps "tonight?", as the guide writes it.

## For Nilay

1. How long do we keep a waiting list contact? The website notice says up to 12 months after opening. `docs/legal/01` and `07` say 90 days after launch. Nothing was changed on this.
2. The form's consent words are new and differ from the draft wording "C-WL v1" in `docs/legal/07` (which names an area and a second marketing tick). Approve one.

## What is left

Nilay's approval of the guide and the page, PM8's check of every claim in the finished app, then the store, domain and name check.

## Founder said

Nothing was typed in this session.
