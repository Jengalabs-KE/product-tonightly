# pui29 review, round 1 (fresh review, Opus)

Branch `oracle/ui1-gap-mac`, diff b9018383..15454f1f (+ shots d817af86). Verdict: not clean: 0 blockers, 5 majors, 6 minors.

| # | Sev | Finding | Fix |
| --- | --- | --- | --- |
| 1 | major | Web segmented control: arrow keys changed the choice but left focus on the old tab | Roving focus: the key moves choice and focus; Home and End added; test checks `document.activeElement` |
| 2 | major | Dark toast was grey 900, the same as the dark surface (prototype: grey 700); tests locked it in | `theme.dark.toast` = grey 700; tests check the dark toast differs from bg, surface, sheet, card |
| 3 | major | A field with an error lost its focus ring (both kits) | Phone: focus ring wins; web: `.field.err:focus-within` rule after the error rule; tests |
| 4 | major | Phone announcements silent on iOS (`aria-live`, `role=alert` speak on Android only) | `AccessibilityInfo.announceForAccessibility` for the toast, a new field error and a new stepper value; test spies on it. Notices are not announced on mount (a stale-hours warning on every place page would talk over the screen); they keep `role=alert` |
| 5 | major | Kit lacked icon names the plskin screens pass (`timer` and others), so the swap was not an import line | Added car-simple, clock, eyes, heart, storefront, timer, users to both kits; test lists every plskin icon name |
| 6 | minor | Web stepper spoke "4", not "4 people" | Visible number `aria-hidden`; a visually hidden `role=status` says `format(value)` |
| 7 | minor | Switch description never spoken | Web `aria-describedby`; phone `accessibilityHint` |
| 8 | minor | Toast timer restarted on every parent render; Undo toast went after 4 s | `onDismiss` in a ref; with an action at least 8 s (`ACTION_TOAST_MS`), and on the phone no timeout while a screen reader is on |
| 9 | minor | Phone stepper and segment hit areas reach outside the parent (Android may clip touches) | Open: check on the Android test build (OPEN-ITEMS) |
| 10 | minor | Two tests proved less than their names | Chip label colour and thumb-vs-track now asserted |
| 11 | minor | Knob shadow lacks the 0.5px ring; web toast had no `bottomOffset`; phone string notice not grouped; disabled switch dimmed the track only | `bottomOffset` added on web; string notice grouped; disabled row dims as a whole. Knob ring open (OPEN-ITEMS; the token format holds one shadow) |

Checks after the fixes: ui-native 1116, ui-web 993, tokens 11 tests pass; typecheck and lint clean in all three. Shots re-taken.
