# pwfix-sitepages

Status: finished
Ran as: sonnet, effort medium (as briefed)

## What changed (apps/site)

- M1: `/organisers` and `/venues` now say at the top, before the form, that Plansy is not open yet, with the date words from the questions on the home page. The sent message says it too. `/organisers` says an event dated before we open will not be shown to anyone. Sentences that promised something now ("it goes live", "your page is yours to edit") now say "once Plansy is open".
- The date words live in one place, `OPENS` in `src/lib/company.ts`. The questions section uses it too.
- M2: privacy fault, details held back. Found and fixed.
- M3: privacy fault, details held back. Found and fixed.
- The website notice's date and consent version are now 2026-12-23.

## Tests run

- `node --test --experimental-strip-types tests/*.test.ts` (apps/site, both test files):

      # tests 27
      # pass 27
      # fail 0

- `pnpm build` (apps/site): `13 page(s) built`, `[build] Complete!`
- `pnpm typecheck`: `0 errors, 0 warnings, 0 hints`
- `pnpm lint`: no findings.
- Looked at `/organisers` and `/venues` at 393 px: the new words show near the top.

Not run: the full suite, the browser checks (`e2e`, `a11y`).

## Done when, line by line

- M1, when Plansy opens, near the top: done.
- M1, in the sent message: done (with scripts on; see limits).
- M1, what happens to an event dated before that: done.
- M2 and M3, claims read against the site's forms and the app, untrue or missing things fixed: done.
- Tests of changed files, site build: done.

## Known limits

- "An event dated before we open will not be shown" follows from the app not being open. No separate rule for such entries was written by the founder; please check the wording.
- Without scripts, a send ends on `/thanks`, which does not say when Plansy opens (walk report minor, not in this task).
- The privacy wording was checked against the code in this repository, not against a running host or server settings. A lawyer has not read it.
- The walk report held back the details of M2 and M3, so I cannot say the faults I fixed are the ones the walker saw. Please walk both pages again.

## What is left

- Walk `/organisers`, `/venues`, `/privacy` and `/privacy/app` again.
- `docs/legal/01-privacy-notice.md` was not changed.
