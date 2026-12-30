# pxkit2, check round 2 of 2 (the last), of the repair pxkit2-fix1

Reviewed commit: 5c24ce914, against main (08a821019, where the branch starts; the newest main, 467162255, touches none of its source files and merges with no conflict) and against 7a8e11c7e
Blockers: 0
Majors: 2 (1 new with this repair, and it holds the branch; 1 is what is left of an old one, also on main)
Minors: 4
Also found, the same on main and not from this work: 4, with rows below. They do not hold this branch.
Tests: pass
Verdict: may it land: **no, not as it is.** One new major: addresses with raw letters of a script without spaces in them are cut. A repair of a few lines was tried and works (below). Everything else compared was as good as main or better. The hand-over names the cut as a known limit that follows its brief. If the owner accepts that limit as it is, nothing else here holds the branch.

The brief's line for a major is used as written: a text sent twice, lost or cut unseen, a link reported that the person did not write, or something sent after a no.

## The questions

| Question | Answer |
|---|---|
| 1. Round 1's findings | Majors 1 and 2: closed. Minors 1 to 5: closed. Older 1: closed for words after an address, but it brought major 1 below. Older 2: closed for typing and pasting, not wholly (major 2 below). Older 3: closed. |
| 2. The table | Each line is so: all 84 kit tests pass. Not whole: no line for an address with raw letters in its path, for a host that mixes Latin and such letters, or for a too long text put over an address. |
| 3. Sent twice? | Not from the box, and not from a suggestion: two or three taps before a redraw, a slow answer, the sheet closed and opened, a tap while the permission question waits: once each. Main sends two or three. Tilly's own answer buttons and "Try again" still ask twice, as on main (older A). |
| 3. Lost or cut? | Offline: kept. A long paste: not taken, and the box says so. A text can still be cut in major 2. |
| 4. More leaves the phone? | **Yes, in one case:** the rest of a cut address is asked, also of a social or private address, which main never sends (major 1). Otherwise no. No network call in any run. |
| 4. Does a recorded no hold? | **Yes.** After a no: links, words with a link, a long text, four links, a suggestion tapped twice. Nothing asked, nothing fetched, the no still kept. |
| 5. Largest text | Closed. Seen in the web build with letters three times as large: the letters are whole (field 66 high); on main they are cut (38). |
| 5. Screen reader | The card that moves is spoken. The new line about the limit is not spoken on iPhone (minor 1). |

## Majors

**1. [major, new] An address with raw letters of a script without spaces is cut.** `packages/ui-native/src/v2/tilly.tsx:65` and `apps/mobile/src/features/ask/anywhere/shared/links.ts:131` (`beforeWords`).
- Trigger: a pasted or typed address whose path or query has raw Chinese, Japanese or Thai letters, or whose host mixes Latin and such letters.
- What happens: the card is for a shorter address, which is another page, or for a host that is only a piece of a name. The field keeps the text, and Send asks Tilly the rest of the address as if it were a question. That also happens with a social or private address. The hand-over says such an address still does not travel; its rest does.
- Main and 7a8e11c7e report it whole, empty the field and ask nothing.
- How common: browsers usually copy these letters encoded, and then all is well. Addresses from messages, or typed by hand, can hold them raw. Today's effect is small, because the page reader is closed.
- Smallest fix, in both files, in the loop of `beforeWords`:

```
if (index < hostEnd && (named || index === host || run[index - 1] === "." || !run.slice(host, index).includes("."))) continue;
if (index > hostEnd && /[/=_-]/.test(run[index - 1]!) && (index > hostEnd + 1 || /[/?=&%]/.test(run.slice(index)))) return run;
```

- In words: a host is not cut before its first dot. Letters straight after "/", "=", "-" or "_" belong to the address. Straight after the first slash they do so only when more of an address follows, so a question written after "host/" is still asked.
- Its price: a question written straight after a deeper slash goes with the address, as on main.
- Tried: the fault, yes, in the app. The fix, yes, on a copy: of 150,000 mixed texts, addresses that main reads right and the branch wrong went from 34,974 to 0, and all present tests of the box stay green. Add a table row for each case. Main too: no.

**2. [major, what is left of round 1's older 2] A text over 200 letters can still be cut.** `packages/ui-native/src/v2/tilly.tsx:290` and `:305` (`send`).
- Trigger: the field holds words and a long address. A shorter text that is still over 200 letters is put over it, or the address is broken by an edit.
- What happens: the change is taken, because the field got shorter. The line says only "200 letters at most.", the whole text stands in the field, and Send asks the first 200 letters.
- Smallest fix, one line in `send`, after the check for a second tap: `if (letters(trimmed) > TILLY_MAX_LETTERS) return setKeptAt(text);`. The line on screen should then say that it was not sent; those words are the owner's.
- Tried: the fault, yes. The fix, yes: nothing is sent and the text stays. Main too: yes, and there for every long text. It does not hold the branch by itself.

## Minors

1. **[minor, new] On iPhone the limit is not spoken.** `packages/ui-native/src/v2/tilly.tsx:328`. A long paste is refused, and someone who uses the screen reader hears nothing. The kit's own note (`controls.tsx:25`) says a live line speaks on Android only. A second refusal of the same text is not spoken anywhere. Fix: the kit's `announce`, once per refusal. Tried: no, read only. Main too: no, it has no limit there.
2. **[minor, from the first build] An address whose host starts with "-" or "@" vanishes at Send.** `tilly.tsx:105`, `links.ts:174`. No card, nothing asked, the field empties. By the letter this is a lost text; it is counted as minor because it is not an address people write. Main makes a card that says it can't open the page. Fix: when a run has no address in it, leave it among the words, or give it the card. Tried: the fault, yes. Main too: no.
3. **[minor, smaller than on main] The fourth social link of a message vanishes at Send.** `links.ts:210`. Three get a card, the fourth none, and nothing says so. Main shows only the first. Named in the hand-over. Fix: keep the ones with no card in the field, or say it. Tried: the fault, yes. Main too: yes, from the second on.
4. **[low, new] An address in Japanese or Chinese letters written straight after another address** (only a closing mark between): its rest is asked without its start. Goes with the fix of major 1 only in part. Tried: yes. Main too: no, it asks nothing.

## Also on main, not from this work

- **A. A double tap on one of Tilly's answer buttons, or on "Try again", asks twice.** `apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:208` and `:210`. The first is stopped, but both go out. The new rule for suggestions was put on the suggestions only. Fix: the same check in both. Tried: yes, twice on both. A major by the brief's line.
- **B. "Not now" drops the typed question.** `TillyAnywhere.tsx:177`. The words are gone from the field and the sheet; a line says what still works. The Ask screen does the same. The owner's choice. Tried: yes.
- **C. Closing the sheet drops a half-written text and its cards.** Round 1's older 4, unchanged.
- **D. A question that waits for the permission and is followed by another typed one is replaced by it.** `TillyAnywhere.tsx:177`. Read in the code, not tried.

## Mixed texts, old rule against new

Two runs of 150,000 made-up texts each: words in ten scripts, marks, emoji and one to three addresses, with and without spaces. The box and the app read the first address the same way in every text.

Run 1, ordinary addresses only: 106,876 the same in both. The kinds of difference:

| Kind | Better or worse than main |
|---|---|
| Closing marks of every script left out of the address | better |
| Links and no words: nothing asked | better |
| A lone mark beside a link is not asked | better |
| Words after an address in a script without spaces are asked | better |
| A later address after such words is asked with them (as main does after a space) | the same rule, more cases |
| An address in Japanese letters straight after another: its rest is asked (minor 4) | worse, rare |
| Words glued to a later address, with no other words: they go with its card, not asked | even: main sends the address with them |
| A social or private address asked where main holds it back: 3 texts, each with three addresses run together | worse, not seen in ordinary writing |

Run 2, with raw letters in paths and hosts too: 59,821 the same in both. Added kinds:

| Kind | Better or worse than main |
|---|---|
| First address right on main, cut here: 34,974 (25,986 with such a path, 8,680 with a mixed host, 308 others where the next address was of these) | worse, major 1 |
| A piece of a social or private address asked, not on main: 28,667 | worse, major 1 |

The numbers show the kinds, not how often people write so: the texts were made to be hard.

Typed in pieces: 562 made-up texts, letter by letter, in picked pieces, pasted, rubbed out, at the end and in the middle. Each address was reported once and whole, none half-written. A long row of marks, "'s" or addresses (20,000 to 44,000 letters) takes under a tenth of a second.

## Tests

- Phone app whole, once, with nothing beside it: `Test Files  194 passed (194)`, `Tests  3123 passed | 2 skipped (3125)`. A first start did not count: the shared packages were not built yet, so no test loaded. It was stopped.
- Phone kit whole: `Test Files  35 passed (35)`, `Tests  1517 passed (1517)`.
- Types, both packages: exit 0. Lint on the changed files and the folder: exit 0.
- New tests on the source of 7a8e11c7e (the two limit numbers added so that the file loads): kit table `Tests  29 failed | 55 passed (84)`; the two app files `Tests  22 failed | 135 passed (157)`. The same as in the hand-over.
- Older tests: none weaker. The few changed lines are all from the first build of this branch: the "'s" cases follow the new rule and still have a line each, "the scheme typed, the rest pasted" now waits and has two more lines, the mic reads the lowest height.
- Snapshots: 10 of 248 differ from main: the two heights, the mic's size and the empty line for the limit.

## Not checked

- A real phone or simulator, a real keyboard, dictation, a real screen reader, the system's own text sizes.
- The tried repairs with the whole phone app: they ran with the kit's box and snapshot tests (381 passed) and the sheet's folder (all its own tests passed) only.
- The whole test runs on the merge with the newest main; only that it merges.
- A live page reader: there is none yet.
- Signed-in people for the recorded no: tried signed out.

## Ready rows for docs/OPEN-ITEMS.md

If the two repairs are made before landing, leave out the first two.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxkit2 round 2, major 1 | packages/ui-native/src/v2/tilly.tsx:65; apps/mobile/src/features/ask/anywhere/shared/links.ts:131 | An address with raw letters of a script without spaces in its path, or a host that mixes them with Latin letters, is cut: the card is for another page and the rest is asked as a question. A repair was tried. To be settled before a page reader is live. | major |
| pxkit2 round 2, major 2 | packages/ui-native/src/v2/tilly.tsx:305 | A text over 200 letters put over a longer one is taken, and Send cuts it to 200. One line in `send` was tried. | major |
| pxkit2 round 2, minor 1 | packages/ui-native/src/v2/tilly.tsx:328 | On iPhone the screen reader does not hear that a long paste was not added. | minor |
| pxkit2 round 2, minor 2 | packages/ui-native/src/v2/tilly.tsx:105; apps/mobile/src/features/ask/anywhere/shared/links.ts:174 | An address whose host starts with "-" or "@" has no card, and Send empties the field. | minor |
| pxkit2 round 2, minor 3 | apps/mobile/src/features/ask/anywhere/shared/links.ts:210 | The fourth social link of a message gets no card and leaves the field without a word. | minor |
| pxkit2 round 2, minor 4 | packages/ui-native/src/v2/tilly.tsx:59 | An address in Japanese or Chinese letters straight after another one: its rest is asked without its start. | low |
| pxkit2 round 2, older A | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:208 | A double tap on one of Tilly's answer buttons or on "Try again" asks twice; the first is stopped. Older than pxkit2. | major |
| pxkit2 round 2, older B | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:177 | "Not now" drops the typed question, here and on the Ask screen. Older than pxkit2; the owner's choice. | low |
| pxkit2 round 1, older 4 | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:65 | Closing the sheet drops a half-written text and its cards. Older than pxkit2; the owner's choice. | low |
| pxkit2 round 2, older D | apps/mobile/src/features/ask/anywhere/TillyAnywhere.tsx:177 | A question that waits for the permission is replaced by the next typed one. Read, not tried. Older than pxkit2. | low |
