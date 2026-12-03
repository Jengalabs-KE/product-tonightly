# pui06 review, round 1: hand-over

Status: finished
Model: Opus 5.5 (claude-opus-5-5), effort high
Branch: oracle/pui06-rev1-a1, from oracle/pui06 at 2eea2056 (committed, not pushed, as the brief says)

## Result

Report: `.review/pui06-r1.md`. 7 findings: 0 blockers, 0 majors, 4 minors, 3 lows. Verdict: minors only. Under decision 144 this round is clean: review can stop here.

Round 1 was earned: the builder's hand-over has a definition of done with a test for each case, the pasted test, lint and build counts, and a self-check.

The minors, in short:
1. At desktop width the panel's Esc, Tab and "/" handlers act on the whole page, so they clash with page fields and with page modals opened beside the panel.
2. Focus drops to the page body when the focused control goes away or is disabled: the chip ×, send after the page clears the text, and going offline.
3. At 390 the close button is on the right and the mark is not in the header, unlike KIT.md. This is the kit `Sheet`, outside this row's files.
4. The "You're offline" / "Listening…" status region is added together with its text, so screen readers may not announce it.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: done.
- `vitest run test/tilly.test.tsx test/v2.test.tsx` (through the heavy-test gate): 2 files, 420 tests passed.
- `pnpm --filter @tonightly/ui-web typecheck`: pass.
- `eslint` on the changed source and test files: pass.
- Not run: a real-browser check, the full suite, the build, CI.

## Founder said

nothing
