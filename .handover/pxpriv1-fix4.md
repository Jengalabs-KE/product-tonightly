# pxpriv1-fix4: privacy pages, the one extra repair (words only)

Status: finished

Model and effort: opus, medium, as the brief names. The session can not read its own effort setting.

Branch: the one assigned to this session. Start: ef48d509a, which already holds main at d9959bbac (main has not moved). The fourth check's report is in `.review/pxpriv1-r4.md`.

The brief allows this repair only if the owner allowed it (list 130). That list is not in the repository, so I could not check it. I took the start of this session as the yes. Please check before landing.

## What changed

The sentence: "We keep a removal request itself, and what we did, for 7 years."

| Page | Where | Builds |
| --- | --- | --- |
| website `/delete-account` | last sentence of "Anything else" | both |
| website `/takedown`, after sending | before "We'll tell you what we did." | both |
| web app `/delete-account` | last sentence of "Anything else" | the web app has one |

Compared with `/privacy`: "Removal requests: your contact details go 12 months after we close them. We keep the request and what we did for 7 years, to show we acted." Same things kept, same time. A test reads the time from `/privacy` and fails if the two differ.

No other word on a page changed. `docs/OPEN-ITEMS.md` has the two ready rows. The first one is marked "closed by pxpriv1-fix4", because this repair closes it. The file's own rule is to delete a closed row, so it can go when this lands.

## Every page that names a time for what a person sent with a form

Read as built in both builds (website), and in the source (web app), against `/privacy`.

| Page | What it names | Result |
| --- | --- | --- |
| website `/delete-account` | once a month; no time in the build with our own database | agrees now, with the sentence |
| website `/takedown`, after sending | the same | agrees now, with the sentence |
| web app `/delete-account` | once a month | agrees now, with the sentence |
| website `/takedown`, "Leaving the waitlist?" | about a month, waitlist details only | agrees |
| website `/takedown`, "Something else?" | once a month, "another of our forms" only | agrees |
| website and web app `/takedown-policy`, "Records" | every notice and what we did, 7 years | agrees |
| website `/privacy`, "Our reason for using it" | once a month; the times stand lower on the same page | agrees |

These name no time for keeping or deleting what was sent with a website form: home page (waitlist form and questions), `/venues`, `/organisers`, `/support`, `/thanks`, `/community-rules`, `/child-safety`, `/terms`. The app notice (`/privacy/app`, web app `/privacy`) and the web app's plan link pages name times for the app only.

## Tests

One new test for each place, and one line more in the test of the build with our own database.

```
red wanted, the three pages without the sentence, new tests
website (app-privacy.test.ts)                 # tests 30   # pass 27   # fail 3
web app (site-pages.test.tsx)                 Test Files  1 failed (1)   Tests  1 failed | 8 passed (9)

with the sentence
website, all (it builds both builds)          # tests 63   # pass 63   # fail 0
website, both builds built on their own       exit 0, exit 0; the sentence is once on each of the two pages in each
website, types                                0 errors, 0 warnings, 0 hints
website, lint                                 clean
web app, all                                  Test Files  240 passed (240)   Tests  3148 passed (3148)
web app, size check                           First screens: 67 measured, 0 over 300.0 KB; biggest 299.7 KB
web app, types; lint                          clean; clean
```

- The website's tests ran first, then the web app's tests, then its size check, with nothing beside them. Types and lint ran before that, together.
- The first two red runs of the web app did not count: the shared packages were not built yet. The count above is from the third.
- Not run: the api, the agents, the phone app, the database tests. No file of theirs changed.

## Done when

- 1, the sentence in three places, both builds, with a test for each: done. Other pages read and listed: done.
- 2, the two ready rows: done.
- Counts here: yes. Pushed: yes, with this file. No test runs any more: yes.

## Known limits

- The size check's biggest page, a plan's page, is at 299.7 KB of 300. This repair does not touch it, but there is almost no room left.
- The web app's `/delete-account` can not know which build the website uses (row "pxpriv1-fix2, #6").

## What is left

- The older rows in `docs/OPEN-ITEMS.md`. Nothing of this task.
