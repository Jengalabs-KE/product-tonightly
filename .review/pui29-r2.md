# pui29 review, round 2 (targeted check of 11a73b01)

Branch `oracle/ui1-gap-mac`. Reviewer: Opus, fresh. Date 4 Dec 2026.

All five round 1 majors are fixed and checked. The round 1 minors 6, 7, 8, 10 and 11 are checked too.

## New findings and what was done

| # | Severity | File | Problem | Fix |
|---|---|---|---|---|
| 1 | major | ui-native controls.tsx (Toast) | With a screen reader on, a toast with an action never timed out and had no close button. | Fixed: at least 30 seconds while a screen reader is on (8 without). |
| 2 | minor | ui-native controls.tsx (Toast) | `duration={0}` with an action no longer kept the toast. | Fixed: 0 keeps it again, as on the web. |
| 3 | minor | ui-native controls.test.tsx | The 8-second test never let the screen-reader check resolve. | Fixed: the check is mocked to false and to true, awaited, and both times are tested. A test for duration 0 was added. |
| 4 | minor | ui-native controls.tsx (announce) | Android probably spoke the toast and stepper value twice (live region plus announcement). | Fixed: `announce` is skipped on Android. Not checked on a device. |
| 5 | minor | ui-native controls.test.tsx | The switch hint test only saw the visible text; the web preview drops `accessibilityHint`. | Test renamed to say what it checks. A real hint check needs a device. |
| 6 | minor | ui-native controls.tsx (Field) | A field announced its error on mount. | Fixed: only a new or changed error is announced, with a test. A form-level summary is left to the screens. |

Decision 144: this was the second and last round. The one new major is fixed and covered by tests; no third review round.

Open minors for OPEN-ITEMS: round 1 #9 (phone stepper and segment hit areas reach outside the parent; check on Android), #11 (knob shadow lacks the 0.5px ring), round 2 #4 and #5 (check TalkBack and the switch hint on a device).
