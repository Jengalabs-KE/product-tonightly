# pxpriv1-fix3: privacy pages, last repair (words only)

Status: finished

Model and effort: sonnet, medium, as the brief names. The session can not read its own effort setting.

Branch: the one assigned to this session. Start: 0ca8a45f2 with main d9959bbac merged in, no conflict. The third check's report is in `.review/pxpriv1-r3.md`.

## Changed words, for the owner

"Mail box sentence" is: "If a notice of your form went to our mail box, that copy can stay longer."

| Page | Before | After |
| --- | --- | --- |
| website `/takedown`, "Leaving the waitlist?" | ...about a month after you ask. | the same, then the mail box sentence |
| website `/takedown`, "Something else?" | ...a person does that by hand, once a month. | the same, then the mail box sentence |
| website `/takedown`, after sending | ...by hand, once a month. We'll tell you what we did. | the mail box sentence stands between the two |
| website and web app `/delete-account`, "Anything else" | ...a person deletes that by hand, once a month. | the same, then the mail box sentence |
| website `/delete-account`, only in the build with our own database | What you sent with a form on our website can take longer: a person deletes that by hand, once a month. | What you sent with a form on our website can take longer. |
| website `/privacy/app`; web app `/privacy`, "In this browser" | and, for a short time, what you typed before you sign in | and, until you close the tab, what you typed before you sign in |
| website and web app `/takedown-policy`; docs/legal/05 | row "We confirm we got your notice: At once (automatic), with a reference number" | row taken out |
| website and web app `/community-rules`; docs/legal/04, "People in your photos" | ...a child can be recognised. When you add a photo, you tell us who is in it; a photo without that answer is shown only to you. (From P2 step 2.4; not live yet: today nobody is asked who is in a photo.) | ...a child can be recognised. |
| the same, next line | If you are in someone's photo and did not agree, use Report. We hide the photo at once and decide within 24 hours. (From P2 step 2.4; not live yet: today a report can only target a whole Take, and a personal_data report hides it only when its text holds a phone number.) | If you are in someone's photo and did not agree, use Report. A person checks your report. |

Two things to look at:

- "A person checks your report." names no time, because the old words tied 24 hours to a hiding that does not happen. `/takedown-policy` still names its times.
- docs/legal/04 changed too, because a test holds both pages to it word for word. Its internal table was not touched.

No code of a form and no server file changed. The one code line added reads the build's setting on website `/delete-account`, the same way `/takedown` does.

## Each changed page read against `/privacy`

Read as built (website, default build): `/takedown`, `/delete-account`, `/takedown-policy`, `/community-rules`, `/privacy/app`. I found no sentence on them that disagrees with `/privacy`. The web app's pages are held to the website's words or to docs/legal by tests, except `/privacy`, where one phrase changed.

## Tests

```
website, all                                  # tests 61   # pass 61   # fail 0
website, types                                0 errors, 0 warnings, 0 hints
website, lint                                 clean
web app: community rules, takedown policy,
  privacy, delete-account, pages same as the
  website's, terms list, child safety, legal,
  saved link, signed out, consent, claims     Test Files  25 passed (25)   Tests  166 passed (166)
web app, types; lint (whole app)              clean

red wanted, old pages and documents with the new tests
website                                       # tests 61   # pass 56   # fail 5
web app (4 files)                             Test Files  1 failed | 3 passed (4)   Tests  1 failed | 18 passed (19)
```

- The first run of the 25 web files had 1 failure of 166, in `signed-out.test.tsx` (a `/plans` sign-in case, no file of it changed). Alone it passed 46 of 46, twice with the change and once without, and the second run of all 25 passed. It looks shaky under load.
- Not run: the rest of the web app's tests, its size check, the api, the agents, the phone app, database tests. No file of theirs changed.

## Done when

- 1, the mail box sentence: closed, with tests (every page that names the month says it; the build with our own database says neither).
- 2, "until you close the tab": closed, with tests.
- 3, the takedown row and the community rules: closed, with tests.
- 4, rows for the owner: added to `docs/OPEN-ITEMS.md` (r3 minors 4 and 5).
- Counts here: yes. Pushed: yes, with this file. No test runs any more: yes.

## Known limits

- The web app's `/delete-account` can not know which build the website uses, so it always says the month and the mail box sentence.
- On `/takedown` the mail box sentence stands three times, twice side by side, because it follows each place that names the month.
- `/community-rules`, "Report something" and "What happens if rules are broken" were not checked against what happens today. Only the two lines the check named were changed.

## What is left

- The rows in `docs/OPEN-ITEMS.md`. Row "pxpriv1-fix2 #6" now speaks of the web app's copy only.
