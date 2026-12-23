Round: 1
Findings: 5
Blockers: 0
Majors: 0

1. [minor] packages/ui-native/src/v2/buzz.tsx:141 On the phone, "Saved on Plansy" (one row, no links) now opens at 94% of the screen and is mostly blank. Input: the `saved` state, real sheet (not inline), 390 by 844: 512 of the sheet's 793 points are empty under Done. Before, it was 422 high with 141 empty and Done was already in view, so this case got worse. Hot also fitted before at 390 by 844 and now has 381 empty; it needed the change at 360 by 640. The web is fine (`large` there is only a limit). The new test draws the inline sheet, so it cannot see this. The job's hand-over names it under "Not checked". Smallest fix, same words in both kits: `detent={links.length ? "large" : "medium"}`; Saved fits at medium on both sizes in both kits.
2. [minor] packages/ui-web/src/v2/buzz.tsx:17 The hidden-character list is not complete (same at packages/ui-native/src/v2/buzz.tsx:24). The note says text-direction marks are covered, but U+061C, which is one, passes. `"https://\u061cx.example"` draws "Get tickets" and the address cannot open; the same for U+115F, U+1160, U+17B4, U+180E, U+206A, U+206F, U+3164, U+FFA0, U+FFF9, U+FFFC, U+E0001 and U+E0041. No other scheme gets through, so it is a dead link and not a safety hole. Smallest fix: add `\u061c\u115f\u1160\u17b4\u17b5\u180e\u206a-\u206f\u3164\uffa0\ufff9-\ufffc` to `UNSEEN` in both kits, test the tag characters U+E0000 to U+E007F with the `u` flag, and add U+061C to the tests.
3. [low] packages/ui-web/src/v2/buzz.tsx:17 The list also refuses some good addresses (same on the phone): a raw U+200C in the path, normal in Persian words (`"https://x.example/\u0646\u200c\u0645"`), opened before and now draws no link. The percent-encoded form still works, and the source is still credited by name. Fix: refuse U+200C and U+200D only before the first `/` after the host, or accept this and say so in the note.
4. [low] packages/ui-web/src/v2/buzz.tsx:123 A sheet with no rows still opens at half height. Web, `selling-fast`, 360 by 640: Done ends 5 px below the screen edge and has to be scrolled to. It was the same before this job; 390 by 844 and the phone kit are fine. Fix: on the web, `large` with no condition does no harm, since the sheet is only as tall as its content.
5. [low] packages/ui-web/src/v2/buzz.tsx:78 Three odd link names (same at packages/ui-native/src/v2/buzz.tsx:93). (a) The same link object given twice: both are "link 1". (b) One source with one time in two families: the list is numbered in data order but drawn by family, so "link 2" is read before "link 1". (c) An empty `when`, which `agoText` returns for a date it cannot read: "Open source: City guide, " with a loose comma. Fix: number the links in the order they are drawn, and leave the comma out when there is no time.

Tests: pass
Verdict: minors only

## Each point of the brief

| Row | Result | My own input |
| --- | --- | --- |
| #2 words on a photo | Done, both kits | White 6.48:1 (was 2.92), yellow 7.15, cream 6.98, grey 11.86, black 18.88; the same in light and dark. In the browser the backing is exactly the tag's size on the web, and in five phone layouts (column, row, absolute, stretch, tall row). |
| #3 always half height | Done; too tall for Saved on the phone (finding 1) | Hot, rising, Saved, Selling fast and a six-link sheet at 390 by 844 and 360 by 640, real sheet. Hot on the web at 390: Done was cut off, now in view. Data arriving while open makes it taller. |
| #4 group size | Done, both kits | 2, 20 and 4 show. 2.0000001, 20.5, 1e9, -0, "6", true, [6] read "Groups". |
| #5 hidden character | Done for the range the review named; not all (finding 2) | 23 more code points, in the host and in the path. Accents, emoji, ports, spaces round it and a leading U+FEFF still give a link. |
| #6 phone stepper | Done | Browser: row 116 by 44, both buttons 44 by 44 with 0 outside the row (was 4), all four corners take the tap. Not proven on a device. |
| #7 missing tests | Done, both kits | Read each one. The "changing while open" test passes on old code, as the hand-over says: only the test was missing. |
| #8 second tap | Done, both kits | One more, tap Groups: still 5. Close and reopen: back to 4. Done, off, reopen: 5. |
| #9 same name | Done, both kits | 12 links with one source and time: 12 names. Odd cases in finding 5. |
| #1 v2.css change | Given in the hand-over | `--control-edge` and `c["control-edge"]` are on main in both kits and themes. |
| Shared parts word for word | Met | `UNSEEN`, `webUrl`, `spokenNames`, `sizeOrNull` and the notes are the same in both. |
| One commit per item, no AI credit | Met | #6 has a second commit, for its snapshots. |

## Tests I ran

- The job's branch: web `133 passed (133)`, phone `138 passed (138)` (buzzV2, goodFor, systemRules).
- New tests on the old source: web `16 failed | 99 passed (115)`, phone `27 failed | 90 passed (117)`. The hand-over's numbers are true, and every changed row has a test that fails on the old code.
- Merged with main: web `137 passed (137)`, phone `138 passed (138)`. Type check: clean in both kits, run on the merged code.
- My probe tests and browser scripts were thrown away; none is committed. Lint was not rerun.

## Merge and callers

- Merges with `origin/main` 936f6ee3e with no conflict. Main's new spring sheet on the web works with the tall setting.
- No app screen uses these v2 parts yet, only the stories and tests, so no user sees finding 1 today. Fix it before a phone screen does.
- Rows "pui04 round 1" #2 to #9 can be deleted from docs/OPEN-ITEMS.md if findings 1 and 2 get rows of their own.
