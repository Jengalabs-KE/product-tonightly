# pex43 check 2: the fix after review round 2 (part fix2)

Check: 2
Fixed: 1
Still open: 0
Tests: pass

Reviewer: a fresh session that did not write this code. Model Opus 5.5, effort high.
Scope: `.review/pex43-r2.md` finding 1 (major), and `git diff a2843cee 33434d3f -- apps/` only.
E2E specs: not run. This session has no running API and no seeded database (`docker ps`: no Docker daemon).
f02, weight and lowend-layout were judged by reading the page, the card and the finder's wording.

## Answers

1. **The four spec lines: all can now pass against the real page and the finder's real wording.**
   - Line 27 `/^Here (is 1 pick|are \d+ picks) for /`: the finder's `introLine` (router.ts:1026-1031) writes
     "Here is 1 pick for ..." or "Here are N picks for ...". `introForCount` (level1.ts:79-81) rewrites the count
     with the same two forms. The page draws the words alone in a `<span>` inside the bubble (page.tsx:72), so the
     `^` anchor holds. The bubble's "Tilly" name is a sibling div, and the screen-reader h1 starts "Tilly's answer".
     One element matches.
   - Line 37 `/Checked|Not checked/` on the first card with an overline: the card now draws
     `card.checked ?? "Not checked"` (AskCard.tsx:18). The source line says "Found on X, checked 2h ago" in lower
     case, and the regex has no `i` flag, so it does not match. No other card text ("why", trust label, cautions)
     comes from finder copy with "Checked" (searched `services/agents/src/finder`). One element per card matches.
   - Line 43 `/^Directions/`: the link's name is "Directions (opens in a new tab)" (`ButtonLink` external: an
     aria-hidden icon, then the words, then the screen-reader note). The other links in the pick card are "Plan this",
     "How to book", "Open source (...)" and "Message the venue". One element matches. It is looser than the old
     `/Directions to /`, as round 2 suggested.
   - Line 52 `/^Nothing on our list yet/`: both no-results texts start this way: router `noResultsMessage`
     (router.ts:1036) and `NOTHING_YET` (level1.ts:128). The empty state's title is "Nothing matches all of that."
     (ui-web copy.ts:7), so it does not match too. One element matches.
   - Note (not part of the major, not caused by the fix): the line 52 query "zzqx underwater karaoke" holds
     "karaoke", a rules tag (rules.ts:50). The fixture venues have a "karaoke" kind (fixtures venues.ts:121). If the
     seeded database has a karaoke venue, Tilly may answer with picks, not "Nothing on our list yet". Only the e2e
     run can show this.

2. **Yes. Every card draws one check line with a true time.** Our own listings take `freshness.checkedAt` from the
   record's `checkedAt` (router.ts:699, 745). Level 1 cards without a valid one are dropped before they reach the page
   (level1.ts:69). Web finds take the first source's `seenAt` (router.ts:789, 813), the same time the source line
   shows. `model.ts:80` builds "Checked <ago>" only when the date parses, and `ago` returns a string for any set date.
   Otherwise the card says "Not checked". So the card never shows "Checked null" and never makes up a time. Each card
   has exactly one "Checked" or "Not checked" element; the source line stays lower case.

3. **The rest of F-2 still holds; weight and lowend-layout look unaffected.** The change adds one caption paragraph
   between the trust row and the "why" text, and changes nothing else. Line 24 (heading), line 26 (time), line 33
   (`.first()` trust label), lines 40-42 and 44-47 read nothing the caption touches. `weight.spec.ts` and
   `lowend-layout.spec.ts` only open `/ask?q=rooftop%20for%206`. A short text caption in a server component adds no
   client JavaScript and no wide element. (The missing space in `card.why ?<Text` at AskCard.tsx:19 is style only.)

4. **The two new unit tests fail without the AskCard change and pass with it.** I put back the AskCard from
   `a2843cee` and ran `test/ask-page.test.ts`: 2 failed, 23 passed. The two failures were exactly the new tests,
   because only the lower-case source line was there. Then I restored the file. The diff to `ask-page.test.ts` only
   adds lines; no assertion was removed or loosened. In the spec, three locators were replaced to match the real
   wording; line 43 is a little looser (see 1).

5. **The typecheck is clean once the workspace packages are built.** After building fixtures, geo, payments and
   ui-web, `pnpm --filter @tonightly/web typecheck` printed no errors. The builder's 19 errors came from packages
   that were not built yet, not from this fix. Lint is also clean.

## Test output

```
timeout 900 pnpm --filter @tonightly/web exec vitest run test/ask-page.test.ts test/ask-tilly.test.ts
 Test Files  2 passed (2)
      Tests  58 passed (58)

(AskCard.tsx reverted to a2843cee, test/ask-page.test.ts only)
 × every card says when it was checked, or that it was not (F-2 spec)
 × a card with no check time says Not checked
 Test Files  1 failed (1)
      Tests  2 failed | 23 passed (25)

pnpm --filter @tonightly/web typecheck   ->  $ tsc --noEmit   (no errors)
pnpm --filter @tonightly/web lint        ->  $ eslint .       (no errors)
```

Verdict: the major is fixed. Before merge, run f02, weight and lowend-layout against a real API and a seeded
database once (see the note under 1 about the karaoke query).
