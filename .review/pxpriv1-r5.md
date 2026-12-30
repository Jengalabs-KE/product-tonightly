# pxpriv1, round 5: short check of the one extra repair of the privacy pages

Reviewed commit: 5c70a0bb2, against ef48d509a and `origin/main` at d9959bbac.

The repository is public. An open privacy fault is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- The major of round 4 is closed in all three places, in both builds.
- One sentence is added in each place. No other word on any page is changed.
- The new tests are red without the sentence. No older test is weaker.
- Three minors are left. None of them holds this back.

Blockers: 0

Majors: 0

Minors: 3

1. **minor, website `/delete-account`, website `/takedown` (after sending), web app `/delete-account`.** The new sentence is right, but it is shorter than `/privacy` on one point. Main too: main has no such sentence at all.
2. **minor, website and web app `/delete-account`.** The new sentence can be read wider than it is meant. The same small change of words closes 1 and 2. Main too: no.
3. **minor, website `/takedown`, "What we do".** One time on this page is not on `/privacy`. The fix belongs on `/privacy`. Main too: yes. This repair did not touch it.

## 1. The three places against `/privacy`, word by word

`/privacy`: "Removal requests: your contact details go 12 months after we close them. We keep the request and what we did for 7 years, to show we acted."

The new sentence: "We keep a removal request itself, and what we did, for 7 years."

| Place | Forms host build | Own database build | Agrees? |
| --- | --- | --- | --- |
| website `/delete-account`, "Anything else" | there, once | there, once | yes: the same thing kept, the same time. Minors 1 and 2 |
| website `/takedown`, after sending | there, once | there, once | yes. Minor 1 |
| web app `/delete-account`, "Anything else" | there, once | the web app has one build only | yes. Minors 1 and 2. Row "pxpriv1-fix2, #6" still stands |

Is it so? The clean-up in our own database deletes removal requests after 7 years. The record of processing (docs/legal/08) says 7 years too. At the forms host a person does it by hand, and I can not see that.

## 2. Times on other pages for what a person sent with a form

I read each sentence with a time on every built page of the website, in both builds, and the web app's pages in the source.

| Page | Time | On `/privacy`? |
| --- | --- | --- |
| website `/delete-account`; `/takedown`, three places; web app `/delete-account` | once a month; about a month | yes |
| the three places of this repair | 7 years | yes |
| website and web app `/takedown-policy`, "Records" | 7 years | yes |
| website `/takedown`, "What we do" | see minor 3 | **no** |

- The times of 24 hours and 3 working days say when we act on a listing. They do not say how long we keep something.
- The home page, `/venues`, `/organisers`, `/support` and `/thanks` name no time for keeping or deleting what was sent.
- The web app's venue pages name a time for checking a claim. That row is open already (r3, minor 4).

## 3. Is any other word changed?

No. I built the website from the old and from the new pages, in both builds, and compared every file.

- 27 files in each build, the same list. Two differ: `/delete-account` and `/takedown`. Without the sentence they are equal to the old ones.
- Web app: one line of one page, and only the sentence is added.
- Beside the pages: two test files, two rows in `docs/OPEN-ITEMS.md`, the hand-over and the copy of the round 4 report.

## 4. Tests

- New: two tests on the website, one in the web app, and one line more in the test of the own database build. All are red without the sentence. The two website tests look at one page each, so each place is held by its own test.
- They read the years from `/privacy`, so they fail if that page gets another time.
- Older tests: one was renamed, because it now checks one thing more. No line of an older check was taken out or changed.

Tests: pass

```
website, all                                      # tests 63   # pass 63   # fail 0   # skipped 0
web app: same as the website's, privacy, terms,
  community rules, takedown policy, deletion      Test Files  7 passed (7)   Tests  35 passed (35)

red wanted, the three pages without the sentence
website (app-privacy.test.ts)                     # tests 30   # pass 27   # fail 3   # skipped 0
web app (site-pages.test.tsx)                     Test Files  1 failed (1)   Tests  1 failed | 8 passed (9)
red wanted, only the web app's page without it
web app (site-pages.test.tsx)                     Test Files  1 failed (1)   Tests  3 failed | 6 passed (9)
```

Not checked:

- Types, lint, the web app's other tests and its size check. The author's hand-over has counts for them. I did not run them again.
- The api, the agents, the phone app and the database tests. No file of theirs changed in this repair.
- The pages in a browser. I read the built pages.
- Whether a person really does the work by hand, and whether the words are enough in law.
- Sentences that this repair did not change, other than those with a time.

Verdict: may it land: **yes**. Main has not moved, so it can land by fast-forward.

## Ready rows for `docs/OPEN-ITEMS.md`

The row "pxpriv1 check, r4, major 1" is closed. Take it out when this lands.

```
| pxpriv1 check, r5, minors 1 and 2 | website `/delete-account`; website `/takedown`, after sending; web app `/delete-account` | The sentence on how long a removal request is kept is shorter than `/privacy` on one point, and on `/delete-account` it can be read too wide. The owner has the detail. One change of words closes both. | minor |
| pxpriv1 check, r5, minor 3 (main too) | website `/privacy`; website `/takedown`, "What we do" | One time on `/takedown` is not on `/privacy`. The owner has the detail. One sentence on `/privacy`. | minor |
```
