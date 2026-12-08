Round: 1
Findings: 16
Blockers: 0
Majors: 3

Reviewed: `git diff ad6fffae...94cc8b7e` (oracle/pdes03 against main), against `docs/design/FIX-SPEC-2026-12-04.md`
(oracle/plansy-design-audit-mac), section `## pdes03` and the System rules. Shots judged: the 28 before and 28 after JPEGs
in `docs/design/fix-2026-12-04/pdes03/` (where the spec asks for them). There is no `.shots/pdes03/` folder; that is
not a finding, since the spec names the docs folder.

Was round 1 earned (decision 144 (6))? Yes, with one low note (finding 15). The hand-over has a self-check that maps
each acceptance item to a named test, pasted test count lines for mobile and web, a named list of the 3 failures that
were already there before this change, and known limits. Lint and typecheck are only stated as "pass", with no output
pasted.

What works: Plans has no party bar and no light strip in dark. Error, not-found and offline use the agreed words and
kit parts, and their handlers are tested. The kit-only scan is a helper that runs no tests itself, covers `src/shell`,
and catches off-scale spacing. `Screen` has one `header` API that collapses on scroll, with up to two buttons. The tab
bar floats, and Plans, Activity and Me get the 64 + safe area + 16 inset. The splash now waits for readiness, with no
timer. The tests are not weakened: the three changed assertions follow copy and behaviour the spec changes. I found no
personal data, secrets, hard-coded paths, workflow changes or vendor names. The preview port is 5186, and the script
kills no process.

1. [major] apps/mobile/src/shell/optimistic.ts:76 (same in apps/web/src/consumer/lib/optimistic.ts:58) With no `key`
   option (it is optional, and the doc example treats it as extra), every write on the hook shares one chain `""`. So
   two taps on different things interfere. Checked with a script against the shared core:
   (a) save X, then save Y. X fails while Y is pending, then Y succeeds. The screen shows X saved, the server does not
   have it, and no toast appears (the failure is swallowed at line 98, then cleared at line 93).
   (b) save X, then save Y. Y fails. The helper reverts X (chain[0]), which the server then saves, and leaves Y showing
   as saved, which the server refused.
   This is a wrong result in normal use, from the helper every screen is told to use. Fix: when no `key` is given, give
   each run its own key (for example, a counter), or make `key` required. Add the two cases above as tests on both
   twins.
2. [major] apps/mobile/src/shell/optimistic.ts:98-102 (same in web :79-82) Same key: the newest write fails while an
   older write is still pending. The helper reverts to the value before the older write and deletes the chain. When the
   older write then succeeds, it is ignored (line 90). Checked: X on (pending), then X off (fails), then the first call
   succeeds. The screen shows off, the server has on, and the toast says the save failed. A double tap on a vote or
   save on a flaky network is enough to cause this. The docstring's promise ("back to the last one the server
   confirmed") is not met, because the older value was never confirmed when the revert ran. Fix: on the newest failure,
   while older ops are pending, keep the chain. When the last op settles, show the value of the newest op that
   succeeded (or revert to chain[0] if none did). Add a test for this order.
3. [major] apps/mobile/app/+html.tsx:1 and apps/mobile/app.json:30 Acceptance item "cold open: no white frame; splash
   colour then the first screen" is not met on web. The build output is `"single"`, so Expo never uses `+html.tsx`; the
   new file does nothing. `after/cold-open-*.jpg` are a single flat white colour (255,255,255) in both light and dark.
   They are byte-identical to `before/`. A dark-mode user gets a full white flash on every cold open. Fix: add
   `apps/mobile/public/index.html` (the single-page template; no group owns it in the ownership list) with
   `html,body{background-color:<bg light>}` plus the `prefers-color-scheme: dark` rule. Or agree with pdes02 to switch
   `web.output` to `"static"`. Then reshoot cold-open. Remove `+html.tsx` if it stays unused.
4. [minor] apps/mobile/src/shell/optimistic.ts:103,201-208 (web :83,165-167) (a) Tapping **Try again** does not clear
   the "Couldn't save that." toast: it stays for up to 8 s (the kit's floor) while the retry is running or has
   succeeded. (b) `toastProps` carries no key, so a new toast reuses the mounted kit `Toast`. The kit starts its timer
   on `[ms]` and its screen-reader announcement on `[]`, so a second failure toast is cut short by the first one's timer
   and is never announced. Fix: clear the toast when Try again runs. Return `key: toast.id` (or tell callers to pass
   it), and test two failures in a row.
5. [minor] apps/mobile/src/shell/optimistic.ts:127-132,155-158 (web :107-112,135-138) An undo-window call that fails
   after the screen has gone shows nothing, because `show` returns while detached. The person left a plan, the server
   refused, and they are never told. Also, if the app is killed or the tab is closed inside the window, the call is
   never made, though the screen showed it done. Fix: send toasts from a detached failure to a shell-level toast host.
   Flush pending undo calls on AppState "background" (phone) and `pagehide` (web).
6. [minor] apps/mobile/src/shell/RootLayout.tsx:72-88 Retry on the offline bar only asks again for the network state.
   When the phone is back online it hides the bar but reloads nothing, so the page still shows old data. When the phone
   is still offline the tap gives no visible feedback (System rules 3 and 12: feedback within 100 ms). No test covers
   `useOfflineWithRetry`. Fix: show a short busy state on Retry. When back online, have the screens reload (for
   example, a retry signal their focus effects listen to). Add a test.
7. [minor] packages/ui-native/src/v2/structure.tsx:38 (used by apps/mobile/src/shell/TabsLayout.tsx:33) The spec's tab
   bar target (shadow.md on light, a `line` hairline on dark) is not met: the kit draws `elevation lg` and the
   `glass-edge` 0.5 border. The file belongs to pdes01, so the builder rightly did not edit it, but the change is only
   noted in the hand-over. Fix: add it to pdes01's list (or a kit fold-in row) so it is not lost.
8. [minor] apps/mobile/src/shell/TabsLayout.tsx:13 Today and Explore still stop above the bar
   (`OWN_SCROLL_TABS`), so on the two busiest tabs "content scrolls under it" is not delivered. Their scene padding also
   leaves out the +16 clearance the rule asks for (it relies on each screen's own padding). This is justified by file
   ownership (`features/**`), but the follow-up exists only in this hand-over. Fix: put "take `useTabBarInset`, then
   drop the route from `OWN_SCROLL_TABS`" in the pdes05 brief, with the four files the hand-over lists.
9. [minor] apps/mobile/app/(tabs)/plans.tsx:7 With the party bar gone, the app has no way in to Host a party or Your
   parties (only `/parties` by deep link, `shell/links.ts:20`). The spec allows this, but parties are unreachable from
   the UI until pdes08 lands. Fix: make the party entry the first item in pdes08, and note the gap in `STATUS.md` so no
   test build ships in between.
10. [minor] docs/design/fix-2026-12-04/pdes03/after/plans-bottom-*.jpg The Plans list in the fake is one card long, so
    `plans-bottom` is the same as `plans-top`. The acceptance item "Plans scrolled to the bottom: last item fully above
    the tab bar" is not shown in any shot, only in `frame.test`. There is also no long-name shot (System rule 12).
    Fix: seed about 10 plans, one with a 40-character name, in the shots fake, and reshoot plans-bottom at 393 and 320.
11. [minor] apps/mobile/src/shell/standIns.tsx:26 `TintedButton` breaks System rule 3. Disabled is the tinted fill at
    40% opacity; the rule asks for a `surface-2` fill with a `text-muted` label and no press feedback. The press is an
    instant scale with no 0.85 opacity and no 120/180 ms timing. Fix: follow rule 3 here until the kit `Button` takes a
    `testID`, then delete the stand-in.
12. [minor] apps/mobile/src/shell/ConsentCard.tsx:9 `device-mobile` is drawn as `users`, so a consent about the phone
    shows a people icon, which means something else. Fix: use a neutral icon the kit has (`info`, or a device glyph),
    and ask pdes01 for `device-mobile`.
13. [minor] apps/web/src/consumer/lib/optimistic.ts:159 The web twin sets no `beforeRevert`, and `REVERT_FADE_MS` is
    exported but never applied, so a failed write on web snaps back with no 180 ms cross-fade (System rule 4). Fix: add
    a revert class or fade in the hook (for example, set a `reverting` flag for 180 ms that screens use), and test it.
14. [low] apps/mobile/src/shell/StubScreen.tsx:19-20 The stub still says "Coming soon" and "Built in {owner}" (rule 8:
    no coming-soon screens; rule 9: no system words). No route uses it today. Fix: delete `StubScreen` (and its
    snapshot), or drop both strings.
15. [low] apps/mobile/src/shell/Shell.tsx:107 On a boot failure, **Go to Today** also just retries the boot, so the
    button's label does not match what it does. The error screen also shows two actions where the spec asks for one
    (**Try again**). Hand-over: lint and typecheck results are stated, not pasted. Fix: pass a single Try again action
    on the boot-failure screen, and paste the count lines next time.
16. [low] apps/mobile/src/shell/__tests__/frame.test.tsx:181 The "root layout waits on readiness" test is a source
    regex (no `setTimeout` in the file). It would still pass if `onReady` or `onFailed` were wired wrong in
    `RootLayout`. Fix: render `RootLayout` with a fake boot and check that `hideAsync` is called once after ready and
    once after failure.

Tests run in this session (base 94cc8b7e; `pnpm install --frozen-lockfile --config.strict-dep-builds=false` passed;
the workspace packages `@tonightly/mobile^...` and `@tonightly/web^...` were built first, because `frame.test.tsx`
needs `@tonightly/analytics` built):
- apps/mobile, vitest: routes.test.ts, components.test.tsx, frame.test.tsx, optimistic.test.tsx, reskin.test.tsx,
  tabsLayout.test.tsx
  ` Test Files  6 passed (6)`
  `      Tests  114 passed (114)`
- `apps/mobile/src/shell/__tests__/kitScan.ts` is a helper with no tests. It ran through reskin.test.tsx, which imports
  it.
- apps/web, vitest: src/consumer/test/optimistic.test.ts
  ` Test Files  1 passed (1)`
  `      Tests  11 passed (11)`
- `pnpm --filter @tonightly/mobile typecheck`: passed (tsc, no errors)
- `pnpm --filter @tonightly/web typecheck`: passed (tsc, no errors)
- eslint on `src/shell`, `app/(tabs)/plans.tsx`, `app/+html.tsx` and the party routes test: no problems
- Script check of findings 1 and 2 (scratch file outside the repo, run with tsx against the web twin's core):
  `1 no key, X fails then Y ok -> screen { x: true, y: true } server { x: false, y: true } toasts []`
  `2 no key, Y fails then X ok -> screen { x: false, y: true } server { x: true, y: false } toasts [ "Couldn't save that. Try again." ]`
  `3 same key, newer fails while older pending, older ok -> screen { x: false, y: false } server { x: true, y: false } toasts [ "Couldn't save that. Try again." ]`
- Not run: the full suites (the brief does not allow them); no database or browser tests are in this diff's list.
  No shots were retaken. I judged the committed ones.

Tests: pass
Verdict: fix needed
