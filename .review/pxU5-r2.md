# pxU5: check, round 2 of 2

The source line on an Ask card, and a new sign-in code that is refused.

Reviewed commit: 5b8743b0f (`claude/pxu5-fix1-aqp7u6`), against 5797a2fa5 (the piece before the repair) and 14a90f3ab (main, looked up again at the end; it is in the reviewed commit). The checker did not write the code. Made-up data only.

Blockers: 0
Majors: 1 (on main too, not made or made worse by this change; it does not hold the landing)
Minors: 3 (two on main too)

Verdict: may it land: **yes**. Both majors of round 1 are closed. The five minors are closed. The join is right.

To know before landing: main does not have pxL2 yet. Landing this commit lands pxL2 too, with its database step 20261224091000. Its own check says it may land (`.review/pxL2-r5.md`), with two majors open as rows.

## Round 1, closed

| Round 1 | Closed? | How it was tried |
| --- | --- | --- |
| Major 1, the date beside a page nobody checked | yes | Every label of the server, for places and events, with and without a website or ticket page, checked and only seen, by the plain record and by the Explore card: 80 cases, and 14 finds from the web. Our date stands only beside the source that has it. A find from the web never says "checked" and keeps its link. An address that is not a plain web address is passed over. |
| Major 2, a new code that is refused | yes | See the next table. |
| Minor 1, the labels | yes | All nine labels read well: "the Plansy team", "Plansy members", "Overture Maps", "a partner of ours", "a data partner", "a listing" and the rest. |
| Minor 2, the two answers with large letters | yes | By the test at 320 to 430 wide and up to 3.5 times the letters, and by reading. |
| Minor 3, the clock on first open | yes | The first-open page is dark in both themes; its path is the one now named. |
| Minor 4, the way to a venue that is words only | yes | The event's page has the same map search as the card had. None without words, or when a linked place can not be read. |
| Minor 5, Tilly's word after a long question | yes | The word always goes; the question loses whole words. |

A new code, on the code page:

| Case | What is seen |
| --- | --- |
| Refused | The reason alone, under the field; the focus is there. |
| No connection | The same, with its own words. |
| Twice in a row | Said both times, and the focus comes back both times. |
| Slow | Nothing is claimed while it is on its way. Two quick taps send one request. Then the reason. |
| Slow, and the person types meanwhile | What they typed stays, and "Sign in" works. |
| After a wrong code | "That code didn't work." goes; only the new code is spoken of. |
| Refused, then a wrong code, then sent | Each time only the line that is so. Nothing is left at the end. |
| Refused, then "Change number" | The phone page is clean. |
| Slow, and "Change number" meanwhile | The reason then stands under the number's field, as on main. |

- **Does a page say whether an account exists?** No. None of the words tried does. The page shows the server's words, and no server file about sign-in changed.
- **Can a code be asked for more often than on main?** No. The wait between two codes, the one request at a time and the server's limits are as on main. One tap is one request.

## Majors

### 1. "Sign in" with no connection says that the code didn't work (main too)

- Where: `apps/web/src/consumer/session/SignIn.tsx:257`: the `catch` of `verify` sets `codeWrong` for every error.
- Trigger: on the code page, a right code and "Sign in" while there is no connection, or while the server refuses for too many tries.
- What is seen: "That code didn't work. We can't reach Plansy right now. Check your connection and try again. Check the last text from Plansy. …"
- Why it is not so: nobody looked at the code. It may be right. The person may ask for a new one for nothing. The true reason stands there too, in the second sentence.
- On main: yes, the same words (by reading: main has the same `catch`, and the same line before the error). It is the near form of round 1's major 2, in the other button. Round 1 did not name it.
- Why it does not hold the landing: this change does not touch it, and main without this change is worse.
- Smallest fix: `setCodeWrong(e instanceof ApiCallError && e.code.startsWith("code_"))`, and one test.
- Tried: yes, in a throw-away copy. Then only the reason stands there, and a wrong code still says so. 278 tests around sign-in stay green.

## Minors

1. `apps/web/src/consumer/session/SessionProvider.tsx:325` (`errorText`), with `packages/contracts/src/client.ts:65`. Trigger: an error answer without words of its own, as a gateway gives. The line under the field is then only "HTTP 502". The words come from main, and other pages show them too. New is only that the code page shows them for a new code; before it said nothing at all. Fix: for such an answer use the general sentence that `errorText` ends with. Not tried.
2. `apps/api/src/modules/ask/catalog.ts:73` (`SOURCE_LABELS`), main too. Trigger: a place that we hold from Foursquare's open places (`fsq`), also when OpenStreetMap has it as well. The list has no name for `fsq`, and it is the first by the alphabet, so the card says "a listing" and names no source. Sources are to be credited (CLAUDE.md, rule 1). Fix: add `fsq: "Foursquare"`, and the same in `apps/api/src/modules/plans/from-request.ts:32`. By reading, not tried. The web has the word for it already; the new test of the labels then asks for it in its list.
3. `apps/web/app/(consumer)/ask/model.ts:65` (`sourceWords`). Trigger: a find from the web on a news page. The card says "Found on the news, 10 days ago", which reads like television. Fix: one more label, "News" as "a news page". Seen in the lines, fix not tried.

## The join and the rest

- **The privacy page.** Every line of the page is word for word a line of pxL2 or of the piece with the repair about Tilly. No added line of either side is lost, and no old line of main came back. The same for the page about deleting an account, the two pages of the site, the three legal papers and `docs/OPEN-ITEMS.md`, apart from the repair's own new row.
- **Nothing else changed.** The repair touches seven code files on web and phone, each for a point of round 1. No consent word, no limit, no server file, no database file, no package. The differences in server and packages against pxL2 are the repair about Tilly's, checked before.
- **Tests.** Without the change, 21 web tests and 2 phone tests are red. The new tests that are green without it hold what must stay. In older tests nothing was taken away: the clock's test has one page more, and the event page's stand-in can name its venue.

Tests: pass

```
web, the changed tests and their neighbours (Ask, consent, sign-in, terms, privacy pages)
 Test Files  14 passed (14)
      Tests  373 passed (373)
phone, the two changed files
 Test Files  2 passed (2)
      Tests  35 passed (35)
site, the app's privacy page
 tests 30, pass 30, fail 0
```

Types: clean on web and phone. Lint: clean for the changed files.

Without the change (the files of 4fe20076e under the new tests):

```
web    Test Files  5 failed | 1 passed (6)   Tests  21 failed | 154 passed (175)
phone  Test Files  2 failed (2)              Tests  2 failed | 33 passed (35)
```

The repair counted 20 on the web, this check 21. All are new tests. One of them fails only because the new function is not there yet.

## Not checked

- The whole web and phone suites: the repair ran them, here only what the points need.
- A browser or a phone: all by tests in a made-up page and by reading. The repair looked at the pages in a browser.
- The real server and its database. The card lines were made with the server's own functions for dates and Explore cards, and with records in the shape of `catalog.ts`.
- pxL2 itself, and its database tests: it has its own check.
- The guests' and the venues' sign-in pages: not part of this piece.
- The phone's words for a source: the repair has a row for them.

## Rows for docs/OPEN-ITEMS.md

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxU5 round 2, major 1 (main too) | `apps/web/src/consumer/session/SignIn.tsx` (`verify`) | "Sign in" with no connection, or after too many tries, says "That code didn't work." though nobody looked at the code. Set `codeWrong` only for the server's `code_` errors, and a test. Tried: 278 tests stay green. | major |
| pxU5 round 2, minor 1 | `apps/web/src/consumer/session/SessionProvider.tsx:325` (`errorText`) | An error answer without words shows as "HTTP 502" on the page. Use the general sentence. | minor |
| pxU5 round 2, minor 2 (main too) | `apps/api/src/modules/ask/catalog.ts:73`, `apps/api/src/modules/plans/from-request.ts:32` | A place from Foursquare's open places is "a listing" on the card, also when OpenStreetMap has it too. Give `fsq` its name. | minor |
| pxU5 round 2, minor 3 | `apps/web/app/(consumer)/ask/model.ts:65` | "Found on the news" for a news page. Say "a news page". | minor |
