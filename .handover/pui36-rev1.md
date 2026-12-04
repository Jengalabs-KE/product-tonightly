# Hand-over: pui36 review, round 1

Status: finished
Model and effort: opus, high

## What I did

Reviewed `oracle/pui36` at be07d6fe9f256fef5447cd7c79080165fd2a7191 against `origin/main` (merge base e5260c04).
Report: `.review/pui36-r1.md`.

Result: 9 findings, 0 blockers, 1 major, 5 minors, 3 lows. Verdict: fix needed.

- The one major is the build brief, not the code: its "Done when" was "0.4" (the plan table's size column), so it had
  no test per edge case. The builder tested to the plan row's own line instead. The fix is to regenerate the brief's
  "Done when" from row 133.36's test column. No code change is needed for it.
- Minors: the web tab stop is an index and goes stale after a search or a change of choice; area search misses
  "langata" and the iPhone curly apostrophe; nothing shared works out Nairobi days (midnight, month end, device time
  zone), so `pex41` and `pex42` would each write it; the stories are not in the gallery; the refusal notice pushes the
  rows down under the finger.
- Lows: no feedback on tapping "Near me" while location is off; "Areas" is not a heading on the phone; arrow keys move
  focus without checking (manual activation).
- Checked against the React Native source: `Pressable` blocks a tap only on `disabled`, not on `aria-disabled`, so the
  refused rows still show their reason on a real phone.

## What ran

- `pnpm install --frozen-lockfile --config.strict-dep-builds=false`: exit 0.
- `packages/ui-web` `vitest run test/pickers.test.tsx`: `Tests  66 passed (66)`.
- `packages/ui-native` `vitest run test/pickers.test.tsx`: `Tests  60 passed (60)`.
- `tsc --noEmit` in both packages: pass. eslint on the changed files in both packages: pass.
- Not run: the full suites (not asked), a phone or simulator (none here), the shots script.
- No CI, no `gh workflow`, no change outside `.review/pui36-r1.md` and this file.

## Founder said

Nothing.
