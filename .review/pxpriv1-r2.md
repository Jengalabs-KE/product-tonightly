# pxpriv1, round 2: check of the repair of the privacy pages

Reviewed commit: 37168d7c1e8a1f8171908fdffa546c8968b75942, against aea666a6d and `origin/main` at 31dbdfcc9.

The repository is public. An open privacy fault is written here with page and severity only. The owner has the detail in the closing message of this check.

## In short

- Both open majors of round 1 are closed. The new words hold with live answers on and off, and the server now does what they say.
- With every provider switched on, no question left our servers without a saved yes. I tried 50 cases and each was as the page says.
- The server change only makes less go out. Nothing goes out now that did not before.
- One major is open. It is on the website's `/takedown` page, not on the three pages, and it is on main too.

Blockers: 0

Majors: 1 open, on main too. 0 brought in by this work.

1. **major, website `/takedown`.** One sentence there does not agree with what the website's `/privacy` now says. The sentence is old. The new words on `/privacy` are what make it show. Smallest fix: one line of words on `/takedown`. Tried: the page was seen in a browser with made-up data, and with the line changed the website's tests stay green (56 of 56). On main too: the sentence yes, the words on `/privacy` no.

Minors: 6

1. **minor, `apps/site/src/pages/privacy/app.astro:174`.** "Tilly works by fixed rules on our own servers… For that, no AI provider gets your question." With live answers on and a yes, the question can go to a provider also when the answer comes from our own listings. The next bullet says so, so a reader is not left with a wrong idea. That is why it is not a major. Smallest fix: start the bullet with "With live answers off,". Tried: website tests green. New words in this change. Main has a different sentence there.
2. **minor, `apps/web/app/(consumer)/privacy/page.tsx:23` and `:25`.** The web app's page leaves out two things that the full notice says: help with a review's words, and that an AI model may read a venue's answer to a table request. Nothing on the page is untrue, and it says that it is a summary. Smallest fix: "or the words you want help with for a review" in line 25, and one sentence in line 23. By reading. Main leaves them out in both notices.
3. **minor, `services/agents/src/guardrails/topic.ts:38` and `:40`, used at `apps/api/src/modules/ask/stream.ts:280`.** A visitor reads "Sign in to let Tilly search the web too". Since this change signing in is not enough: a yes to Tilly is needed as well. Somebody signed in with no answer reads that Tilly answers from our listings only, and is not told how to change that. Smallest fix: "Sign in and turn on Tilly, the AI helper, to let Tilly search the web too", and the same hint in line 38. By reading. The gap is new. It shows only with live answers on.
4. **minor, `docs/legal/07-consent-wording.md` (C-AI), `apps/web/src/consumer/me/consentFlow.ts:20`, `apps/mobile/src/features/ask/aiConsent.ts:19`.** The words a person says yes to speak of questions only. The notice now says that the same yes covers help with a review. The phone does not use that help yet (its call goes to an address that our server does not have). Smallest fix: name it in C-AI, with a new version, before the help is connected. By reading. On main too, where the help needed no yes at all.
5. **minor, `app.astro:163`, `page.tsx:26`.** "Small settings and marks" does not cover one thing: on the page that saves a shared link, what was typed and picked before signing in stays in that tab for up to 30 minutes (`apps/web/app/(consumer)/save-link/SaveLink.tsx:14`). Smallest fix: add "and, for a short time, what you typed before you sign in". By reading. On main too.
6. **minor, `app.astro:185-203`.** The table "Who else gets your data" has no row for the company that carries our email. The notice asks people to email us in many places, and the website's own notice does name that company. Smallest fix: one row, "The company that carries our email: what you write if you email us". By reading. On main too.

Also seen, not counted: in `page.tsx:19`, "Only the person who decides the plan sees it" and "We delete it 30 days after" speak of the suggestion only, but now follow a sentence on name, answer and votes. "Sees the suggestion" and "delete the suggestion" would be clearer.

## 1. The two open majors

### Every way a question can leave our servers

The real connecting code for the AI model, web search and speech to text ran on a test database with made-up people. Every setting was on. Each outside call was caught and written down, and none left the machine.

| Answer about Tilly | Typed question | Follow-up | Voice question | Review words, typed | Review words, voice |
| --- | --- | --- | --- | --- | --- |
| yes | model, search | model | speech, model, search | model | speech, model |
| no | refused, nothing sent | refused, nothing sent | refused, nothing sent | refused, nothing sent | refused, nothing sent |
| no answer | rules, nothing sent | not possible | refused, nothing sent | rules, nothing sent | refused, nothing sent |
| yes, then taken back | refused, nothing sent | refused, nothing sent | refused, nothing sent | refused, nothing sent | refused, nothing sent |
| no, then yes | model, search | model | speech, model, search | model | speech, model |
| signed out | rules, nothing sent | not possible | needs a sign-in | needs a sign-in | needs a sign-in |

- Phone and web gave the same result in every cell.
- The follow-up went to the model only: the same search had just been made.
- The same run on the old server files: with no answer, and signed out, questions did go out. That is 10 of the 50 cases, and all 10 are closed now.
- A yes taken back while the answer is worked out: the web search does not start, and the words are not kept (`said-no.test.ts`). A call that has already begun is not called back.
- If the saved answer can not be read: nothing goes out.

Other ways, by reading:

| Way | What happens | Do the pages hold? |
| --- | --- | --- |
| Question from a guest on a plan link | fixed rules only, no model | yes |
| A venue's answer to a table request | its own setting. The table name and phone numbers are taken out; date, time and number of people go with it | yes, the full notice says so |
| Help with a plan's messages (WhatsApp) | nothing calls it | yes, has a row |
| Events and places people send in | the reader is not installed | yes, has a row |
| Tilly's picks and pitch ideas | our own database only | yes |
| Service that compares words for search | not set in the repository. If set, it gets search words without a yes | only while it is off. The rows are there and are right |
| Voice on the phone | the phone records nothing for a question and sends no recording for a review | yes |

**Closed.** With live answers off, nothing goes to a provider. With them on, only a saved yes lets a question out. The one loose sentence is minor 1.

### Every company that can receive a form entry

| Company | Named on `/privacy`? | Holds either way? |
| --- | --- | --- |
| Netlify, which keeps the entry | yes, with the time, the address and the browser type | yes |
| Akismet, which checks for spam | yes | yes |
| The company that carries our email, by a notice of the form | yes, "may", twice, and again under keep times | yes |
| The database company, in the other kind of build | yes, in that build's own words | yes. Minor 8 of round 1 has its row |

The form code sends to one address only, our own site. In the browser: 1 send, 0 outside requests. **Closed.**

## 2. The minors of round 1

| Minor | State | How I know |
| --- | --- | --- |
| 1 | closed | the page says that the website does not ask first, and the server then keeps the question with us. Tried |
| 2 | closed | "never take your location". The words "never ask" are gone. Test |
| 3 | closed | name, answer and votes are in the row. See the note above on "it" |
| 4 | closed for the marks it named | small marks, saved events, the time a link was opened and the list on the web page are all there. One more thing found: minor 5 above |
| 5, 7, 8, 9 | each has one row | read in `docs/OPEN-ITEMS.md` |
| 6 | closed | "Only with your yes." comes first |

## 3. Words changed, promises, and do the pages agree

- I compared all changed words with the author's list of 23. None is missing from the list.
- Dropped: "Today no AI provider receives any of your data" and "None of them receives anything yet". Both rested on a setting, and both are named in the hand-over. No other promise is weaker.
- Two promises are new: "We name any other provider here before we use it", and that a table's name and phone number are taken out first. The code keeps the second. The first is for the owner to keep, because a setting can name any host.
- A changed word that makes another sentence untrue: the major above. I found no other.
- The three pages agree, apart from minors 1, 2 and 6.

## 4. The server

Can anything go out now that did not before? **No.** The change adds one condition before each outside step and opens none. An answer made by rules is kept apart from the answers saved for members who said yes. That was tried: an answer by rules first, then a member with a yes.

## 5. Tests

- Old pages back: the website 5 red, the web app 2 red. As the author says.
- Old server files back: 6 red of 23. As the author says.
- Older tests: none is weaker. No check was taken out. In six files the made-up member says yes first, because those files test the model, the web or voice. The two changed lines on "today no provider" hold the new sentence.

Tests: pass

```
website, all                                  # tests 56   # pass 56   # fail 0
website, trial merge with main 31dbdfcc9      # tests 56   # pass 56   # fail 0   (no conflict)
website, the two word fixes tried             # tests 56   # pass 56   # fail 0
web app: privacy, settings, ask, sign-in      Test Files  13 passed (13)   Tests  91 passed (91)
services/agents, all                          Test Files  61 passed (61)   Tests  2913 passed (2913)
api, ask: consent, races, pause, route        Test Files  4 passed (4)     Tests  45 passed (45)
api, ask: the rest                            Test Files  16 passed (16)   Tests  157 passed (157)
api, consents and table requests              Test Files  6 passed (6)     Tests  84 passed (84)
api, guests by plan link                      Test Files  12 passed (12)   Tests  191 passed (191)
this check's own table, 50 cases              0 not as the page says
api types, website lint                       clean

red wanted
website, old pages                            # tests 23   # pass 18   # fail 5
web app, old page                             Tests  2 failed | 3 passed (5)
api, old server files                         Tests  6 failed | 17 passed (23)
this check's own table, old server files      10 not as the page says
```

Not checked:

- A running phone app. Its side was read in code.
- The rest of the web app's and the api's tests, the size check and the web app's build.
- The web app and the api on the trial merge. Main's new commits there are on the staff console only.
- Whether the words are enough in law. That is for the advocate.

For the owner to look up. The pages' words hold either way, unless it says otherwise:

- Are live answers, live search, or the AI reading of venues' answers on?
- Is the service that compares words for search set on the live server? If it is, the words on both app notices do **not** hold.
- Does somebody delete the form entries once a month, as `/privacy` now promises?
- Do notices of forms go to our own mail box, and who clears it?
- `app.astro:215` says that we only use providers who sign data protection terms. Is that so for the free AI tiers named there? On main too.

Verdict: may it land: **yes**. It closes both majors, takes untrue words off public pages, and lets less leave our servers than main does. The open major is on main already and is one line. Fix it in the same landing if you can, or next.

## Ready rows for `docs/OPEN-ITEMS.md`

The rows the author wrote are right and can stay.

```
| pxpriv1 check, r2, major 1 | website `/takedown` | One sentence does not agree with the website's `/privacy`. The owner has the detail. One line of words. | major |
| pxpriv1 check, r2, minor 1 | `apps/site/src/pages/privacy/app.astro:174` | "For that, no AI provider gets your question" is so only with live answers off. Start the bullet with "With live answers off,". | before live answers are switched on |
| pxpriv1 check, r2, minor 2 | `apps/web/app/(consumer)/privacy/page.tsx:23`, `:25` | The web summary leaves out help with a review's words and the reading of a venue's answer. The full notice has both. | before live answers are switched on |
| pxpriv1 check, r2, minor 3 | `services/agents/src/guardrails/topic.ts:38`, `:40`; `apps/api/src/modules/ask/stream.ts:280` | The notes under an answer say that signing in is enough for web search, and do not say how to say yes to Tilly. Goes with "pxaiyes, the website never asks". | before live answers are switched on |
| pxpriv1 check, r2, minor 4 | docs/legal/07-consent-wording.md (C-AI); `apps/web/src/consumer/me/consentFlow.ts:20`; `apps/mobile/src/features/ask/aiConsent.ts:19` | The permission speaks of questions only, but the same yes covers help with a review's words. Name it there, with a new version. | before that help is connected |
| pxpriv1 check, r2, minor 5 | website `/privacy/app`; web app `/privacy` | What is typed on the page that saves a shared link stays in the tab for up to 30 minutes before sign-in. The lists of what the browser keeps do not say so. | minor |
| pxpriv1 check, r2, minor 6 | `apps/site/src/pages/privacy/app.astro:185-203` | "Who else gets your data" has no row for the company that carries our email. | minor |
```
