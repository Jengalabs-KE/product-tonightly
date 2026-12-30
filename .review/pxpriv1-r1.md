# pxpriv1, round 1: the three public privacy pages

Reviewed commit: aea666a6d9362c6b3acb4d8442455d9f3bbc0d7f, against `origin/main` at 467162255.

The repository is public. An open privacy fault is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- The change makes the pages more true. I found no new untrue statement about what is kept, shared or sent.
- Nothing is stored, loaded or sent that the pages do not name, apart from a few small browser marks (minor 4).
- Two majors stay open. Both were there on main, and both already have a row. This change does not make them worse.
- The new tests fail on the old pages. No older test is weaker.

Blockers: 0

Majors: 0 new. 2 open from before, both on main too.

1. **major, website `/privacy`.** One open privacy point. I came to one by myself. The author's point 1 gives no detail in the repository, so I could not tell if it is the same one. On main too. Not tried: it needs the host's settings.
2. **major, website `/privacy/app` and web app `/privacy`.** One statement can not be told from the code. It is on main in the website's notice. This change also puts it on the web app's page (`apps/web/app/(consumer)/privacy/page.tsx:25`), but the row in `docs/OPEN-ITEMS.md` names the website only. Smallest fix: add the web page to that row, and check the live setting before either page goes out. Not tried: the live server was not looked at.

Minors: 9

1. **minor, `apps/site/src/pages/privacy/app.astro:196` against `:167`.** The row on AI providers says "after you say yes". Line 167 says the website does not ask first. Nothing is sent today, so nobody is told a wrong fact about today. It becomes a major the day live answers are switched on for the web. Smallest fix: make the web ask first before live answers are switched on, or say in the row that the yes is on the phone. Tried in the browser with no answer given: Tilly answered from our own server, with 0 outside requests. After a no it did not answer. The row is on main too. The line that conflicts with it is new.
2. **minor, `apps/web/app/(consumer)/privacy/page.tsx:39`.** "On the web we never ask for your location." The web app's own privacy settings have a Location switch that opens the question "Use your location?" (`apps/web/src/consumer/me/consentFlow.ts:30`). No position is taken. Smallest fix: "On the web we never take your location: you type an area." Tried: the question opens. New words in this change.
3. **minor, `apps/web/app/(consumer)/privacy/page.tsx:19`.** The row on guests by plan link names one short suggestion only. The full notice (`app.astro:153`) also names first name, answer, votes, photos and bill part. The two pages do not agree on guests. Smallest fix: "Your first name if you add it, your answer, your votes, and what you add to the plan", then the words that are there now. Tried: a guest's own data page lists name, answer and votes. On main too.
4. **minor, `app.astro:163` and `:154`, `page.tsx:26`.** The lists of what the browser keeps are not complete. Missing: a few small settings and marks, saved events, and when a plan link was opened. The web page also leaves out the list of plan links. None of them holds a name or an answer. Smallest fix: add "and small settings and marks that make the site work", add "when you opened it", and add the plan links to the web page. Tried. Partly on main too.
5. **minor, `apps/web/src/consumer/session/SignIn.tsx:362`.** Outside the three pages. The sign-in screen links to the web page but still says "We never show it to anyone" about the number. The change took the same promise off the page, because it was not so. It also says friends can add you by number, which is not switched on. Smallest fix: "We use your number to sign you in. It is not on your profile." The phone's screen has the same words on friends (`apps/mobile/src/features/onboarding/screens/Phone.tsx:126`). Seen in the browser. On main too.
6. **minor, `app.astro:123`.** "With your yes we also use the tastes you pick…" can read as if the first half needs no yes. The next cell and the code ask for a yes for all of it. Smallest fix: "Only with your yes. We also use the tastes you pick and the places you have been." Read in code, not tried. New words in this change.
7. **minor, `page.tsx:71`.** Main promised that the full notice "is published here before the public launch". Now there is a link when the website has an address, and an email address when it has none. That is honest. But the promise of a full notice before launch is gone, and the setting is empty by default. Smallest fix: a row that says the website's address must be set before the public launch. Tried without an address: no link, the email shows. New.
8. **minor, website `/privacy`.** Two privacy points in the kind of build that keeps forms in our own database. That build is not used today. They become major the day it is. On main too. Both tried on made-up data. One of the two does not apply to the website's own older database set-up.
9. **minor, website `/privacy/app`.** One privacy point on the statistics store, which is not switched on. Mend it before it is. On main too. Read in code, not tried.

Tidy-up, not counted: a made-up-data view of the map (`apps/web/app/(consumer)/explore/v3/ExploreV3.tsx:55`) calls the browser's position. The site's header blocks it and the live map does not have it.

## 1. My own count

Done before I read the author's count. One statement is one table row, list item or paragraph, in the words **after** this change. The author counted the words before it, so the totals differ.

| Page | Statements | True | Untrue in part, or unclear | Can not be told from the code, or for a person or the advocate |
| --- | --- | --- | --- | --- |
| website `/privacy` | 32 | 22 | 0 (2 in the build not used today) | 10 |
| website `/privacy/app` | 133 | 109 | 4 (minors 1, 4 twice, 6) | 20 |
| web app `/privacy` | 26 | 21 | 3 (minors 2, 3, 4) | 2 |
| Total | 191 | 152 | 7 | 32 |

- "Can not be told" is mostly: what a person must do by hand or by email in a set time, the host's and providers' own behaviour, contracts, the region of the servers, backups, company facts, and what is switched on on the live server.
- The author's 23 mended statements: I agree they needed it, and the new words match the code, apart from minors 1, 2 and 6.
- The author gave the web app's page 0 open. I put 2 there: the statement in major 2 and the company facts.

Keep times, tried on a test database with made-up rows and the nightly clean-up:

- The waitlist went 90 days after the city opened. Tilly's words went at 91 days, her record at 13 months, a device at 91 days (one at 89 days stayed), and a consent after 7 years (one of 6 years stayed).
- Account deletion: the person, the sign-ins and Tilly's words went. The consent stayed. Tilly's record stayed without a name. All as the notice says.
- The other keep times were read in the last version of each function, not run.

## 2. In the browser

Made-up people, a local server and a local database. Phone width for all pages, 1440 px too for the website.

| Where | Before any yes | After |
| --- | --- | --- |
| Website, 6 pages | 0 cookies, nothing stored, 0 outside requests, no sideways scroll | light or dark: one setting stored |
| Waitlist form | no tick: nothing sent | tick: one send, with the fields the page names, nothing stored |
| Web app, signed out, 12 pages | the random number for this browser, 0 cookies, 0 outside requests, 0 position calls | |
| Map | OpenFreeMap only, as both pages say | |
| Tilly, signed out | our own server only, no words kept, no name on the record | |
| Signed in | sign-in, terms mark and two small marks. 0 consents saved, 0 outside requests | after a no, Tilly does not answer and nothing new is kept |
| Sign out | | only the random number stays |
| Plan link, guest | list of opened links: code, title, day and time opened. 0 cookies | after "I'm in": one cookie, 30 days, which page scripts can not read |

## 3. Promises, and do the pages agree

| Main said | Now | Needed? |
| --- | --- | --- |
| Web: nobody else sees your number | who gets it and when the bill number shows | yes, it was not so |
| Web: only you see your private answers. App: only you can read them | no other person can; those who run the servers can reach them | yes, it was not so |
| Web: we ask before we use location | the web does not ask for it | yes, but see minor 2 |
| Web: account removed within 14 days | the same, and some records stay longer | yes |
| App: use events kept 30 days, then 24 months | not kept today, then the same | yes |
| Web: full notice here before launch | link or email | see minor 7 |

No other promise is weaker. Website `/privacy` lost none. The author's hand-over lists each changed word, so none was dropped without a word. The pages agree, apart from minors 1 to 4.

## 4. Tests

- With main's pages back, the website had 5 red: the 4 new tests and the consent date. The web app had 4 of 4 red.
- The author had not run the check on "App use events" by itself. I took only those words out: 1 red. It holds.
- Older tests: no check was taken out. The one changed line is the consent date, and it moved with the notice.

Tests: pass

```
website, all, at aea666a6d            # tests 45   # pass 45   # fail 0
web app: privacy, legal, terms, consent   Test Files  19 passed (19)   Tests  182 passed (182)
website, main's pages (red wanted)    # tests 45   # pass 40   # fail 5
web app, main's page (red wanted)     Test Files  1 failed (1)   Tests  4 failed (4)
website, one line out (red wanted)    # pass 19   # fail 1
website, trial merge with main e3e7d0d6c   # tests 53   # pass 53   # fail 0
website build   15 page(s) built, exit 0
web app build   exit 0
```

Not checked:

- The live server, the host's settings and forms, contracts, the server region and backups.
- The phone apps on a device. Their statements were read in code only.
- The "I'm under 18" cookie in the browser. Its 60 days were read in code.
- Lint, the size check and the rest of the web app's tests.
- Whether the words are enough in law. That is for the advocate.
- Main moved during this check, to e3e7d0d6c. A trial merge with it had no conflict, and the website built and passed there: `# tests 53`, `# pass 53`, `# fail 0`. The consent date stays 2026-12-30. The web app was not run on the merge.

Verdict: may it land: **yes**. It takes untrue words off public pages and brings no blocker and no new major. Land the rows below with it. The two open majors must be closed before the pages are relied on at the public launch. Minors 2, 3, 5 and 6 are one-line word changes and fit in one small fix.

## Ready rows for `docs/OPEN-ITEMS.md`

Point 3 of pxpriv1 becomes the first row here. The others are new.

```
| pxpriv1, 30 Dec 2026, point 3 | website `/privacy/app`; web app `/privacy` | One statement could not be told from the code. Check it before either page goes out to the public. The owner has the detail. | major |
| pxpriv1 check, r1, minor 1 | `apps/site/src/pages/privacy/app.astro:196` | The row on AI providers says "after you say yes", but the website does not ask first. Make the web ask, or change the row. | before live answers are switched on |
| pxpriv1 check, r1, minor 2 | `apps/web/app/(consumer)/privacy/page.tsx:39` | "We never ask for your location" on the web, but the settings page has a Location question. Say "never take". | minor |
| pxpriv1 check, r1, minor 3 | `apps/web/app/(consumer)/privacy/page.tsx:19` | The row on guests by plan link leaves out name, answer and votes. The full notice has them. | minor |
| pxpriv1 check, r1, minor 4 | website `/privacy/app`; web app `/privacy` | The lists of what the browser keeps leave out small settings and marks. | minor |
| pxpriv1 check, r1, minor 5 | `apps/web/src/consumer/session/SignIn.tsx:362`; `apps/mobile/src/features/onboarding/screens/Phone.tsx:126` | The words under the number field promise more than the privacy page does. Bring them in line. | minor |
| pxpriv1 check, r1, minor 6 | `apps/site/src/pages/privacy/app.astro:123` | Picks made for you: say that all of it needs a yes. | minor |
| pxpriv1 check, r1, minor 7 | web app `/privacy` | The link to the full notice shows only when the website's address is set. Set it. | before the public launch |
| pxpriv1 check, r1, minor 8 | website `/privacy` | Two privacy points in the build that keeps forms in our own database. The owner has the detail. | before that build is used |
| pxpriv1 check, r1, minor 9 | website `/privacy/app` | One privacy point on the statistics store. The owner has the detail. | before it is switched on |
```
