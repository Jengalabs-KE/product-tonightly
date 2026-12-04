# plmn08-fix1 hand-over

Status: finished

Model: sonnet, effort: medium. Attempt 1. Branch: claude/plmn08-fix1-a1-av9vcz.

## What I did

Checked each finding against the code on this branch (tip of main).

1. Undo with a newer write on the same key (pdes03-r2 minor 2): still true. Fixed in `optimistic.ts`. Undo no longer puts the start value back when a newer write is on the key. If that newer write later fails, it goes back to the value before the undone write. Test added.
2. Try again (pdes03-r1 minor 4a): still true. Tapping Try again now clears the failure toast at once, so a second failure shows a fresh toast. Test added.
3. Item 4b (a `key` on the toast so a second failure is announced and gets its own timer) is not done. No screen on the phone uses `toastProps` yet (grep found none), so there is no caller to fix. A `key` spread into JSX props gives a React warning, so the caller should pass `key={toast.id}`; that belongs with the first screen that uses it (outside my list).
4. TintedButton (pdes03-r1 minor 11): still true. Disabled is now the `surface-2` fill with a `text-muted` label and no press feedback. Pressed dims to 0.85 and scales, with the 120 ms press time. Test added (reads the source).
5. Night README (plnight2-r1 minor): still true. The Home safe bullet now says the first tap posts a chat line and notifies the crew, that a 409 and a 403/404 are refused without retry, that the card says "Your crew wasn't told.", and that the button reads "Check again" with one route call per tap.

## Files changed

- apps/mobile/src/shell/optimistic.ts
- apps/mobile/src/shell/standIns.tsx
- apps/mobile/src/features/night/README.md
- tests/unit/plmn08-fix1-optimistic.test.ts (new)
- tests/unit/plmn08-fix1-tinted-button.test.ts (new)
- .handover/plmn08-fix1.md

## Tests run

- `tests`: `pnpm exec vitest run unit/plmn08-fix1-optimistic.test.ts` first failed (3 failed), then after the fix: Test Files 1 passed (1), Tests 3 passed (3).
- `tests`: `unit/plmn08-fix1-tinted-button.test.ts`: Test Files 1 passed (1), Tests 2 passed (2).
- `apps/mobile`: `src/shell/__tests__/optimistic.test.tsx` (existing): Test Files 1 passed (1), Tests 20 passed (20).
- Typecheck of `apps/mobile` (`tsc --noEmit`): no errors in the files I changed. The package has many other errors here (workspace packages such as `@tonightly/analytics` and `@tonightly/fixtures` are not built in this session), so a clean whole-package count was not possible.
- Not run: mobile `components.test.tsx` and `reskin.test.tsx` (they stop on the same unbuilt workspace packages), so no test here draws TintedButton. No database, device or browser tests.

## Self-check against "Done when"

- Every finding is fixed with a test, or named below: yes.
- No file outside the list changed: yes.
- Hand-over pushed: yes.

## Known limits

- The TintedButton test reads the source text. It does not draw the button.
- `transitionProperty` and `transitionDuration` on the Pressable style rely on the phone and web runtimes supporting style transitions. This type-checks, but I did not see it on a device.

## What is left or risky

- Finding 3 (pdes03-r1 minor 5): an undo-window call that fails after the screen has gone shows nothing, and a pending undo call is lost if the app is killed. Needs a shell-level toast host and an AppState/`pagehide` flush, in files outside my list (RootLayout and the web twin). Not done.
- Finding 4b: the toast `key` (above). Not done; the caller passes `key={toast.id}`.
- Finding 5 (plslist-r1 minor): `docs/store/listing.md` lines 276 and 314 still say "Shared location: Yes". Still true: "We're here" sends no location (`useNightMarks.ts:3` and the API route say so). The fix is to answer No in both stores and correct the reason. That file is outside my list, so not done.
- The web twin of `optimistic.ts` has the same two bugs and is outside my list.

## Blocked on

Nothing.

## Founder said

(nothing yet)
