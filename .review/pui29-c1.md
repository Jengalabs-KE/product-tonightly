# pui29 targeted check after round 2

Branch `oracle/ui1-gap-mac`. SHA checked: `8e4fe7f2`. Reviewer: Opus, fresh. Date: 4 Dec 2026.

## What was checked

- The fix is correct. A toast with an action now stays at least 8 seconds, or at least 30 with a screen reader on. `duration={0}` keeps it again. A toast without an action is unchanged.
- The tests reach their branches. I put back the old line (`reader ? 0 : …`): the screen-reader test and the duration 0 test both failed. I then tried a version that ignores the screen reader (always 8 seconds): the screen-reader test failed. The line was restored afterwards.
- Screen reader found after the timer starts: the timer first runs for 8 seconds. When the check comes back `true`, `ms` changes to 30000 and the effect starts a fresh 30-second timer. So the toast stays a little longer than 30 seconds, never shorter. That is the safe way round. When the check comes back `false`, `ms` does not change and the timer keeps running.
- Field: `useOnChange` skips the first render, so an error the field opens with is not spoken. A new or changed error is spoken, and so is one that is cleared and then comes back. The test covers the first two.
- `announce()` returns early on Android. The web preview reports `web`, so the tests still exercise it.
- Nothing else in the commit is broken. `pnpm typecheck` passes, `pnpm lint` passes, and `pnpm vitest run test/controls.test.tsx` passes (132 tests).

## Findings

| # | Severity | File:line | Problem | Fix |
|---|---|---|---|---|
| 1 | minor | packages/ui-native/src/v2/controls.tsx:23-24 | Android now relies only on the live region. React Native live regions are known to speak on a change, and may stay silent when a view first appears. If so, a toast on Android is not spoken at all. | Check with TalkBack on a device (already open as round 2 #4). If it is silent, announce on Android for the toast's first appearance only. |
| 2 | minor | packages/ui-native/src/v2/controls.tsx:364 | The screen reader is checked once, on mount. If someone turns it on while a toast is up, the toast keeps the 8-second time. | Optional: listen to `screenReaderChanged`. Rare case, fine to leave. |
| 3 | minor | packages/ui-native/test/controls.test.tsx:315 | The tests resolve the screen-reader check before any time passes. The case where it resolves late and the timer restarts is not tested. | Optional: resolve the check after 5 seconds and assert the toast is still there at 5 + 29.999 seconds. |
| 4 | minor | packages/ui-native/src/v2/controls.tsx:154 | The same error shown again after a second failed submit is not spoken again, because the value did not change. | Leave to the screens' form summary, as round 2 already says. |

No blocker or major issue.

Verdict: clean
