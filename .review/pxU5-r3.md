# pxU5: check, round 3 (of the repair pxU5-fix2, very short)

"Sign in" with no connection, two names of sources, and the join with the line that lands next.

Reviewed commit: fc76fd7fb (`pxu5-fix2-8nytf3`), against 5b8743b0f (the piece before the repair) and 7b08572ae (the line that lands next). Main is at 7aa5d5ce9; it is in the reviewed commit, so landing is a plain step forward. The checker did not write the code. Made-up data only.

Blockers: 0
Majors: 0
Minors: 4 (1 from this change, and it has a row already; 3 older, on main too)

Verdict: may it land: **yes**. The major of round 2 is closed, and its three minors too. Nothing of either line is lost in the join.

To know before landing: this commit brings all of 7b08572ae with it, also its two database steps (20261224090800 and 20261224090900). They were not part of this check.

## 1. The major, by its own trigger and near forms

Each was tried on the code page, in a made-up page: once alone, once after a wrong code, and then with a right code, or a wrong one again.

| Case | What stands under the field |
| --- | --- |
| No connection | "We can't reach Plansy right now. Check your connection and try again." |
| Too many tries | "Too many tries. Try again in 2 min." |
| The server fails, with words of its own | Its words. |
| A gateway's own page, an empty answer, a good answer that is not ours to read | "That didn't work on our side. Try again in a moment." |
| A word from the server that this page does not know | The server's words. |
| The account is suspended | Only that. It no longer says first that the code didn't work. |
| Slow | Nothing is claimed while it is on its way, also after a wrong code. The button is off. Then only the reason. |
| A wrong code | "That code didn't work." and how to get a new one. |
| An old code, a used code | "That code didn't work.", with the server's reason. |
| A right code after each of these | The person goes on. Nothing is left on the page. |
| The page for an invite code: no connection, then a used code | Only the reason; then "That code didn't work." with the server's reason. |

- "That code didn't work." stands only for the server's three words on a code (wrong, used up, ended). By the contract it has no others.
- **Other pages that use `errorText` of the session.** All uses were read. The change reaches them only for an answer with no words: they then show the general sentence in place of a technical note. The pages that say first what was not done ("may not be saved") still read right with it. No page compares these words, and the one that looks at the error itself (sending a report) is as before.
- **The invited guest's pages and the venue's pages** have their own `errorText`. They say that a code isn't right only for the server's word that it is wrong, and they have the general sentence already. Not touched.
- **Does a page say whether an account exists?** No. No words about an account were added, and no server file about sign-in changed. The server's words that an account is suspended or deleted come only after a right code for that number, as before.

## 2. The labels of sources

Every label that the server can give was put through the card: thirteen of our own and seven of a find on the web, each also as "not checked yet".

- "Checked 3 days ago · Foursquare" and "Found on a news page, 3 days ago" are right.
- The others read as in round 2. None is empty, and no find on the web says "checked", other than "not checked yet".
- The Ask and the plan give the same name for the same record.

## 3. The join

The join was made again by the machine and laid beside the real one. They differ only where the machine found a clash (16 files).

- **Files that only one line changed:** all are word for word as in that line.
- **Files that both lines changed:** every line that either added was looked for in the join. Nothing of 5b8743b0f is missing, apart from seven older hand-over notes, where the newer words stand. Of 7b08572ae, lines are missing only in four files of Ask. Those four files are, as they stand in 7b08572ae, an earlier state in the history of 5b8743b0f, which pxU5 then changed on purpose. No line that one side took away came back.
- **The privacy page**, the page with a person's answers, the consent words, Tilly's answer, the legal paper and the site's page: the same in both lines and in the join.
- **Ask and its consent:** as in 5b8743b0f. **The top bar and search:** as in 7b08572ae, which holds what 5b8743b0f had there.
- **The event page** holds both: the new parts of 7b08572ae and the way to a venue that is words only.
- `packages`, `services` and `supabase` are the same as in 7b08572ae.
- No clash mark is left in any file.

The repair's table of clashes leaves out two files, `AskAnswer.tsx` and `AskHeld.tsx`. They were settled like the other Ask files, and rightly.

## 4. Nothing else changed

After the join the repair touches five code files, each for one of the four points, and four test files. No limit, no consent word, no database step, no package.

Tests: pass

```
web: sign-in, Ask, consent, privacy, search, top bar
 Test Files  32 passed (32)
      Tests  555 passed (555)
api: the two changed files
 Test Files  2 passed (2)
      Tests  25 passed (25)
site: the app's privacy page
 tests 30, pass 30, fail 0
this check's own tests, thrown away afterwards
 sign-in      Tests  32 passed (32)
 labels       Tests  1 passed (1)
```

Types: clean on web and API. Lint: clean for the changed files.

Without the change (the five code files of the join under the new tests), web:

```
 Test Files  2 failed (2)
      Tests  18 failed | 57 passed (75)
```

The repair counted the same 18. All are new tests, but for the list of labels, which has one name more. No older test is weaker. The two API tests were not turned red here; the repair did that.

## Findings

No blocker, no major.

1. **Minor, from this change, has a row already.** `apps/mobile/src/features/ask/components/OptionCard.tsx:49`. Trigger: a place from Foursquare's open places on an Ask card on the phone. It said "the listing"; now it says "the Foursquare". The source is named now, so it is better than before, but it reads badly. Fix: the web's words for each label, as the row "pxU5-fix1, seen: the phone's words for a source" says. Main: the "the" yes, this name no.
2. **Minor, older, main too.** `packages/contracts/src/client.ts:50`. Trigger: the connection is lost while the answer is coming in. The page says "That didn't work on our side" and not that the connection was lost. Tried. Fix: read the body inside the same `try` as the request, so that it counts as no connection.
3. **Minor, older, main too.** `apps/web/src/consumer/session/SignIn.tsx:258`, with the server's word. Trigger: a right code reaches the server, its answer is lost, and the person presses "Sign in" again with the same code. The server counts that code as used and gives its one word for a code that is not good. The page then says "That code didn't work. Check the last text from Plansy. …", and asking for a new code is named only for an older one. A new code helps. By reading, not tried. Fix: one more sentence after an answer that did not come: ask for a new code if this one is not taken.
4. **Minor, older, main too.** `apps/api/src/modules/ask/catalog.ts:73` and `:339`, `apps/api/src/modules/plans/from-request.ts:32` and `:128`. Trigger: a place whose first source by the alphabet has no name in the list (`wikidata`, `wikimedia_commons`, `venue_site`, and the keys that begin with `own.` or `vendor.`). The card says "a listing", and for `own.` and `vendor.` keys also when a source with a name stands behind it. By reading, not tried. Fix: take the first source that has a name, and name `wikidata`.

## Not checked

- The whole web and phone suites: the repair ran them on the final code. No phone file changed after the join.
- A browser or a phone: all by tests in a made-up page and by reading.
- The database tests: there is no database here, and the repair adds no step.
- The pieces inside 7b08572ae themselves: they have their own checks.
- What rounds 1 and 2 looked at already.

## Rows for docs/OPEN-ITEMS.md

Round 2's four rows are closed by this repair and need not go in.

| Source | File | Finding | Severity |
| --- | --- | --- | --- |
| pxU5 round 3, minor 2 (main too) | `packages/contracts/src/client.ts:50` | A connection lost while the answer comes in reads "That didn't work on our side". Read the body inside the same `try` as the request. | minor |
| pxU5 round 3, minor 3 (main too) | `apps/web/src/consumer/session/SignIn.tsx` (`verify`) | After a right code whose answer was lost, the same code again reads "That code didn't work." Say then that a new code helps. By reading. | minor |
| pxU5 round 3, minor 4 (main too) | `apps/api/src/modules/ask/catalog.ts:339`, `apps/api/src/modules/plans/from-request.ts:128` | A source with no name in the list makes the card say "a listing", at times in front of one that has a name. Take the first with a name; name `wikidata`. By reading. | minor |
