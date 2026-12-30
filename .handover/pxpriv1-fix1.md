# pxpriv1-fix1: privacy pages, repair of round 1

Status: finished

Model and effort: opus, medium, as the brief names. This session can not read its own effort setting.

Branch: started from aea666a6d with main e3e7d0d6f merged in, no conflict. The consent date stays 2026-12-30.

## The answer

- **Major 1 (website `/privacy`): closed by words.** Our email company may receive a form, and a person deletes entries by hand once a month. It is said wherever the page speaks of who gets data, taking back a yes, and keep times.
- **Major 2 (both app notices): closed by words that hold with live answers on and off, and by one change on the server.** This closes minor 1 too.
- Minors 2, 3, 4 and 6: done with the words named. Minors 5, 7, 8 and 9: rows. The rows for majors 1 and 2 and for minors 1, 2, 3, 4 and 6 are left out, because they are closed.

## What makes a provider receive a question

| Asked from | Yes | No | No answer |
| --- | --- | --- | --- |
| phone | goes, when live answers are on | the phone sends nothing; the server refuses too | the phone asks first. the server answers by rules only (mended here) |
| web | goes, when live answers are on | the server refuses | the web does not ask first. the server answers by rules only (mended here) |

- Signed out, on both: rules only (mended here), because the server can not see a yes. A yes given signed out on the phone is kept on the phone only, so those people get answers by rules.
- With live answers off, nothing goes to a provider in any case.
- The same rule now holds for web search, for a voice note and for help with a review's words. With no yes a voice note is refused and deleted, and a review's words are tidied by rules.
- If the saved answer can not be read, nothing goes.

Server change: `apps/api/src/modules/ask/said-no.ts` (`saidYes`), `stream.ts` and `routes.ts`. None is a file of a held piece. No database step, no switch, nothing sent.

One path is left as a row: a hosted service that compares words for search. It is not set today. Its check belongs in `apps/api/src/modules/ask/runtime.ts`, a file of the held piece f107f5651, so I stopped there. The notice says that we name any other provider before we use it.

## Every changed word on the pages

Each line starts a few words before the change and ends a few words after it.

`apps/site/src/pages/privacy/index.astro`

1. Old: run by another company. )} If you
   - New: run by another company. A notice of each form may also go to our own mail box, with what you sent in it. So the company that carries our email may receive it too. )} If you
2. Old: and we'll delete your details. <h2>Who else sees
   - New: and we'll delete your details.{!supabase && ' A person does that by hand, once a month.'} <h2>Who else sees
3. Old: and the company that runs our email if you write to us. )} Their servers
   - New: and the company that carries our email. It gets what you write if you email us. It may also get what you send by a form, because a notice of each form may go to our own mail box. )} Their servers
4. Old: show we acted. </ul> <h2>Your rights</h2> Kenya's
   - New: show we acted. </ul> {!supabase && ( No entry goes by itself. A person deletes the entries at Netlify by hand, once a month. So yours can stay there for up to about a month after the times above, or after you ask. If a notice of your form went to our mail box, that copy can stay longer, until a person deletes it. )} <h2>Your rights</h2> Kenya's

`apps/site/src/pages/privacy/app.astro`

5. Old: your feed and suggestions. With your yes we also use the
   - New: your feed and suggestions. Only with your yes. We also use the
6. Old: link's code, the plan's title and its day. It holds no
   - New: link's code, the plan's title, its day and when you opened it. It holds no
7. Old: light or dark, places you save and
   - New: light or dark, places and events you save and
8. Old: before you sign in, and the plan links you opened. Signing out clears
   - New: before you sign in, the plan links you opened, and small settings and marks that make the site work. Signing out clears
9. Old: not ask you first. You can turn Tilly off in your privacy settings, and from then on it does not answer
   - New: not ask you first. Until you say yes, Tilly answers there by fixed rules only, and no AI provider gets your question. You can say yes or no in your privacy settings. After a no, Tilly does not answer
10. Old: not decisions about you. Today no AI provider receives any of your data. Tilly works on our own servers with fixed rules, and picks from
   - New: not decisions about you. Tilly works by fixed rules on our own servers, and picks from
11. Old: and events we list. When we switch live answers on, Tilly will send your question to an outside AI model. The providers are
   - New: and events we list. For that, no AI provider gets your question. If we switch on live answers, your question can go to an outside AI model, but only after you say yes to Tilly. You must be signed in, so that we can see your yes. If you said no, have not answered or are signed out, your question does not go to one. The providers are
12. Old: are in the USA. They get your question
   - New: are in the USA. We name any other provider here before we use it. The same rule holds if you ask for help with writing a review: the words you give for it can go to the same providers, only after you say yes to Tilly. If we let an AI model read a venue's answer to your table request, the same providers can get that answer and the date, the time and how many people. The name on the table and any phone number are taken out first. This follows your tap to send the request, not your yes to Tilly. With live answers on, they get your question
13. Old: search provider is Brave Search, when live search is switched on. You can ask
   - New: search provider is Brave Search. This happens only if we switch on live search, and only after you say yes to Tilly. You can ask
14. Old: time, budget and group size. Never your phone
   - New: time, budget and group size, and the words you want help with for a review. Never your phone
15. Old: To answer your questions, after you say yes. None of them receives anything yet.</td></tr> Speech-to-text provider</td> Your
   - New: To answer your questions, or to help you write a review. Only if we switch on live answers, and only after you say yes to Tilly. A venue's answer to your table request is different: see "Tilly and AI" above.</td></tr> Speech-to-text provider</td> Your
16. Old: Search</td> Search words only, when live web search is on</td> To answer questions
   - New: Search</td> Search words only, if we switch on live web search, and only after you say yes to Tilly</td> To answer questions
17. Old: providers in the USA once live answers are
   - New: providers in the USA if live answers are

`apps/web/app/(consumer)/privacy/page.tsx`

18. Old: link, with no account", "One short suggestion, if
   - New: link, with no account", "Your first name if you add it, your answer, your votes, and what you add to the plan. One short suggestion, if
19. Old: understood for 12 months. Today no AI provider receives any of your data. On the web,
   - New: understood for 12 months. Tilly works by fixed rules on our own servers. If we switch on live answers, your question can go to an AI provider in the USA (Groq, Cerebras or Google), and search words to Brave Search, but only if you are signed in and only after you say yes to Tilly. On the web,
20. Old: have said yes or no; you can turn Tilly off in your privacy settings."], ["In this browser",
   - New: have said yes or no, by the fixed rules only. You can say yes or no in your privacy settings. After a no, Tilly does not answer you."], ["In this browser",
21. Old: sign-in, light or dark, and places and plans you
   - New: sign-in, light or dark, places, events and plans you
22. Old: save before you sign in. If you turn
   - New: save before you sign in, the plan links you opened and when, and small settings and marks that make the site work. If you turn
23. Old: the web we never ask for your location: you
   - New: the web we never take your location: you

New words on the server, for people with no saved yes:

- Voice question: Before you ask by voice, turn on "Tilly, the AI helper" in your privacy settings. Or type your question.
- Voice note for a review: Before a voice note, turn on "Tilly, the AI helper" in your privacy settings. Or type your Take.
- Help with a review: For help with writing, turn on "Tilly, the AI helper" in your privacy settings. This is your note with filler words removed.

## Tests

```
website, all                                    # tests 56   # pass 56   # fail 0
website, build with type check                  0 errors, 0 warnings, 0 hints; 15 page(s) built. Lint clean
web app: privacy, settings, legal, terms,
  consent, ask signed in, signed out            Test Files  21 passed (21)   Tests  256 passed (256)
web app, size check                             First screens: 67 measured, 0 over 300.0 KB; biggest at 299.7 KB
services/agents, whole, cost map included       Test Files  61 passed (61)   Tests  2913 passed (2913)
api, ask                                        Test Files  20 passed (20)   Tests  202 passed (202)
api, consents                                   Test Files  1 passed (1)     Tests  31 passed (31)
api, takes                                      Test Files  11 passed (11)   Tests  155 passed (155)
api, WhatsApp module                            Test Files  12 passed (12)   Tests  142 passed (142)
api, other tests that name a consent            Test Files  14 passed (14)   Tests  268 passed (268)
                                                Test Files  13 passed (13)   Tests  225 passed (225)
types and lint of the web app's page and the api   clean
```

Red without the change:

```
website, old pages       # pass 18   # fail 5   (the 3 new tests and 2 with a changed line)
web app, old page        Tests  2 failed | 3 passed (5)
api, old server files    Tests  6 failed | 17 passed (23)
api, saved answers mixed Tests  1 failed | 22 passed (23)
```

- Each new line of the website's tests was also held against the old pages by itself: all 15 red.
- The six cases are in `said-no.test.ts`. The two with no answer were red on the old server. The two with a yes and the two with a no were green before and after, as they should be: that behaviour did not change.
- The first WhatsApp run failed because its test database had not been built. It passed once it was.

Older tests: no check was taken out. In six api test files the made-up member now says yes first, because those tests are about the model, the web or voice. Three tests in `said-no.test.ts` do the same. Two old lines that held "no AI provider receives data today" now hold the new words.

## Done when

- Majors 1 and 2 closed by words that hold with any setting: yes.
- Every changed word and the counts are here: yes.
- Pushed: yes, with this file.
- No test runs any more: yes. The local database and its container service are stopped.

## Known limits

- The live server, the forms host's settings and the mail box were not looked at. The words on them come from the brief.
- The website still does not ask before the first question (row "pxaiyes, the website never asks", brought up to date).
- With live answers on, someone signed in who has not said yes gets the note that Tilly answers from our listings only. It does not tell them how to say yes.
- The build runner does not start in this container, so each package's build and tests were run directly.
- The website is still a draft until an advocate has read it.

## What is left

- Owner's choice: how long a form's notice may stay in our own mail box. The page says it can stay longer, until a person deletes it. It has a row.
- The rows in `docs/OPEN-ITEMS.md`.
