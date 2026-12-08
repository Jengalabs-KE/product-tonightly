# ps115 rev1: hand-over

Status: finished
Model and effort: Opus 5.5, effort high
Branch: claude/ps115-rev1-a1-hzjs8c

What I did: I reviewed `oracle/ps115` against `cee1bae` (round 1) and wrote `.review/ps115-r1.md`. Result: 9 findings, 0 blockers, 1 major, 6 minors, 2 lows. Verdict: fix needed.

The major: the one phone reader now refuses numbers that contain invisible marks or non-ASCII spaces (no-break space, narrow no-break space, tab, left-to-right marks, zero-width space). Phones paste these from contact books and WhatsApp. The old api and the old contacts copy read them. So now web sign-in refuses such a pasted number, with the wrong message, and contact matching silently drops such contacts.

Round 1 was earned. The build "Done when" lines have tests, the builder pasted the targeted results, typecheck and lint, and the self-check and limits are there. The builder's two claims are true: the API database tests could not run, and the `sheet.test.tsx` case is red on the base too (checked by running it against the base files).

## Tests run (each wrapped in `timeout 900`)
- `pnpm install --frozen-lockfile`: the packages were installed, but pnpm exited 1 on "ignored build scripts" (esbuild, sharp). The tests ran anyway. I then ran `build` for ui-web, fixtures, analytics, geo, huddle-engine and payments, so the web and mobile tests could resolve them. Nothing of this is committed.
- `pnpm --filter @tonightly/contracts exec vitest run`: Test Files 4 passed (4); Tests 37 passed (37).
- `pnpm --filter @tonightly/web exec vitest run src/consumer/test/brand-assets.test.ts src/consumer/test/vote-reminder.test.ts "app/(consumer)/night/_tests/squareup.test.tsx"`: Test Files 3 passed (3); Tests 69 passed (69).
- `pnpm --filter @tonightly/mobile exec vitest run src/shell/__tests__/phone-links.test.ts src/shell/__tests__/phone-agreement.test.ts src/features/plan/__tests__`: Test Files 1 failed | 6 passed (7); Tests 1 failed | 106 passed | 2 skipped (109). The failure is `sheet.test.tsx > with no plan there is nothing to record into > Message them on WhatsApp opens the written message; They said yes is not saved and the sheet says so`. It is also red with the base versions of the changed files, so it is already red on the base.
- typecheck (contracts, api, mobile, web): all Done.
- lint (contracts, api, mobile, web): all Done.
- `TEST_DB_REUSE=1 pnpm --filter @tonightly/api exec vitest run test/ask-rungs.test.ts test/fix1-wire.test.ts`: fix1-wire passed (6 tests). ask-rungs could not connect (ECONNREFUSED 127.0.0.1:54422).
- Not run: `test/auth/sign-in.test.ts`, `test/auth/staging-seed-signin.test.ts` and `test/ask-rungs.test.ts`. They need the Supabase Postgres container, and there is no Docker daemon in this container. I read their phone inputs instead and checked them against the old and new readers.
- Extra checks: I compared the four old readers with the new one on 60 inputs, using a script in the scratchpad (not committed). I also drew cards with CJK, Arabic, emoji, Amharic and accented titles in a throwaway test, which I deleted. That test found the Arabic-script crash, which was already there before this change.

## Founder said

(nothing)
