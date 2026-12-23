Round: 2
Findings: 8
Blockers: 0
Majors: 0
Minors: 8
Tests: pass

Checked: `origin/claude/pxterms-fix1-cqoajf` at `cde5b55`, merged locally with `origin/main`. The merge is clean and was not pushed.
Browser checks, builds and break-on-purpose checks ran on main at `2b0cc63`. Main then moved to `c12aff4` (bill split; only `STATUS.md` is touched by both), so the diff tests and type checks were run again on that. They pass on both.
Checker: a fresh session that did not build or fix this.

## The questions asked

| Question | Answer |
|---|---|
| Major 1: two texts under one version mark | **Closed.** In a real browser, all 59 headings, paragraphs and bullets are the same as `docs/legal/02-terms-of-use.md`, bold included, on the web `/terms` and on the site `/terms/`. The list of our open questions is gone. Both say Draft. |
| Major 2: five web legal links opened the visitor's own machine | **Closed.** Details below. |
| Is any legal wording changed? | **No.** Nothing under `docs/legal/` is touched. The site's terms page did change its words, but only back to the document's own. |
| Does any legal link still lead to the visitor's own machine? | **Web and site: no. Phone: yes, but only in a build made without its privacy address** (finding 2). |

How the links were checked:

- **Web, no site address:** 58 of 58 pages opened, 983 links, 0 to the visitor's machine. No built file holds the old local address.
- **Web, made-up site address:** 58 of 58 pages, 985 links, 0 to the visitor's machine. Sign-in and removal links go to that address.
- **Where they lead with no address:** both sign-ins open the web app's `/privacy` (opens, 200). Removal shows support@nucleus.business, the contact in `docs/legal/05`.
- **Site `/terms/`:** its four page links open (200).

## Findings

New in this round:

1. [minor] `apps/web/src/legal-links.ts:11`. **Once the site address is set, sign-in opens the wrong privacy notice.** It goes to the site's `/privacy`, which "covers this website and its forms" and says "We only collect what you type into our forms". The app's notice is `/privacy/app/`. The target is older than this branch and the setting is empty today, so nobody sees it yet. The phone's build notes (`apps/mobile/README.md`, `docs/store/eas-release.md`) name the same wrong page.
   - Fix: use `/privacy/app/` in both places **before anyone sets `STAGING_LANDING_URL`**. The phone finds `/terms` from the same address, so it still works.
2. [minor] `apps/mobile/src/shell/config.ts:33,48`. A phone build with no `EXPO_PUBLIC_PRIVACY_URL` points "Privacy notice" and "Read the Terms of use" at the phone itself, so they lead nowhere. Older than this branch. It is minor because the build steps say to set it and the app logs it when missing. The first web fault had neither.
   - Fix: stop a release build when the address is missing, instead of only logging it. Until the site has an address, use the web app's `/privacy`.

Still open from round 1. The fix left these out on purpose, and they are still true:

3. [minor] `apps/web/app/(consumer)/terms/page.tsx`. With no site address, `/child-safety` and `/delete-account` are plain text, and both give "not found" (404) on the web app. (Round 1, finding 3.)
4. [minor] `apps/web/app/(consumer)/terms/page.tsx:60`. "Our privacy notice [link]" opens "Privacy at a glance", a summary with no section 8, though the terms point to section 8. The spoken name does not match the "[link]" on screen. (Round 1, finding 4.)
5. [minor] `apps/web/src/consumer/session/SignIn.tsx:242,282`. The terms link opens in the same tab, so Back loses the typed number and the tick. Read in the code this round, not tried again. (Round 1, finding 5.)
6. [minor] `apps/web/app/(consumer)/terms/page.test.tsx:39`. The web test counts `[TOU-1]` as an open gap, so the Draft line cannot be switched off later. The site's new test gets this right; copy it. (Round 1, finding 6.)
7. [minor] `apps/web/app/(consumer)/terms/page.test.tsx:14,22`. The web test ignores bold. Tried again: taking the bold off "18 or over" still passes. The site's new test catches it. (Round 1, finding 7.)
8. [minor] `apps/web/src/consumer/components/Nav.tsx:89`, `apps/web/app/(consumer)/sitemap.ts:22`. No footer link or sitemap line for `/terms`. (Round 1, finding 8.)

## Older fault, not from this branch and not counted above

The phone asks people to agree to "the Terms of use and Community rules", but no page shows the community rules (`docs/legal/04`). Round 1 would rate it major, and I agree. It needs its own task. The takedown policy (`docs/legal/05`) is not published either.

## One question from round 1 is answered

Round 1 asked whether the terms or the site has the right path to "Delete my account". They agree. The phone has Settings, a Privacy group, then "Delete my account" (`apps/mobile/src/features/settings/Home.tsx:62`). Nothing needs to change.

## Do the new tests catch a break?

Each was broken on purpose, then put back.

| Break | Web test | Site test |
|---|---|---|
| Local address put back | fails, as it should | not relevant |
| One word changed | fails, as it should | fails, as it should |
| Draft line off | fails, as it should | fails, as it should |
| Bold taken off | **passes** (finding 7) | fails, as it should |
| Version mark changed | not tried this round | fails, as it should |
| Takedown link removed | not relevant | fails, as it should |

## Tests

On main at `c12aff4` with the branch merged:

- Web diff tests (legal links, terms, venue, guest, nav): `Test Files  34 passed (34)`, `Tests  428 passed (428)`
- Site, whole small set (it builds the site): `# tests 26`, `# pass 26`, `# fail 0`
- Phone (build settings, onboarding): `Test Files  7 passed (7)`, `Tests  122 passed (122)`
- Type checks: web exit 0, phone exit 0, site `astro check` `0 errors`
- Staging checks (`infra/staging/test-staging.sh`): exit 0, 146 ok, 0 fail
- Site lint: exit 0

On main at `2b0cc63` with the branch merged:

- Phone, wider set (`src/shell`, `src/features/onboarding`): `Test Files  25 passed (25)`, `Tests  337 passed (337)`
- Lint on the changed web folders: exit 0
- Web build with no site address, and with a made-up one: both exit 0

Not run: the full web suite, the first-screen size check, a Docker image build, a real phone, Safari, a screen reader, any deployed address. The guest sign-in form and the removal lines on the venue help page were checked as drawn parts and in the built files, not clicked through in a browser.

Verdict: ready to land. No blockers, no majors. Do finding 1 before the site address is set.
