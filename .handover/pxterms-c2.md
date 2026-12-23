# pxterms-c2: second check of the terms pages and legal links

Status: finished
Model and effort: the model named in the brief; effort high

## What changed

- Added `.review/pxterms-c2.md` (the report) and this file. No product code, test or legal document was touched.
- `origin/claude/pxterms-fix1-cqoajf` (`cde5b55`) was merged with `origin/main` in a throwaway folder. That merge was not pushed.

Result: 0 blockers, 0 majors, 8 minors. Both majors from round 1 are closed.

## Tests run

With the branch merged into main at `c12aff4`:

- Web diff tests: `Test Files  34 passed (34)`, `Tests  428 passed (428)`
- Site: `# tests 26`, `# pass 26`, `# fail 0`
- Phone (build settings, onboarding): `Test Files  7 passed (7)`, `Tests  122 passed (122)`
- Type checks: web, phone and site exit 0
- Staging checks: 146 ok, 0 fail

With the branch merged into main at `2b0cc63`:

- Phone, wider set: `Test Files  25 passed (25)`, `Tests  337 passed (337)`

## Done when

- Fix branch merged locally with main, merge not pushed: yes.
- Are both majors closed: yes, both.
- Is any legal wording changed: no.
- Does any legal link still lead to the visitor's own machine: not on the web or the site. On the phone, only in a build made without `EXPO_PUBLIC_PRIVACY_URL` (older, minor).
- Diff tests and type checks run: yes, all pass.
- Report in `.review/pxterms-c2.md` with counts and the tests line at the top: yes.

## Known limits

- Not run: the full web suite, the first-screen size check, a Docker image build, a real phone, Safari, a screen reader, any deployed address.
- The guest sign-in form and the removal lines on the venue help page were not clicked through in a browser.
- The session gave this branch its name. The repository's rule asks for another form, so rename it when it lands.

## What is left

- Land `claude/pxterms-fix1-cqoajf`.
- Before `STAGING_LANDING_URL` is set: point the sign-in privacy links at the app's notice, `/privacy/app/` (finding 1).
- The other seven minors.
- Its own task: publish the community rules (`docs/legal/04`), which the phone asks people to agree to.
