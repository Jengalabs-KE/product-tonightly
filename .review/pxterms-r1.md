Round: 1
Findings: 8
Blockers: 0
Majors: 2
Minors: 6
Tests: pass

Reviewed: `origin/claude/pxterms-fix-ajdbsl` at `332840df0`, merged locally with `origin/main` at `bb73ac4fc` (clean merge, not pushed).
Reviewer: a fresh session that did not build this.

The new web page `/terms` is right. The two majors are around it: the site's own terms page, and other legal links.

## The musts

| Must | Result |
|---|---|
| The words match `docs/legal/02-terms-of-use.md` exactly | **Web: met.** All 59 headings, paragraphs and bullets are the same in a real browser, bold included. **Site `/terms/`: not met** (finding 1). |
| No legal wording changed | **Met.** The branch does not touch the document. On the site it only adds "Version: TOU-1." |
| The version shown is the version people accept | **Web: met.** The page takes the mark from the same constant that sign-up saves. The phone saves the same mark. **Site: not met.** It shows TOU-1 over different words (finding 1). |
| It says Draft while the document has open marks | **Met**, on both pages. |
| It reads signed out, on a phone and in print | **Met** in Chromium (below). |
| Nothing meant only for us is shown | **Web: met.** The advocate's notes and the document's review line are not in the page or its source. **Site: not met.** It lists our open questions (finding 1). |
| Every legal link on web and phone leads somewhere | **Not met** (finding 2). |

## Findings

1. [major] `apps/site/src/pages/terms/index.astro:123`, with `:9-15`, `:25`, and `apps/mobile/src/shell/config.ts:46-50`. **Two different texts now carry the same version mark.** The branch adds "Version: TOU-1" to the site's terms page, but that page does not have the document's words. The phone's "Read the Terms of use" opens `/terms` on the site that serves the privacy notice. The phone's own notes say that is the landing site. So a phone user can read one text and be recorded as accepting another.
   - Words that differ, leaving out how gaps and links are shown: "from V1" is "in a later version"; the child safety, takedown and delete-account sentences are reworded; "(privacy notice, section 8)" is missing; the date reads 8 December 2026 where the document has `[date]`.
   - The page also lists our open questions to the public ("They are: our registered office address; ... the limit on what we owe you; ..."). That list was there before this branch.
   - The new site test checks only the mark, so it passes over different words.
   - Fix: give the site page the document's words, as on the web, with the web's short Draft notice in place of the list. Give it the same line-by-line test. If that has to wait, take "Version: TOU-1" off the site page and make the phone open the web app's `/terms`.
2. [major] `apps/web/app/(guest)/_components/SignIn.tsx:21,136`, `apps/web/app/(venue)/_lib/config.ts:19`, used in `(venue)/_components/SignIn.tsx:110`, `claim/ClaimFlow.tsx:95` and `help/HelpPage.tsx:67,130`. **Five legal links on the web open the visitor's own machine.** They use `http://127.0.0.1:5184` when `NEXT_PUBLIC_LANDING_URL` is not set. Nothing in the repository sets it: `infra/staging/web.Dockerfile` and `infra/staging/compose.yaml` do not pass it, so setting it on the server alone would not help. The built files contain the local address. Affected: the privacy notice at guest sign-in and at venue sign-in, where we collect a phone number, and three links to the takedown form. This fault is older than the branch, but the brief makes it a must.
   - Fix: when the setting is missing, point both privacy links at the web app's own `/privacy`, and show the support email in place of the takedown link. Pass the setting through the Dockerfile and compose file for when the site has an address. Add a test that no page links to `127.0.0.1` when the setting is missing.
3. [minor] `apps/web/app/(consumer)/terms/page.tsx:17-18,118,137`. With the same setting missing, `/child-safety` and `/delete-account` are plain text. Not linking is the right choice, but a reader who types them on the web app gets "not found" (404, tried). The delete-account page is one the terms promise. Fix: comes with finding 2 once the site has an address.
4. [minor] `apps/web/app/(consumer)/terms/page.tsx:57`. "Our privacy notice [link]" opens "Privacy at a glance". That page says it is a summary and that the full notice comes before the public launch. So "privacy notice, section 8" in the terms has nothing to point at. The link's spoken name is "Privacy notice" while the screen shows "[link]", so voice control users cannot say what they see. Fix: link to the full notice (`/privacy/app/` on the site) when the site address is set, and make the spoken name contain the visible text.
5. [minor] `apps/web/src/consumer/session/SignIn.tsx:242,282`. The terms link opens in the same tab. Tried: type a number, tick the box, open the terms, press Back. The number and the tick are gone. This hits exactly the people who read before they agree. Fix: open in a new tab, as the venue terms link does. The open branch `claude/pxname-fix-745ml6` edits this file and does not fix this, so land that first.
6. [minor] `apps/web/app/(consumer)/terms/page.test.tsx:14,38`. The Draft notice cannot be switched off as the test stands. It counts `[TOU-1]` itself as an open mark. Tried with every gap filled: the test still demands Draft. With the brackets round TOU-1 removed too, the test file crashes. It fails on the safe side. Fix: leave the version mark out of the open-mark check, and read it with or without brackets.
7. [minor] `apps/web/app/(consumer)/terms/page.test.tsx:13,19-22`. The same-words test ignores bold. Taking the bold off "18 or over" passes. The page is right today. Fix: compare the bold parts too.
8. [minor] `apps/web/src/consumer/components/Nav.tsx:89`, `apps/web/app/(consumer)/sitemap.ts:22`. Only sign-up links to `/terms`. After joining, a person has no way back to what they accepted, and guests never see a link. Fix: add "Terms" beside "Privacy" in the footer, and the sitemap line. The builder wrote both lines in the hand-over.

## Older fault, not from this branch and not counted above

`apps/mobile/src/features/onboarding/screens/Phone.tsx:124` and `Name.tsx:78`. The phone asks people to tick "I agree to the Terms of use and Community rules". No page on the web, the site or the phone shows the community rules, and there is no link to them. People agree to a text they cannot read. I would rate it major. It needs its own task: publish `docs/legal/04-community-rules.md` as a draft page in the same way, and link it from the tick line and from "[link]" in the terms. `docs/legal/05-takedown-policy.md` is not published either.

## For Nilay or the advocate

- The document says to delete an account at "Settings → Privacy → Delete my account". The site says "Me, then Settings, then Delete my account". I did not check which one the phone matches. One of them should change.
- Guest sign-in shows no terms, though the terms say guests can join a plan. Should guests be shown them?

## What was tried

- **Signed out:** status 200, no console errors. It also reads with JavaScript off.
- **On a phone:** 320, 360 and 390 px wide, and 768 px, light and dark. No sideways scroll, 15 px text, contrast 16 to 1. The last line clears the tab bar.
- **Print:** A4 from the dark theme gives 3 pages, black on white, no menus, with the Draft line at the top.
- **Site `/terms/`:** built and opened at 320 and 360 px wide: no sideways scroll, Draft notice shown, and all four of its page links open. It prints to 5 pages.
- **Test strength:** changing one word, turning Draft off, or giving the phone another version each fails the web test, as it should.

## Tests

- Diff tests, web (terms, `_lib/test`, nav): `Test Files  3 passed (3)`, `Tests  217 passed (217)`
- Diff tests, site (whole small set): `# tests 24`, `# pass 24`, `# fail 0`
- Web, full suite: `Test Files  125 passed (125)`, `Tests  2080 passed (2080)`
- Phone (`src/shell`, `src/features/onboarding`): `Test Files  25 passed (25)`, `Tests  337 passed (337)`
- Type check: web and phone exit 0. Site `astro check` exit 0.
- Lint: the new web folder is clean, and so is the site package.
- First-screen check: pass. `First screens: 62 measured, 0 over 300.0 KB; biggest /plans/00000000-0000-4000-8000-000000000000 at 300.0 KB.` `/terms` is 216.2 KB. The plan page shows 300.0 KB on main too, so this branch did not cause it, but the next change to that page may fail the check.
- Not run: a real phone, Safari, a screen reader, the phone's link on a real build, and any deployed address.

Verdict: fix needed (findings 1 and 2)
