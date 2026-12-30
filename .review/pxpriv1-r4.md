# pxpriv1, round 4 of 4: short check of the last repair of the privacy pages

Reviewed commit: ef48d509a, against 0ca8a45f2 and `origin/main` at d9959bbac.

The repository is public. An open privacy fault is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- The major of round 3 and its minors 1 to 3 are closed, each by its own trigger, in both builds.
- One major is open, of the same kind as the one in round 3. Main has it too, and wider. It is one sentence.
- Nothing is changed that the repair does not name. The new tests are red on the old pages. No older test is weaker.

Blockers: 0

Majors: 1

1. **major, website `/delete-account`, website `/takedown` (after sending), web app `/delete-account`.** One case that `/privacy` names is left out. Smallest fix: one more sentence in each of the three places, with facts that `/privacy` already states. Tried: yes, the website's tests stay green (61 of 61) and so does the test that holds the web app's page to the website's (8 of 8). Main too: yes, and main's words are further from `/privacy`. Round 3 saw a part of this and did not count it.

Minors: 1

1. **minor, `/community-rules`, website and web app; docs/legal/04.** The rule that one says who is in a photo is rightly gone, because nobody is asked today. No row says that it must come back when that step is built. Smallest fix: the row below. Tried: not needed. Main too: no.

## 1. Round 3, each by its own trigger, in both builds

"Default build" keeps forms at the forms host. "Own database" is the other build. I built both and read the pages.

| Item | Default build | Own database | How I know |
| --- | --- | --- | --- |
| major 1, `/takedown` | closed: the sentence stands after each of the three places that name the month | closed: no month and no mail box is named, as on `/privacy` | built pages; test red on the old page |
| the same words on `/delete-account` | closed, website and web app | closed on the website. The web app can not know the build: row "pxpriv1-fix2 #6" says so | built pages; tests red on the old pages |
| minor 1, "for a short time" | closed, both apps | closed | no built page says it; test red on the old page |
| minor 2, the row on an automatic answer | closed, both apps and docs/legal/05 | closed | no built page says it; test red on the old page |
| minor 3, our own note on `/community-rules` | closed, both apps and docs/legal/04 | closed | no built page says it; test red on the old page |

## 2. Each changed sentence: true today, and in line with `/privacy`?

| Sentence | True today? | Agrees with `/privacy`? |
| --- | --- | --- |
| "If a notice of your form went to our mail box, that copy can stay longer." | yes | yes, the same words |
| `/takedown`, "Leaving the waitlist?" | yes, if the monthly work is done | yes |
| `/takedown`, "Something else?" | the same | yes. "Another of our forms" leaves the open case out |
| `/takedown`, after sending | the same | **no, in one case: the major** |
| both `/delete-account`, "Anything else", default build | the same | **no, in one case: the major** |
| website `/delete-account`, own database: "can take longer." | yes | yes, no time is named |
| `/privacy/app` and web `/privacy`: "until you close the tab, what you typed before you sign in" | yes. It is kept for that tab only. It goes sooner when the person saves or signs out | the two notices say the same |
| both `/takedown-policy`, the row taken out | yes | yes |
| both `/community-rules`, "Never post a photo where a child can be recognised." | a rule, unchanged | yes |
| both `/community-rules`, "A person checks your report." | yes, as built: a report by a person waits in a queue, and only staff can close it. The one automatic closing is for reports that the system itself made | not named there |

I looked at every place in the web app that stores something in the browser. Text typed before sign-in is kept in one place only, beside the plans and saves that the notices name.

## 3. Is anything changed that the task does not name?

No.

- The repair: ten pages and documents, three test files, `docs/OPEN-ITEMS.md` and its hand-over. All changed words are in the author's table.
- The one line of code reads the build's setting on website `/delete-account`, as `/takedown` does.
- The merge of main has the same content as the merge that git makes alone. Main has not moved since.
- The rows in `docs/OPEN-ITEMS.md` are right.
- I did not have the author's brief. I compared with the hand-over and with round 3.

## 4. Tests

- New website tests: three, and all are red on the old pages. Each of the five website pages, put back alone, makes at least one test fail.
- Web app: each of the four pages, put back alone, fails its own test.
- Older tests: three lines changed. Each asks for the new words in full, or for one sentence more. None is weaker.
- The test called "no page says..." reads one page for each phrase. I searched all pages of both builds: none has them.

Tests: pass

```
website, all                                  # tests 61   # pass 61   # fail 0
website, the major's fix tried                # tests 61   # pass 61   # fail 0
website, types and lint                       0 errors, 0 warnings, 0 hints. Lint clean
web app: privacy, community rules, takedown
  policy, saved link, browser keys, legal,
  terms, child safety, same as the website's  Test Files  16 passed (16)   Tests  174 passed (174)
web app: what a deletion covers, kept Takes,
  terms list, saved link, signed out          Test Files  7 passed (7)     Tests  67 passed (67)
web app, the major's fix tried, same as the
  website's                                   Test Files  1 passed (1)     Tests  8 passed (8)
web app, types                                clean
web app, lint of the changed folders          clean

red wanted, website (app-privacy.test.ts)
all old pages                                 # tests 28   # pass 23   # fail 5
only /community-rules old                     # tests 28   # pass 27   # fail 1
only /delete-account old                      # tests 28   # pass 25   # fail 3
only /privacy/app old                         # tests 28   # pass 26   # fail 2
only /takedown-policy old                     # tests 28   # pass 27   # fail 1
only /takedown old                            # tests 28   # pass 27   # fail 1

red wanted, web app (4 files)
old web pages                                 Tests  5 failed | 14 passed (19)
old web pages, website pages and documents    Tests  1 failed | 18 passed (19)
```

- The last line fails once only, because three of the four tests compare two copies that were both old. The website's own tests catch those.
- My first red run did not count: it had not put the old pages back. My first type check of the web app failed because my install was not complete. Both were run again, and the counts above are from the second runs.
- The two web app lines overlap in the saved link tests.

Not checked:

- Whether a person really does the monthly work or reads the reports, and whether the words are enough in law.
- The sentences that this repair did not change. Rounds 1 to 3 did.
- The rest of the web app's tests, its whole lint and its size check. The api, the agents, the phone app and the database tests. No file of theirs changed in this repair.
- The pages in a browser. I read the built pages.

Verdict: may it land: **yes**. In every place it is nearer to `/privacy` and to what is done than main. The open major is on main too, in a wider form, so holding this back would leave the worse words up. Add the one sentence in the same landing if you can, or next. It was tried and needs no new round.

## Ready rows for `docs/OPEN-ITEMS.md`

```
| pxpriv1 check, r4, major 1 (main too) | website `/delete-account`; website `/takedown`, after sending; web app `/delete-account` | One case that `/privacy` names is left out. The owner has the detail. One sentence in each place. | major |
| pxpriv1 check, r4, minor 1 | website and web app `/community-rules`; docs/legal/04-community-rules.md | When P2 step 2.4 is live (who is in a photo, and hiding a reported photo at once), put those two rules back on the page. | when P2 step 2.4 lands |
```
