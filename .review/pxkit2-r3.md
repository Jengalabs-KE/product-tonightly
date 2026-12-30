# pxkit2, short check of the one extra repair (pxkit2-fix2)

Reviewed commit: da0b9152b, against 5c24ce914 and against main (d9959bbac; it merges with no conflict and touches none of the changed source files)
Blockers: 0
Majors: 2 (1 opened by this change; 1 is what is left of round 2's major 1)
Minors: 4
Tests: pass
Verdict: may it land: **no, not as it is.** This change loses a question that 5c24ce914 asked. The repair is one letter in two files, and it was tried. The other major is a known row in the hand-over; it is worse than main, so it needs the owner's yes or the wider repair below, which was also tried. Everything else holds.

The brief's line for a major is used as written: a text sent twice, lost or cut unseen, a link reported that the person did not write, or something sent after a no. Examples are described, not written out, because the repository is public.

## Question 1: is each finding of round 2 closed by its own trigger?

| Round 2 | Closed? | How it was seen |
|---|---|---|
| Major 1, raw letters of a script without spaces in an address | **In part.** Closed after "/", "=", "-" and "_" past the host, and in a host before its first dot. Not closed in the other places its trigger names: major 2 below. | 15 forms of address, 2,000 texts each, on main, 5c24ce914 and da0b9152b |
| Major 2, a text over 200 letters is cut at Send | **Yes.** Nothing is sent, the text stays, the line says so. By button and by the Enter key. | its two triggers, red without the change |
| Older A, second tap on an answer button or "Try again" | **Yes.** Asked once. Another answer is still asked. | both triggers, red without the change |
| Minor 1, the limit is not spoken on iPhone | **Yes on iPhone**, once per refusal. Its second half, a second refusal of the same text, stays silent on Android: minor 1 below. | test with a stand-in for the screen reader; Android read only |
| Minor 2, a host that starts with "-" or "@" vanishes | **Yes when a name follows.** Not when a dot or a slash follows: minor 2 below. | tried |
| Minors 3 and 4, older B, C, D | Not called closed. Each has its row. The row for minor 4 is too narrow: minor 3 below. | rows read |

## Question 2: did this change break or open anything?

Yes, one major (major 1) and two small things (minors 3 and 4). Nothing is sent after a no: the new check for a second tap stands in front of the permission gate and does not go around it, and the gate's own tests pass. No network call in any run of the sheet.

## Majors

**1. [major, opened by this change] A question with an ordinary question mark, written straight after the first slash of an address, is lost.** `packages/ui-native/src/v2/tilly.tsx:69` and `apps/mobile/src/features/ask/anywhere/shared/links.ts:135`.
- Trigger: a bare address that ends in its slash, as browsers copy it, then a question in Chinese, Japanese or Thai with no space between, that has a plain "?" (not the wide one). Pasted in one piece, or typed on after words and an address.
- What happens: the "?" is taken for the start of a query, so the question counts as part of the address. Pasted alone, the field empties at once and nothing is asked. With words before it, only those words are asked, and a second card is made for an address that the person did not write.
- The code's own note says that a question in this place is still asked, and without the "?" it is. At 5c24ce914 it was asked with the "?" too.
- Smallest fix, in both files: take "?" out of the second list of signs on that line, so that `/[/?=&%]/` becomes `/[/=&%]/`. A query with a "=" still counts as more of an address. Its price: raw letters after the first slash, then a query with no "=", are cut.
- Tried: the fault, yes, in the sheet. The fix, yes: the question is asked, one card, and all present tests of the box stay green (98 and 201). Add a table row for it; there is none.
- Main too: yes, main loses such a question as well, but this change touches it and 5c24ce914 had it right.

**2. [major, what is left of round 2's major 1] An address is still cut at raw letters in other places.** The same lines, and `links.ts:134`.
- Trigger: the raw letters come straight after a Latin letter or a digit in a path, after "#", "+", "@", "," or "?", or in a later part of the host (also after "www.").
- What happens: as in round 2. The card is for another page, and the rest is asked as a question, also for a social or private address.
- How common: page names that begin with a Latin letter or a year are ordinary in Japanese. The hand-over and its row name this limit openly. The row leaves out that the rest of a social or private address is asked too.
- Main too: no. Main reads all of these whole and asks nothing.
- A wider repair, tried in both files in place of the two lines; it holds the fix of major 1 too:

```
if (index < hostEnd && (named || index === host || run[index - 1] === "." || !run.slice(host, index).includes(".") || run.slice(index, hostEnd).includes("."))) continue;
if (index > hostEnd && ((index > hostEnd + 1 && /[/=_#+&@~-]/.test(run[index - 1]!)) || /[/=&%]/.test(run.slice(index).split(/https?:\/\//i)[0]!))) return run;
```

- Tried: yes. All present tests of the box stay green (98 and 201). It closes the later part of the host, "#", "+", "@", and a letter or digit with more of the address after it. Still cut: such letters after a Latin letter, a digit, a comma or a "?" when no "/", "=", "&" or "%" follows (a file ending does not count). There little tells an address from a question, so that rest is the owner's choice.

What was measured, as the share of made-up texts that went wrong (2,000 for each line; it shows the kinds, not how often people write so):

| Form | main | 5c24ce914 | da0b9152b | one-letter fix | wider repair |
|---|---|---|---|---|---|
| Address, raw letters after a deeper "/", "=", "-" | 0 | 100% | 0 | 0 | 0 |
| Address, first part of the host mixed | 0 | 100% | 0 | 0 | 0 |
| Address, host mixed after "www." | 0 | 100% | 100% | 100% | 0 |
| Address, after "#", "+" or "@" | 0 | 100% | 100% | 100% | 0 |
| Address, after a digit, more of the path follows | 0 | 100% | 100% | 100% | 0 |
| Address, after a Latin letter or a comma, at the end or before a file ending | 0 | 100% | 100% | 100% | 100% |
| Address, after the first slash, a query with no "=" | 0 | 100% | 0 | 100% | 100% |
| Question after the first slash, with "?" | 100% | 0 | **100%** | 0 | 0 |
| Question after the first slash, no "?" | 100% | 0 | 0 | 0 | 0 |
| Question after the first slash, then another address | 100% | 0 | 100% | 100% | 0 |
| Question after a deeper slash (round 2's stated price) | 100% | 0 | 100% | 100% | 100% |

## Minors

1. **[low, left of round 2's minor 1] A second refusal is silent on Android.** `tilly.tsx:292`. The line does not change, so the live line has nothing new to speak. Fix: give the line a new key per refusal. Tried: no, read only. Main too: no, it has no limit there.
2. **[low, left of round 2's minor 2] An address whose host is "-" or "@" and then a dot or a slash, or starts with ":", still vanishes at Send.** `tilly.tsx:55`, `links.ts:121`. No card, nothing asked. Not an address people write. Fix: leave such a run among the words, or give it the card. Tried: the fault, yes. Main too: no, it makes a card.
3. **[minor, opened by this change] An address with raw letters, then another address with no space, is read as one.** `tilly.tsx:69`, `links.ts:135` (`return run`). When the first is a later web address in a text with words, a social or private address glued to it is asked along with it. 5c24ce914 held it back. The row for round 2's minor 4 speaks only of a second address in such a script. Fix: end the run where the next "http" begins. Tried: the fault, yes; the fix, no. Main too: yes.
4. **[low, opened by this change] "Try again" does nothing while the failed answer's line to the server is still open.** `TillyAnywhere.tsx:184`. After an error the turn shows the button, but the question still counts as being answered until the line closes, 25 seconds at the most. The server sends an error as its last line, so the time is short in practice. Fix: forget the running question when an error comes in. Tried: the fault, yes, with a stand-in that never closes. Main too: no.

## Tests: pass

- Phone kit whole: `Test Files  35 passed (35)`, `Tests  1531 passed (1531)`.
- Phone app whole, once: `Test Files  194 passed (194)`, `Tests  3143 passed | 2 skipped (3145)`. My own small probes, the type checks and the lint ran beside it.
- Red without the change (the three source files put back to 5c24ce914): kit table `Tests  11 failed | 87 passed (98)`; the app's link files `Tests  17 failed | 175 passed (192)`. The same as in the hand-over.
- Older tests: none weaker. One import line grew; no other line was removed.
- Types, both packages: exit 0. Lint: the whole kit and the app's `ask` folder, exit 0.
- Gaps in the new tests: no line for a question with "?" after the first slash. The mixed texts place raw letters only where the new lines cover them, so they cannot show major 2. No test for "given up as too slow can be tried again" with the new check; that was read in the code and is right.

## Not checked

- A real phone or simulator, a real keyboard, a real screen reader.
- The two tried repairs with the whole test runs: only with the box's tests and the sheet's link tests.
- Lint of the whole phone app: only the `ask` folder.
- The whole test runs on the merge with main: only that it merges.
- The rest of the piece, on purpose.

## Ready rows for docs/OPEN-ITEMS.md

Leave out the first row if the one-letter fix is made. The second takes the place of the branch's row "pxkit2 round 2, major 1, what is left"; the fourth takes the place of its row "pxkit2 round 2, minor 4".

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxkit2 round 3, major 1 | packages/ui-native/src/v2/tilly.tsx:69; apps/mobile/src/features/ask/anywhere/shared/links.ts:135 | A question with a plain "?" in a script without spaces, written straight after the first slash of an address, goes with the address and is not asked. A one-letter repair was tried. Main too. | major |
| pxkit2 round 3, major 2 | packages/ui-native/src/v2/tilly.tsx:68; apps/mobile/src/features/ask/anywhere/shared/links.ts:134 | Raw letters of a script without spaces still cut an address after a Latin letter, a digit, "#", "+", "@", "," or "?", and in a later part of the host. The rest is asked, also of a social or private address. A repair for most of these was tried. Settle before a page reader is live. | major |
| pxkit2 round 3, minor 2 | packages/ui-native/src/v2/tilly.tsx:55; apps/mobile/src/features/ask/anywhere/shared/links.ts:121 | An address whose host is "-" or "@" and no name, or starts with ":", has no card, and Send empties the field. | low |
| pxkit2 round 3, minor 3 | packages/ui-native/src/v2/tilly.tsx:69; apps/mobile/src/features/ask/anywhere/shared/links.ts:135 | Two addresses with no space between, raw letters in the first or the second, are read as one: one card, and a social or private second one is asked along with a later web address. Main too. | minor |
| pxkit2 round 3, minor 1 | packages/ui-native/src/v2/tilly.tsx:292 | On Android a second refusal of the same text is not spoken. Read, not tried. | low |
| pxkit2 round 3, minor 4 | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:184 | After an error, "Try again" does nothing until the line to the server has closed. | low |
