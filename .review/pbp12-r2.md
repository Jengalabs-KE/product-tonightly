Round: 2
Findings: 3
Blockers: 0
Majors: 1
1. [major] ops/tools/copylint-words.csv:70 (with :74 and :54) Round 1 major 4 is only part fixed. The new row 70 skips time units on purpose (`(?!saa\b|dakika\b|sekunde\b)`), but the only countdown row for verb-first order (:74) knows `zimebaki` alone. So the other three verbs the fix added pass with a time: "Zimesalia dakika 10", "Imebaki saa 1" and "Imesalia sekunde 30" all exit 0, while "Zimebaki dakika 10" and the English "10 minutes left" fail. "Zimebaki tiketi chache" (verb, noun, few) passes too. Fix: widen :74 to `(?:zimebaki|zimesalia|imebaki|imesalia)\s+(?:saa|dakika|sekunde)`; add `(?:zimebaki|zimesalia|imebaki|imesalia)\s+\w+\s+chache`; add these strings to the tests.
2. [minor] ops/tools/copylint.py:396 (`_CODE_SEMI`) A `;` in JSX text still drops the whole chunk in four shapes: text that starts with `;` after a slot (`<p>{name}; last chance to book</p>`, the same shape as real copy at `apps/admin/app/(console)/collections/page.tsx:146`), a `;` before an English word that is also a keyword (`Tables are few; if you wait, last chance is gone`, `Book now; for real, this is your last chance`), a `;` where the line wraps (`...tonight;` then `don&apos;t miss it` on the next line), and text that ends in `;`. All pass. Nothing on main is hidden today (a scan of every dropped chunk finds only code and the one admin line, which has no banned word). Fix: treat `;` as code only before a declaration shape (`const|let|var|type|interface|export|import` then a name), not before `if`, `for`, `while`, `return`, `class` or a bare line end; do not drop a chunk that starts with `;`.
3. [minor] ops/tools/copylint-words.csv:66 The held countdown row needs a digit, so word forms are not reported at all: "Starts in an hour", "Opens in half an hour" and "Kicks off in a few minutes" exit 0 with no held line. Fix: add `an?\s+(?:hour|minute|few)|half\s+an\s+hour` as a held alternative, as the banned `ends in` row already does.
Tests: pending
Verdict: fix needed

## Round 1 majors

Draft. Being checked; updated as the review goes.
