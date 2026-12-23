# pxterms: the terms of use page

Status: finished
Model and effort: sonnet, medium (as set by the brief)

## What changed
- New web page `/terms`: `apps/web/app/(consumer)/terms/page.tsx`. The words of `docs/legal/02-terms-of-use.md`, title to section 14, with every [bracketed] gap left as written. "Draft" notice at the top. Readable signed out. Print styles hide the bars and use dark ink.
- The one change to what you see: the `[link]` after "privacy notice" is a link to `/privacy`. `/child-safety` and `/delete-account` are links only when `NEXT_PUBLIC_LANDING_URL` is set.
- Landing site `/terms/` already existed (`apps/site/src/pages/terms/index.astro`) but did not show the accepted version: line 12 said `const version = 'Terms of use, draft 0.3';`. Its closing line now also says `Version: TOU-1.` The phone's link (site of the privacy address + `/terms`, `apps/mobile/src/shell/config.ts:46-50`) lands there when the landing site serves the privacy notice.
- No legal wording changed. `SignIn.tsx` not touched.

## Tests
Both new tests failed first: the web one because the page did not exist, the site one with `terms page does not show TOU-1`. I also changed "18 or over" to "16 or over" on the page: the same-words test failed. Then I put it back.

Web, `app/(consumer)/terms`, `app/(consumer)/_lib/test`, `src/consumer/test/nav.test.ts`:

     Test Files  3 passed (3)
          Tests  217 passed (217)

Site, `pnpm --filter @tonightly/site test` (the package's whole small set; it builds the site):

    # tests 24
    # pass 24
    # fail 0

Web `tsc --noEmit` clean. ESLint on the new folder clean. Site `astro check`: 0 errors. The full suite was not run.

Checked in Chromium: signed out, 360 px wide, dark theme: status 200, no sideways scroll. Print to A4: 3 pages, black on white, no bars.

## Done when
- A test that failed first and passes now: yes (web page and site version mark).
- Type check clean: yes.
- Only a real phone can show (not claimed): that the phone app's "terms of use" link opens the page in the phone's browser on a real build; how it reads and prints in iOS Safari and Android Chrome; screen reader use.

## Legal links that lead nowhere, or to the wrong place
Lead nowhere:
1. Web sign-up "terms of use" (`/terms`): fixed by this task.
2. `[link]` after "community rules" in the terms: no page publishes `docs/legal/04-community-rules.md`, on web or site. Left as plain text.
3. `[link]` after "takedown policy" in the terms: no page publishes `docs/legal/05-takedown-policy.md`. The site's `/takedown/` is a request form, not the policy, so it is left as plain text.
4. Only where `NEXT_PUBLIC_LANDING_URL` is not set at build: the guest privacy notice link (`app/(guest)/_components/SignIn.tsx:21`), the venue sign-in privacy link and the venue takedown links (`app/(venue)/_lib/config.ts:19`) point at `http://127.0.0.1:5184`. I did not check what any deployment sets.
5. Only where `EXPO_PUBLIC_PRIVACY_URL` is not set: the phone's privacy and terms links point at the phone itself (`config.ts:33,48`). The app already logs the missing setting.

Wrong or weak:
6. Guest sign-in "Privacy notice" opens the website-forms notice (`/privacy`), not the app notice (`/privacy/app/`).
7. Guest sign-in shows no terms link and asks for no acceptance, although `/terms` says guests can join a plan.
8. Web sign-up's terms link opens in the same tab (`src/consumer/session/SignIn.tsx:242,282`), so what was typed is likely lost on the way back. For pxname: add `target="_blank" rel="noopener noreferrer"`.
9. The site's `/terms/` words differ from the document: the privacy, child safety, delete account and removal sentences are reworded, "from V1" reads "in a later version", "(privacy notice, section 8)" is missing, and the date is filled in where the document has `[date]`. Not changed here (no wording changes). Someone should say which text is the true one, because phone users may read this one.

Fine on inspection: web footer and no-account `/privacy`, `/me/privacy`, `/venues/terms` (web and phone), the site's footer, support and child safety links, the WhatsApp `/privacy` link (if its base address is the web app or the site).

## Shared file lines, not made (optional)
- `apps/web/app/(consumer)/sitemap.ts`, after the privacy line: `{ url: `${SITE_URL}/terms`, changeFrequency: "monthly", priority: 0.2 },`
- `apps/web/src/consumer/components/Nav.tsx`, after the Privacy footer link: `<Link href="/terms">Terms<LinkWait /></Link>`

## STATUS.md line
pxterms (23 Dec): `/terms` is on the web, word for word from docs/legal/02 ([TOU-1], marked Draft); the site's terms page names TOU-1. Open: no community rules or takedown policy page; the site's terms wording differs from the document.

## Known limits
- The page is written out by hand. A change to the document fails the test until the page is changed too.
- When the advocate approves the text, set `DRAFT = false`. The test says when.
- `origin/main` moved during the session (`a4d287dba`); not merged in.

## What is left
Items 2, 3 and 6 to 9 above.
