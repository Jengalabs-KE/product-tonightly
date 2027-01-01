# pxU5-fix2: "Sign in" with no connection, and the three small points of the check

Status: finished
Ran as: the model and effort named in the brief (effort: medium). No helpers.

## What changed

1. **Major.** On the code page, "That code didn't work." stands only when the server says so of the code. With no connection, too many tries, a server that fails or a gateway's own page, only the reason stands under the field. The server's other two words on a code (used up, ended) count as words on the code, as before. No page says whether an account exists.
2. **Minor 1.** An answer with no words of its own shows the general sentence, on every website page that uses `errorText` of the session.
3. **Minor 2.** A place from Foursquare's open places is named "Foursquare" on an Ask card and on a plan card, also when OpenStreetMap has it too. The test of the labels asks for it.
4. **Minor 3.** It was one line, so it is done: a find on a news page reads "Found on a news page, ...". No row added.

`.review/pxU5-r2.md` is copied in. Only one change to it: branch names stand without their first part.

No limit, no consent word, no database step, no new package.

## The join

Start: `5b8743b0f` joined with `7b08572ae`. The clashes:

| File | What was done |
| --- | --- |
| Ask page (`page.tsx`), `AskForm.tsx`, `askHold.ts`, `ask-source-link.spec.ts`, `ask-consent.test.tsx` | The joined line had not changed these since the shared state that the start commit already holds. The start commit's side stands, which holds both. |
| Seven `.handover/pxL1*.md` | The joined line's words (newer, same reports). |
| `STATUS.md`, `docs/OPEN-ITEMS.md` | Both sides stay. |

`git diff --check` names one empty line at the end of `services/discovery/tests/test_page_reads_round2.py`. It comes with the joined line and was not touched.

## Tests

Web, the changed tests and those beside them (sign-in, terms, Ask), before the last small reshaping of the new tests:

```
 Test Files  16 passed (16)
      Tests  416 passed (416)
```

The whole web app once, on the final code:

```
 Test Files  279 passed (279)
      Tests  4204 passed (4204)
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 297.0 KB.
```

Phone, onboarding and Ask (no phone file changed):

```
 Test Files  37 passed (37)
      Tests  645 passed (645)
```

API, the two changed files:

```
 Test Files  2 passed (2)
      Tests  25 passed (25)
```

Types: clean on web, phone and API. Lint: clean on web and for the four changed API files.

The new tests with the five changed source files taken back:

```
web   Test Files  2 failed (2)   Tests  18 failed | 57 passed (75)
api   Test Files  2 failed (2)   Tests  2 failed | 23 passed (25)
```

No older test was made weaker: one list of labels has one name more. No test runs any more.

## Done when

- 1 to 4 are done: yes.
- The counts are here: yes.
- Pushed: yes, with this file in the last commit.
- No test runs any more: yes.

## Known limits

- All by tests in a made-up page. No browser and no phone was used, and no browser test was run.
- The database tests of the API were not run: there is no local database stack here. The two label changes are covered by tests with a stand-in.
- By reading, not tried: the website's Takes pages and the invited guest's pages have their own error words and do not use the session's `errorText`. Takes may still show the client's short note for an answer with no words (low). Nothing changed there.
- The phone still puts "the" before a source's name. That is already a row (pxU5-fix1, the phone's words for a source).

## What is left

The one check after this repair, then landing by the orchestrator.
