# Check: pex40, check 1 of the fix (in progress)

Checked: `git diff f31c33a5 3b9fa2a` on `origin/oracle/pex40-fix1-mac`. The tip is still 3b9fa2a.
Reviewer: a fresh session that did not write this code. Model fable, effort high. Report only; nothing fixed.

This is the first version, from reading only. No test has run yet and the chip height is not measured yet. The lines below will change.

Check: 1
Fixed: 3 (from reading; finding 2 not measured yet)
Still open: 1 (finding 2, until it is measured)
1. [major] reason filter fails open: fixed, from reading. `model.ts:58` to `:78` in both kits. The code decides; no code or an unknown code counts as personal; `shared` left out counts as shared; `personalised` left out counts as off. To be proven by my own attack run.
2. [major] web kind chips 36 high: not measured yet. `kit.css:124` now has `padding: 0.4375rem 0; margin: -0.4375rem 0`.
4. [minor] source link with no http(s) check: fixed, from reading. `model.ts:81` `safeHref()`; used at web `ExploreParts.tsx:127` and native `ExploreParts.tsx:129`; native catches the `openURL` error at `:134`.
12. [low] switch drawn with no listener and on a shared screen: fixed, from reading. Web `ExploreParts.tsx:187`, native `:191`: drawn only with a listener and `shared === false`.
Tests: not run yet

## New, from reading (to be confirmed by a run)

1. [major, to confirm] `model.ts:48` to `:61` The filter now hides "9 minutes from you" (`distance.minutes`) whenever personalisation is off. The spec gates that one reason on location, not on personalisation (part 4, rules: "only with personalisation on (location for `distance.minutes`)"). Its own example, Ask 7, is a member with personalisation off and location on, and expects "Open till 02:00" and "9 minutes from you". The kit has one switch for two consents, so a screen that passes the reply's `personalised: false` cannot show it.

## Read so far

- `model.ts` is byte-identical in both kits (`cmp` prints nothing).
- `PUBLIC_REASON_CODES` has 19 codes. The spec's part 4 table has 27 codes: 19 marked "No" and 8 marked "Yes". The 19 in the kit are the 19 marked "No", one for one. No `taste.*`, `friends.*` or `distance.minutes` code is in the list.
- Files changed by the fix: the two `explore/` folders, `kit.css`, the two test files, the fix hand-over, and one export line in each kit's `index.ts`. No snapshot file changed.
