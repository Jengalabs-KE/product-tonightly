Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
What I did: Built the five Explore parts (time switch, kind chips, why line, why sheet, source line) in both kits with the same names and props, plus a shared words-and-rules file (windows, ten kinds, reason filter).
Wrote 17 stories per kit (each window, each chip state, why line with 0/1/2/3 reasons, why sheet on and off, source line with and without check time) and a test file per kit.
Mac lane: merged origin/oracle/pex02-spec-mac first so the spec was in the worktree; no database in this part, so no server-only tests.
Files changed:
- packages/ui-native/src/explore/{model.ts, tap.ts, ExploreParts.tsx, exploreStories.tsx}
- packages/ui-web/src/explore/{model.ts, ExploreParts.tsx, exploreStories.tsx}
- packages/ui-native/test/explore.test.tsx and its new snapshot file
- packages/ui-web/test/explore.test.tsx and its new snapshot file
- packages/ui-native/src/index.ts, packages/ui-web/src/index.ts (exports)
- .handover/pex40-build.md
Wiring files touched: packages/ui-native/src/index.ts, packages/ui-web/src/index.ts (exports only)
Tests run and result (Mac, one at a time):
- pnpm --filter @tonightly/ui-native test: pass. "Test Files  9 passed (9) / Tests  735 passed (735)"
- pnpm --filter @tonightly/ui-native typecheck: pass (no output)
- pnpm --filter @tonightly/ui-native lint: pass (no output)
- pnpm --filter @tonightly/ui-web test: pass. "Test Files  8 passed (8) / Tests  682 passed (682)"
- pnpm --filter @tonightly/ui-web typecheck: pass (no output)
- pnpm --filter @tonightly/ui-web lint: pass (no output)
- No old snapshot was updated; only the 42 new snapshots per kit were written (test:update was not run).
Self-check against the brief:
- Each state has a story and a test, light and dark, both kits: exploreStories has 17 stories (6 windows, 4 chip states, why line 0/1/2/3 reasons plus shared, sheet on and off, source line with check time, without, without link). The test loops every story in light and dark, snapshots it, and a coverage test names each required state.
- Every tap target at least 44: native test checks slopFor() lifts any visible size to 44, and scans every Pressable in the parts for minHeight 44 or hitSlop via slopFor; chips and the toggle use the kit's own 44px rules (also asserted). Web test renders every story and checks each control has inline min-height of 44 or is a kit control (chip, icon button, switch, button) whose kit.css 44px rule the test also asserts.
- Same five names and props in both kits: export-parity test in each kit checks the five names are exported by both index.ts files, that the props type of each part lists the same prop names in both kits, and that model.ts is byte-identical in both.
- Why line shows at most 2 reasons, sheet shows all: behaviour tests (3 reasons in, 2 on the line; sheet shows all 3 plus sources).
- Source line shows source, link and check time when present: behaviour tests with and without time and link.
- Sensitive and personal reasons: sensitive facts are never drawn; personal reasons drop out on a shared screen or with personalisation off (tests).
- Both kits pass test, typecheck, lint: counts above.
Known limits:
- The source line is exported as ExploreSourceLine, not SourceLine, because each kit already has a SourceLine ("Found on X · checked Y") used by the cards. The new one reads "Found on X, checked 2h ago" as the brief says.
- Stories are exported as exploreStories and tested, but not added to the kit's Gallery page or screenshot list: src/gallery/stories.tsx and the gallery build scripts are outside this part's allowed files. No screenshots were taken.
- The personalisation switch words are a plain placeholder ("Use my taste and friends to pick"); the approved D7 words replace it via props.
- Not run on a device or simulator; hitSlop and the sheet Modal need the Mac device check, as the kit README says for all parts.
- The "Today's daytime is over" notice and the day picker itself are not in this part; the switch has onPickDay to open one.
- The web parts use inline styles with kit CSS variables because kit.css is outside the allowed files.
What is left or risky: Wiring the parts into the Explore screen and the Gallery list (other parts). Nothing blocks.

## Founder said
nothing
