Round: 1
Findings: 4
Blockers: 1
Majors: 1

Reviewed: `origin/oracle/pui30` at `6b90fe4d024a2fb14b50eb2353ef847f51fde936`, diffed against `origin/main...` (merge base `e5260c04`).
Reviewer: a fresh session that did not write this code. Model opus, effort high.

## Was round 1 earned?

- Build brief "Done when" (plan row 133.30): three checks: v2-tokens-only scan test, `windows` with three pills, pex40's tests still pass. Each has a test in both kits (`describe("the parts draw from v2 tokens only (pui30)")`, `describe("time switch: the windows prop (pui30)")`, the kept pex40 blocks). Met.
- Builder ran lint, typecheck and the full test suite of both kit packages and pasted the count lines. It did not run the tests of the app that depends on the kits (`apps/web`), which the lean-test rule's `--filter='...[origin/main]'` includes, and those tests now fail. Not fully earned: finding 2 (major).
- Self-check and known limits are in `.handover/pui30-build.md`. Met.

## Findings

1. [blocker] `packages/ui-web/src/explore/ExploreParts.tsx:5` (callers: `apps/web/app/(consumer)/explore/ExploreControls.tsx:25,41`, `apps/web/app/(consumer)/explore/ExploreCard.tsx:45-63`). The live web Explore page is a caller of the old look, and it breaks. Every v2 rule is scoped under `.p2` (`v2/tokens.css`, `v2/v2.css`), which only the v2 `ThemeProvider` puts on the page. The `/explore` route loads only the old `styles.css` (root `app/layout.tsx`) and `consumer.css`; nothing on that route imports `v2.css` or mounts the v2 `ThemeProvider` (only `plans/layout.tsx` does). After this merge, on `/explore`: the time pills and kind chips draw as bare browser buttons (`.chips`, `.chip`, `.chip.on` have no rules), so the chosen pill no longer looks chosen; the why sheet (`.sheet-wrap`, `.sheet`) is no longer fixed over the page but drops into the card's list item as plain blocks, with an empty full-width "Close" scrim button; the "Not for me" button and the switch row lose their look and 44px height; and the screen-reader-only text " (source, opens in a new tab)" becomes visible, because `.sr` is also scoped under `.p2` (the old kit used `.tn-sr`). The brief asks for "no caller of the old look is broken". The builder's hand-over says the parts "no longer work under the old kit's ThemeProvider" and leaves the fix to `pex41`/`pui08`, but this part merges to `main` first. Fix: in the same change, make `/explore` a v2 page (import `@tonightly/ui-web/v2.css` and wrap the Explore body in the v2 `ThemeProvider`, as `plans/layout.tsx` does), with a test that the route renders inside `.p2`; or hold this part's merge until the row that moves `/explore` to v2 lands with it. Either needs the plan owner to add the `apps/web` Explore files to a part's list. Evidence: the `apps/web` Explore tests fail against this branch (5 of 129, see Tests): the kind-chip markup check, and four sheet checks that find no sheet because the page test splits card from sheet on the old `tn-scrim` class, which the v2 sheet no longer draws.

2. [major] `.handover/pui30-build.md` ("Tests run and result"). The builder tested only `packages/ui-native` and `packages/ui-web`. Rule 11's lean filter, `pnpm turbo run lint typecheck test --filter='...[origin/main]'`, also takes in every package that depends on a changed one, here `apps/web`, whose Explore screen mounts these parts. Those tests now fail (5 of 129), so merging would turn `main` red. This is the "ran the tests its diff touches" check that earns round 1. Fix: run the dependents' tests (`pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`, after building `@tonightly/ui-web` and `@tonightly/geo`) and `apps/web` typecheck, and paste the count lines.

3. [minor] `packages/ui-native/src/explore/ExploreParts.tsx:4,55` and `packages/ui-web/src/explore/ExploreParts.tsx:4,20`. The header says the parts have "no colour, size or font of their own", but they write sizes as literals: native pill `height: 34`, `paddingHorizontal: 14`, dots `width: 5/6`, `marginTop: 6/7`, `gap: 2/6`; web `margin: "-14px 0"`, `gap: 2/6`, `marginTop: 6/7`. The native time pill copies the v2 chip's 34 and 14 instead of sharing them, so if the `pui29` chip changes size the pills and the kind chips beside them drift apart. The "v2 tokens only" scan test checks colours (and web variables) only, so it cannot catch this. Fix: take the chip's height and padding from one shared place in `v2/controls` (or tokens), use `space[...]` where a token exists, and make the header say what the scan actually proves.

4. [minor] `packages/ui-web/src/explore/ExploreParts.tsx:49`, `packages/ui-native/src/explore/ExploreParts.tsx:48`. When `windows` leaves out the pill that matches `value`, the radio group shows with no option checked. That breaks the doc comment ("One is always chosen") and leaves screen-reader and keyboard users in a radio group with no selection. It is listed as a known limit, but nothing guards it and no test pins it. Fix: when `value` is not among the shown windows, either keep its pill in the list or warn in development; add a test either way.

## Build "Done when", one line each

- 0.4: this is the row's size estimate (column "0.4" in plan row 133.30), not a check. Nothing to judge.
- "The parts draw from v2 tokens only (scan test)": met for colours and imports (scan tests in both kits). Sizes are not covered (finding 3).
- "With `windows` set to Now, Tonight and This weekend only those three pills show": met. Tests in both kits check exactly those three radios, the spec order, no repeats, empty or unknown names fall back to six, and Pick a day still opens the picker.
- "pex40's own tests still pass": met inside the kits. The changed assertions are look-only (aria-pressed on the v2 chip, the tap-size rules now read from v2 files) and are listed in the hand-over. But the app-level caller is broken (finding 1).
- "Every older test in the packages you touched still passes. Lint and typecheck pass": met inside the two kits (explore tests 88 + 88 pass, typecheck clean in both, rerun here; lint and the full kit suites taken from the builder's hand-over, not rerun). Not met for the app that uses them: 5 `apps/web` Explore tests fail (findings 1 and 2).
- "The hand-over says `Status: finished` and is pushed": met (`.handover/pui30-build.md`, `Status: finished`).

## Other checks

- Web and native behave the same: same names, props, words, spoken names and `shownWindows` (byte-identical `model.ts`). Native plays a selection haptic on the time pills; web has none (as with the v2 chip). Fine.
- Snapshots: the changes match the new look (v2 classes and variables, `p2` root, `aria-pressed` chips). I found no behaviour change hidden in them.
- Rules: no `main` changes, no workflow changes, no secrets or personal data, sample data made up, no hard-coded local paths. Diff stays inside the listed files.

## Tests

Run here on the reviewed commit, after `pnpm install --frozen-lockfile --config.strict-dep-builds=false`, each wrapped in `timeout`:

- `packages/ui-web/test/explore.test.tsx`: `Test Files  1 passed (1)`, `Tests  88 passed (88)`.
- `packages/ui-native/test/explore.test.tsx`: `Test Files  1 passed (1)`, `Tests  88 passed (88)`.
- `pnpm --filter @tonightly/ui-web typecheck`: pass (`tsc --noEmit`, no errors).
- `pnpm --filter @tonightly/ui-native typecheck`: pass (`tsc --noEmit`, no errors).
- Extra, to check the caller (after building `@tonightly/ui-web` and `@tonightly/geo`): `pnpm --filter @tonightly/web exec vitest run -c "app/(consumer)/explore/vitest.config.ts"`: `Test Files  1 failed | 3 passed (4)`, `Tests  5 failed | 124 passed (129)`. Failing: "the kit's chips show what is chosen", "a card shows at most 2 reasons; the sheet shows every reason that may be shown", "the sheet shows each source with its link and check time, and Not for me", "the personalisation switch stays off", "the fixture's javascript: and data: links are named as sources and never linked".
- Not run: lint (taken from the hand-over), the full kit suites, `apps/web` typecheck, and any look check in a browser (the `/explore` breakage in finding 1 is read from the CSS scoping and the drawn markup, not from a screenshot).

Tests: fail (the two task test files pass; the `apps/web` Explore tests that use these parts fail)
Verdict: fix needed
