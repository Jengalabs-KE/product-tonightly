# Review: pui05, round 1 (first notes, from reading the code; tests not run yet)

Round: 1
Findings: 6
Blockers: 0
Majors: 0
1. [minor] packages/ui-native/src/v2/tilly.tsx:168 The "already reported" link is kept in a ref that is only reset when the user types. If the app takes the link out of the field itself (a controlled `value` set back to "" after `onPasteLink`, with no send), the same link pasted again is not reported. Fix: forget the reported link when the text no longer holds it.
2. [minor] packages/ui-native/src/v2/tilly.tsx:171 A reported link that is edited while other text follows it is reported again on every key press, each time with a half-edited address. Fix: for an edit, report only when the edit stops (space after it, or send).
3. [minor] packages/ui-native/src/v2/tilly.tsx:47 Only the first address in the text is ever reported; a second pasted link is dropped without a word. Fix: report each new address once.
4. [minor] packages/ui-native/src/v2/tilly.tsx:150 The reported link is lost when the sheet closes. With a controlled `value` that the app keeps, the same link is reported a second time after reopen (next key press or send).
5. [minor] packages/ui-native/src/v2/tilly.tsx:109 The composer sits inside the kit Sheet's scroll view. On a phone, with the keyboard up, the first tap on send, a prompt, the mic or the photo button only closes the keyboard (the scroll view has no `keyboardShouldPersistTaps`). Not in the builder's known limits. Must be fixed with the footer slot before pui10.
6. [minor] packages/ui-native/src/v2/tilly.tsx:213 `hitSlop` does not reach past the parent view, so the mic (34), send and photo (40) and the chip "×" (36) are not 44 point targets. The mic is under the 36 point limit for sheets.
Tests: fail
Verdict: minors only

Note: this is the first push, written before any test run. `Tests:` is set to `fail` only because nothing has run yet. The full report follows.
