Round: 2
Findings: 1
Blockers: 0
Majors: 1

Reviewed: the fix diff only, `git diff f4b30a1c cf392f5d -- apps` (commit 5b866ef4: `ask/page.tsx` heading back to
a straight apostrophe, two lines of `test/ask-page.test.ts`), read against
`apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts` and the page as it is on this branch (`page.tsx`,
`AskCard.tsx`, `model.ts`, `links.tsx`, `PlaceActions.tsx`, ui-web `TrustLabel`, `ExploreSourceLine`, `sourceText`)
and the finder's real wording (`services/agents/src/finder/router.ts` `introLine`, `noResultsMessage`;
`level1.ts` `NOTHING_YET`).

Is round 1's major fixed? **No, only its first part.** The heading now matches. Four other lines of the F-2 spec
still cannot pass against this page, whatever the API and the seed data hold.

1. [major] apps/web/src/consumer/e2e/specs/f02-home-and-ask.spec.ts:27 (round 1 finding 1, still open) The F-2
   end-to-end spec for the Ask page still fails for certain. Line by line against the page on this branch:
   - Line 24 `getByRole("heading", { name: "Tilly's pick" })`: **can now pass.** `page.tsx:79` writes
     "Tilly's pick" (straight). It passes only when Tilly answers `options`; a `no_results` answer draws
     "Closest we have".
   - Line 27 `getByText(/My pick: /)`: **cannot pass.** No web text says "My pick". Tilly's words come from the
     finder: `introLine` says "Here are N picks for ..." (router.ts:1030).
   - Line 37 `getByText(/Checked|Not checked/)` on the first card with an overline: **cannot pass** (not named in
     round 1). Every Ask card has an overline (`AskCard.tsx:11`, class `tn-t-overline`), so the check always runs.
     The only check time drawn is the source line "Found on X, checked 2h ago" (lower-case, `sourceText`), and the
     regex is case-sensitive. `CardView.checked` ("Checked ...") is built but not drawn (round 1 finding 7).
   - Line 43 `getByRole("link", { name: /Directions to / })`: **cannot pass.** The card's link is named
     "Directions (opens in a new tab)" (`AskCard.tsx:28` through `ButtonLink`, no aria-label).
   - Line 52 `getByText("Nothing in our listings matches all of that yet.")`: **cannot pass.** Tilly says "Nothing
     on our list yet for ..." (router.ts:1036) or `NOTHING_YET` "Nothing on our list yet for that. ..."
     (level1.ts:128).
   - Lines 40-42 and 44-47 ("Plan this", "Book" matched as part of "How to book", `Save <name>`, "Wrong or
     missing?", "Report a problem") can pass when the pick is one of our own records. Line 26 (under 3 seconds)
     now depends on the API's speed and was not measured.
   By the severity meanings this stays major: the promised F-2 check of the Ask flow cannot go green, and the
   fix part was not allowed to touch the spec (its hand-over says so). Suggested fix: one follow-up part with the
   spec file in its list: line 27 to Tilly's intro (for example `/Here (is 1 pick|are \d+ picks)/`, or drop it);
   line 37 to `/[Cc]hecked/` or draw `card.checked` on the card; line 43 to `/^Directions/`; line 52 to
   `/^Nothing on our list yet/`. Then run f02, weight and lowend-layout against the real API and seeded
   database before this merges.

Does the apostrophe change break anything else? No. Only `f02-home-and-ask.spec.ts:24` and `test/ask-page.test.ts`
look the heading up (searched `apps/` for "Tilly's pick", "Tilly’s pick" and `pick-h`). `weight.spec.ts` and
`lowend-layout.spec.ts` only open `/ask?q=rooftop%20for%206` and do not read the heading. The test's negative check
at `ask-page.test.ts:228` now looks for the escaped straight form, which is what React writes, so it still guards.

Round 1's minors (2 to 8) were not in the fix brief and are not re-raised; the fix diff did not make any of them
worse.

Test runs (this session, on this branch, base cf392f5d, after `pnpm install --frozen-lockfile` (it stopped only on
the ignored esbuild and sharp build scripts) and building the web app's workspace packages `fixtures`, `geo`,
`payments`, `ui-web` with `pnpm --filter ... run build`; `turbo run build` could not start a process here,
"Exec format error"):
- `pnpm --filter @tonightly/web exec vitest run test/ask-page.test.ts test/ask-tilly.test.ts`:
  `Test Files  2 passed (2)` / `Tests  56 passed (56)`.
- `pnpm --filter @tonightly/web typecheck` (`tsc --noEmit`): clean, no errors.
- `pnpm --filter @tonightly/web lint` (`eslint .`): clean.
- Not run: the browser e2e specs (f02-home-and-ask, weight, lowend-layout). They need a running API and a seeded
  database. Finding 1 is judged by reading the spec against the page, not by running it. No GitHub Actions.

Rules (`CLAUDE.md`): the fix diff holds no secrets, no personal data and no vendor mention; nothing touched `main`.

Tests: pass
Verdict: fix needed
