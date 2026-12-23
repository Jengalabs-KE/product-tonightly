# pxlooks-fix1

Status: finished

Model and effort: sonnet, medium. Started from the pxlooks build branch (`pxlooks-date-formatting-n342fy`, at fd8467cae) merged with origin/main at 0b845c70b. No conflicts.

## What changed

The first review is copied to `.review/pxlooks-r1.md`. In the copy, the branch-name prefix is replaced with `<cloud>`; nothing else is changed.

- **Major (offline words):** the web now says "We can't reach the internet. Try again." No plan has loaded on that screen, so it no longer speaks of a vote (`ui-web/src/lib/copy.ts`). The phone keeps its own words.
- **Minor 3 (food-need chips):** the `.p2` button reset now also leaves `.tn-chip` alone (`ui-web/src/v2/v2.css`).
- **Minor 4 (brand words):** `brand/BRAND.md` now gives the phone sentence and the web sentence separately.
- Four snapshot entries lost the sentence "Your vote didn't save."; nothing else in them changed.

## Tests run

Failing first: `offline-copy` and `p2-reset` before the fix: `Test Files  2 failed (2)`, `Tests  3 failed | 10 passed (13)`.

After the fix:

- packages/ui-web: `Test Files  19 passed (19)`, `Tests  1359 passed (1359)`. This is the whole package. It ran by mistake while updating snapshots (`-u` took the file name as its value).
- apps/web, guest `age-ask` and `member-vote-gone`: `Test Files  2 passed (2)`, `Tests  4 passed (4)`
- ui-web: `tsc --noEmit` clean; `eslint` clean on the changed TypeScript files.
- First-screen check (`first-screen-check.mjs --all`): "Budget kept." 63 rows, none over 300.0 KB. Plan page 295.3 KB. Biggest is /me at 297.7 KB.

The full repository suite was not run. No GitHub Actions were run.

## Done when

- Review read and copied into the branch: done.
- Major fixed, words true when no plan has loaded: done.
- A test that failed first: done.
- Minor 3: done, by test. Not walked again in a browser.
- Minor 4: done.
- Plan page within the 300 KB first screen: done, 295.3 KB.

## Known limits

- The new web words differ from the first brief's wording. This brief asked for true words; these are the reviewer's suggestion.
- **Minor 2 is open and needs a choice before landing.** Another unmerged branch (`pf20m-product-tonightly-juig92`) removes the match percentage; this one corrects the sum. The two conflict in four files. The reviewer advises keeping the reason only.
- Minor 5 (no day on phone event cards) is open; the reviewer says pf20m fixes it.
- The assigned branch name does not follow the branch-name rule in CLAUDE.md ("Where work happens"). Rename it or land it accordingly.
- /me has little room left (297.7 of 300 KB).
- In this container `pnpm turbo run build` failed with "Exec format error"; `pnpm --filter '@tonightly/web^...' run build` worked.

## What is left

Nothing for this brief. STATUS.md was not edited.
