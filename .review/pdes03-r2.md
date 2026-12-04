Round: 2
Findings: 3
Blockers: 0
Majors: 1

Reviewed: only the fix diff `git diff ecdab39a..c4eb8e4c` (part fix2, attempt 2), against round 1's findings
(`.review/pdes03-r1.md`) and the fixer's hand-over (`.handover/pdes03-fix2.md`). The rest of the branch was not
re-reviewed.

## Round 1's majors

1. No `key`: writes on different things shared one chain. **Fixed on both twins.** With no `key`, each write now gets
   its own chain (`#1`, `#2`, ...). Scratch attack on both cores: "no key, X fails while Y pending, Y ok" gives screen
   `{x:0, y:1}`, server `{y:1}`, a failure toast. "No key, Y fails, X ok" gives screen `{x:1, y:0}`, server `{x:1}`, a
   toast. Both match the server. Two new tests per twin cover these orders. But the fix opens a new case: see new
   finding 1.
2. Same key, newest fails while an older write is pending, older succeeds. **Fixed on both twins.** The chain is now
   kept until no write on that key is pending. Then the screen shows the newest write that succeeded, or the start.
   Attack: screen `{x:1}`, server `{x:1}`, one toast. Other orders on one key, all correct on both twins:
   - three writes, 1 ok, 3 fails, 2 fails: screen 1, server 1, toast
   - older fails after newer ok: screen 2, server 2, no toast
   - all three fail: screen 0 (start), toast
   - success in the middle (1 fails, 2 ok, 3 fails): screen 2, server 2, toast
   - 1 ok, 2 fails, 3 ok: screen 3, no toast
   - newest fails, Try again, ok: screen 1, server 1
   Two new tests per twin cover the main order and "all fail".
3. Web cold open painted white. **Fixed.** I built the web page and checked it before any script runs (see Tests).
   `apps/mobile/public/index.html` is the Expo 58.1.22 single-page template (`static/template/index.html`) with only
   these changes: `viewport-fit=cover`, two `theme-color` metas (light and dark), and a `page-colour` style. That style
   sets `#F5F6F8` on `html, body`, then sets `#17181C` in a `prefers-color-scheme: dark` rule, both in `<head>`. The
   values equal `themeColors.light.bg` and `themeColors.dark.bg` (the new `frame.test` case checks this). The light rule
   comes before the dark one. The root element, `%LANG_ISO_CODE%`, `%WEB_TITLE%` and the `expo-reset` styles are kept.
   I read `@expo/cli`'s `webTemplate.js`: it uses `public/index.html` when the file is there and only falls back to its
   own template when it is not, so the "single" output will use this file. `app.json` is unchanged, and `web.themeColor`
   is not set, so no third `theme-color` meta is added. `+html.tsx` is deleted, and nothing in `apps/` still uses it.
   Built page: `npx expo export --platform web` (output in a scratch folder outside the repo) wrote an `index.html`
   that is this template, with the title "Plansy", `lang="en"` and the three script tags added. I opened it in
   Chromium with every script blocked, so this is the first paint. In light, `html` and `body` were
   `rgb(245, 246, 248)` (`#F5F6F8`). In dark, they were `rgb(23, 24, 28)` (`#17181C`). Neither was white. I did not
   check the full sequence (splash colour, then the first screen) in a running app, and the committed `cold-open-*`
   shots are still the old white ones (round 1's finding 3 asked for a reshoot; the fixer named this as a known limit).

## New findings

1. [major] apps/mobile/src/shell/optimistic.ts:78 (same in apps/web/src/consumer/lib/optimistic.ts:60) With no `key`,
   two writes to the **same** value are now treated as unrelated. A screen with one value (for example a plan's RSVP:
   `useOptimistic(setRsvp, saveRsvp)`) has no reason to pass a key. Before this fix the shared chain handled this case.
   Now it gives a wrong result in normal use. Checked on both cores: the RSVP starts at "no". Tap "maybe", then "yes".
   "yes" succeeds, then "maybe" fails late. The helper reverts the "maybe" write to its snapshot, "no". Result: the
   screen shows "no", the server has "yes", and a toast says "Couldn't save that." Tapping its **Try again** saves
   "maybe" over the person's "yes" (checked: server ends on "maybe"). The doc line ("`key`: writes with the same key
   are to the same value") does not say that a key is needed whenever the same value can be written twice. Fix: make
   `key` required in `OptimisticOptions` and the `useOptimistic` signature on both twins, so every caller says which
   writes are to the same value (a single-value screen passes `() => "rsvp"`). Say so in the doc block. Then the no-key
   counter goes. Add a test per twin: same value, older fails after newer succeeds: screen and server agree, no toast.
2. [minor] apps/mobile/src/shell/optimistic.ts:147-159 (same in web :129-141) This was already wrong before the fix,
   and the fix did not make it worse. **Undo** reverts its own write by snapshot even when a newer write on the same
   key came after it. Checked: an undo write U (window open), then a plain write P on the same key. Tap Undo, then P
   succeeds. The screen shows the start value, but the server has P. The new `resolve(key)` call after Undo does not
   help, because P is still pending. Mixing undo and plain writes on one key is rare, so this is minor. Fix: on Undo,
   if a newer write on the key exists, do not run the snapshot revert. Remove U from the chain and patch the newer
   writes' snapshots, or make the rule plain: never mix undo and plain writes on one key. Add a test.
3. [low] docs/design/fix-2026-12-04/pdes03/README.md:20-22 This still says Expo ignores `app/+html.tsx` and suggests
   switching to "static" "where `+html.tsx` already does it". The file is now deleted and `public/index.html` does the
   job, so the note is out of date. Fix: replace the note with one line about `public/index.html`, and say that the
   `cold-open-*` shots still have to be retaken.

Not findings:
- `<meta httpEquiv="X-UA-Compatible">` in `public/index.html` is not a real HTML attribute name (it should be
  `http-equiv`). It comes from Expo's own template, unchanged, and only old IE read it. No effect.
- On one key, two writes that both succeed can reach the server in a different order than they were sent. The helper
  cannot know that order. This was already true before the fix and is not something the fix claimed.
- When the window closes after the screen has left, a failed undo-window call still reverts, and no toast shows. That
  is round 1's finding 5, not made worse.
- Tests: the fix only adds tests. No assertion was removed or loosened, apart from the `reskin` line that read the
  deleted `+html.tsx`. The new optimistic tests check round 1's exact orders on both twins. The new `frame.test` cases
  parse the HTML and compare it to the tokens.
- Rules: no secrets, personal data, hard-coded user paths, workflow changes or vendor names in the fix diff.

Tests run in this session (tip c4eb8e4c; `pnpm install --frozen-lockfile --config.strict-dep-builds=false` stopped on
"Ignored build scripts" (esbuild, sharp) after linking, as the fixer saw. I built `analytics`, `fixtures`,
`huddle-engine`, `geo`, `ui-web` and `services/payments` with `pnpm exec tsc -p tsconfig.build.json`; the web
typecheck needs the last two. Nothing from this is committed):
- apps/mobile `npx vitest run src/shell/__tests__/optimistic.test.tsx src/shell/__tests__/frame.test.tsx src/shell/__tests__/reskin.test.tsx`:
  ` Test Files  3 passed (3)`
  `      Tests  89 passed (89)`
- apps/web `npx vitest run src/consumer/test/optimistic.test.ts`:
  ` Test Files  1 passed (1)`
  `      Tests  15 passed (15)`
- `pnpm --filter @tonightly/mobile typecheck`: `tsc --noEmit && tsc -p tsconfig.node.json`, exit 0, no errors
- `pnpm --filter @tonightly/web typecheck`: `tsc --noEmit`, exit 0, no errors
- Scratch attack script (outside the repo, run with tsx). It loads the `createOptimistic` core from **both** files
  (they differ only in comments), and the results were the same for both:
  `R1-1 no key: X fails while Y pending, Y ok -> screen {"x":0,"y":1} server {"y":1} toasts ["Couldn't save that. Try again."]`
  `R1-2 no key: Y fails, X ok -> screen {"x":1,"y":0} server {"x":1} toasts ["Couldn't save that. Try again."]`
  `R1-3 same key: newer fails while older pending, older ok -> screen {"x":1} server {"x":1} toasts ["Couldn't save that. Try again."]`
  `key, 3 writes: 1 ok, 3 fail, 2 fail -> screen {"x":1} server {"x":1} toasts ["Couldn't save that. Try again."]`
  `key, older fails after newer ok -> screen {"x":2} server {"x":2} toasts []`
  `key, all fail (3) -> screen {"x":0} server {} toasts ["Couldn't save that. Try again."]`
  `key, success in the middle (1 fail, 2 ok, 3 fail) -> screen {"x":2} server {"x":2} toasts ["Couldn't save that. Try again."]`
  `key, newest fails then Try again ok -> screen {"x":1} server {"x":1} toasts ["Couldn't save that. Try again."]`
  `NO key, same thing twice (RSVP maybe then yes): older fails after newer ok -> screen {"x":0} server {"x":"yes"} toasts ["Couldn't save that. Try again."]`
  `NO key, same thing twice: older fails after newer ok, then Try again ok -> screen {"x":"maybe"} server {"x":"maybe"} toasts ["Couldn't save that. Try again."]`
  `key, P pending, U in window, P fails, Undo -> screen {"x":0} server {} toasts ["Removed",null,"Couldn't save that. Try again."]`
  `key, U in window then P, Undo U, P ok -> screen {"x":0} server {"x":2}`
  `undo, detach, window closes, call fails -> screen {"x":0} server {} toasts ["Removed"]`
  (In "1 ok, 2 fails, 3 ok" the fake server ends on 1 only because it applies writes in the order they settle. The
  screen shows 3 and no toast, which is right. That run is not listed above, because the result comes from the fake.)
- Built page: `npx expo export --platform web` passed. First-paint check in Chromium with scripts blocked: light
  `rgb(245, 246, 248)`, dark `rgb(23, 24, 28)`.
- Not run: the full suites (the brief does not allow them), lint, and the shots.

Tests: pass
Verdict: fix needed
