# pxpriv1-fix2: privacy pages, repair of round 2

Status: finished

Model and effort: opus, medium, as the brief names. This session can not read its own effort setting.

Branch: `claude/privacy-takedown-page-uxk938`, started from 37168d7c1 with main 31dbdfcc9 merged in, no conflict. The check's report is in `.review/pxpriv1-r2.md`.

## The answer

- **The major (website `/takedown`): closed.** Each choice on the form now has its own time, beside the form and after sending. A listing keeps 24 hours.
- Minors 1, 2, 5, 6 and the two unclear words: done by the fix named.
- Minor 3: a row. The held piece f107f5651 changes `topic.ts`. The other two do not.
- Minor 4: a row, as the brief says.
- One more sentence did not agree: `/delete-account`, on the website and in the web app. Put right on both.

## The choices on the form

| Choice | Time it now names |
| --- | --- |
| Remove a listing or event; correct wrong details; remove my photo, poster or text | within 24 hours, as before |
| Stop reading my page or account | within 24 hours, and for good |
| Remove my waitlist details | by hand, once a month; up to about a month after the person asks |
| Something else | about a listing: 24 hours. Deleting details sent with a form: by hand, once a month |

In the build that keeps forms in our own database, `/privacy` names no time, so `/takedown` names none for details either. Both builds were made and read.

## Every sentence that names a time for deleting or answering

"App notice" is the website's `/privacy/app`.

| Page | Sentence, in short | What the notice says | Agrees? |
| --- | --- | --- | --- |
| website `/takedown`, after sending | everything within 24 hours | form details by hand, once a month | **no, put right** |
| website `/takedown`, top and list | a listing within 24 hours | app notice: 24 hours for details in a listing | yes; the list now names what it is about |
| website `/delete-account` | anything else you email about: 14 days | `/privacy`: form details once a month | **no, put right** |
| web app `/delete-account` | the same words | the same | **no, put right** |
| website `/delete-account`; web app `/delete-account`, `/privacy`, `/me/privacy` | account: 7 days to change your mind, 14 in all | app notice: the same | yes |
| the same pages | what stays: 7 years, 3 years, 24 months, 90 days | app notice: the same where it names them. It does not name the 45 days of the deletion list | yes |
| website home page (questions), `/support` | a listing within 24 hours | 24 hours | yes |
| website home page (questions, waitlist) | delete my details at any time, no time named | once a month | yes, names no time |
| website `/support`, `/terms`; web app `/terms` | we aim to reply within 5 working days | no reply time named | yes |
| website and web app `/terms` | account 14 days; a deleted post stops showing within [48 hours] | 14 days; a deleted review is cleared after 14 days | yes; hiding and clearing are two things |
| website and web app `/takedown-policy` | listing 24 hours; more needed 3 working days; record 7 years | 24 hours; record 7 years | yes |
| website and web app `/community-rules` | a photo is decided within 24 hours | not named | yes |
| website and web app `/child-safety` | removed as soon as we see it | not named | yes |
| web app `/privacy` | keep times of plans, answers, visits, bookings, questions, devices | app notice: the same | yes; a test compares them |
| web app `/me/privacy` | allergies, diet and faith at once | at once | yes |
| web app album; plan link album | a person looks at a photo within 24 hours | not named | yes |
| web app `/sources`, place data; venue claim, venue help | a venue's request within 24 hours | 24 hours | yes |
| web app venue terms | WhatsApp stops within 24 hours; guests' details 90 days, by the venue | not named | yes |
| web app, plan page | a reported suggestion: 3 years | 3 years | yes |
| phone, Settings, Data | account after 7 days | the same | yes |
| phone, Settings, permissions | taste profile within 24 hours | no time for clearing it | **not named: row #1** |
| phone, voice note permission | deleted after the review, or 7 days | the same | yes |
| phone, allergies | at once | at once | yes |
| phone, album; sources; place data | 24 hours | not named; 24 hours | yes |
| phone, feedback | up to 3 years, or with the account | the same | yes |
| docs/legal/01, 07, 08 | waitlist 90 days after launch | 12 months after the app opens in the area | **no: row #2** |
| docs/legal/01, section 9 | visit checks, party answers | other words or times | **no: row #3** |
| docs/legal/01, the rest | copy 7 days, move 30, correct 14, delete 14; listing 24 hours | the same | yes |
| docs/legal/01, 07, on WhatsApp | 30 days, 48 hours, 12 months | silent, the feature is off | has a row (pxpriv1, point 5) |
| docs/legal/02, 03, 04, 05 | as the pages made from them, above | as above | yes |
| docs/legal/06 | plan link cookie 30 days after the plan | up to 30 days | **no: row #4** |
| docs/legal/06 | sign-in cookie 30 days | not named | yes |
| docs/legal/07, taste profile | 24 hours | no time for clearing it | **not named: row #1** |
| docs/legal/08 | takedown record 7 years; deletion 14 days | the same | yes |

docs/legal/00, 15 to 19 and the dpia folder are working papers for us, not words to people. They were searched, not put in the table.

## Every changed word on the pages

`[-old-]` was taken out, `{+new+}` was put in.

```diff
diff --git a/apps/site/src/pages/delete-account/index.astro b/apps/site/src/pages/delete-account/index.astro
      <li><b>Anything else:</b> email <a href={`mailto:${email}`}>{email}</a> and tell us what to delete. We do it within {DELETION_DAYS} [-days.</li>-]{+days. What you sent with a form on our website can take longer: a person deletes that by hand, once a month.</li>+}
diff --git a/apps/site/src/pages/privacy/app.astro b/apps/site/src/pages/privacy/app.astro
        <li>Your browser keeps what the site needs to work: your sign-in, a random number for this browser, light or dark, places and events you save and up to 5 plans you start before you sign in, the plan links you opened, and small settings and marks that make the site [-work.-]{+work, and, for a short time, what you typed before you sign in.+} Signing out clears your account's details from the browser.</li>
        [-<li><b>Tilly-]{+<li><b>With live answers off, Tilly+} works by fixed rules on our own servers,</b> and picks from the places and events we list. For that, no AI provider gets your question.</li>
            {+<tr role="row"><td role="cell" data-label="Who">The company that carries our email</td><td role="cell" data-label="What">What you write if you email us</td><td role="cell" data-label="Why">To read it and answer you.</td></tr>+}
diff --git a/apps/site/src/pages/takedown/index.astro b/apps/site/src/pages/takedown/index.astro
{+import { storeName } from '../../lib/forms/store.ts';+}
{+// As on /privacy: entries at the forms host are deleted by a person, once a month. The other build names no time.+}
{+const byHand = storeName({+}
{+  PUBLIC_STORE: import.meta.env.PUBLIC_STORE,+}
{+  PUBLIC_SUPABASE_URL: import.meta.env.PUBLIC_SUPABASE_URL,+}
{+  PUBLIC_SUPABASE_ANON_KEY: import.meta.env.PUBLIC_SUPABASE_ANON_KEY,+}
{+  DEV: import.meta.env.DEV,+}
{+}) !== 'supabase';+}
          <li><Icon name="check-circle" /><span>Within 24 hours we remove or correct [-it,-]{+a listing, event, photo or text,+} or tell you why we can't.</span></li>
          <li><Icon name="check-circle" /><span>If you ask us to stop reading your page or account, we stop {+within 24 hours, and+} for good.</span></li>
        <b>Leaving the waitlist?</b> Choose "Remove my waitlist details" and use the same phone number or email you signed up [-with.-]{+with.{byHand && ' A person deletes waitlist details by hand, once a month. So yours can stay for up to about a month after you ask.'}+}
{+      </p>+}
{+      <p>+}
{+        <b>Something else?</b> If it is about a listing, we act within 24 hours. If you want us to delete details you sent with another of our forms, {byHand ? 'a person does that by hand, once a month.' : 'tell us which form.'}+}
        [-<p>We'll-]{+<p>We+} act on [-this-]{+a listing, event, photo or text, or a page we read,+} within 24 [-hours-]{+hours. {byHand ? 'We delete waitlist details,+} and {+other details you sent with our forms, by hand, once a month.' : 'If you asked us to delete details you sent with our forms, we delete them.'} We'll+} tell you what we did.</p>
diff --git a/apps/web/app/(consumer)/delete-account/page.tsx b/apps/web/app/(consumer)/delete-account/page.tsx
        <li><strong>Anything else:</strong> email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> and tell us what to delete. We do it within 14 [-days.</li>-]{+days. What you sent with a form on our website can take longer: a person deletes that by hand, once a month.</li>+}
diff --git a/apps/web/app/(consumer)/privacy/page.tsx b/apps/web/app/(consumer)/privacy/page.tsx
  ["What you type from a plan link, with no account", "Your first name if you add it, your answer, your votes, and what you add to the plan. One short suggestion, if you choose to write one. Only the person who decides the plan sees [-it,-]{+the suggestion,+} with your first name or “Guest”. We delete [-it-]{+the suggestion+} 30 days after the plan's date, or when you delete it. If it is reported, our safety desk keeps a copy for 3 years."],
  ["Table bookings and shared bills", "The table details you give, which the venue gets, and who owes what. We keep them for 24 months. What you approved is kept for 7 [-years."],-]{+years. If we let an AI model read a venue's answer to your table request, an AI provider in the USA can get that answer and the date, the time and how many people, but not the name on the table or any phone number."],+}
  ["Your questions to Tilly", "To suggest places and events. We keep the words for 90 days, and what Tilly understood for 12 months. Tilly works by fixed rules on our own servers. If we switch on live answers, your [-question-]{+question, or the words you want help with for a review,+} can go to an AI provider in the USA (Groq, Cerebras or Google), and search words to Brave Search, but only if you are signed in and only after you say yes to Tilly. On the web, Tilly answers before you have said yes or no, by the fixed rules only. You can say yes or no in your privacy settings. After a no, Tilly does not answer you."],
  ["In this browser", "Your sign-in, light or dark, places, events and plans you save before you sign in, the plan links you opened and when, and small settings and marks that make the site [-work.-]{+work, and, for a short time, what you typed before you sign in.+} If you turn on “I'm under 18”, a cookie says so for up to 60 days. After you join a plan by its link, a cookie knows you there for up to 30 days."],
```

## Tests

```
website, all                               # tests 58   # pass 58   # fail 0
website, type check                        0 errors, 0 warnings, 0 hints. Lint clean
web app: privacy, settings, legal, terms,
  consents, delete-account, signed out     Test Files  18 passed (18)   Tests  320 passed (320)
web app, size check                        First screens: 67 measured, 0 over 300.0 KB; biggest at 299.7 KB
web app, types; lint of the two pages      clean
```

Red without the change:

```
website, old pages                         # tests 25   # pass 22   # fail 3
website, old /takedown only                # tests 25   # pass 24   # fail 1   (the test that compares the times)
web app, old pages                         Tests  3 failed | 10 passed (13)
web app, each new line on the old page     5 of 5 red
```

- `/takedown` was opened in a browser at phone width with made-up data: nothing is too wide, and the words after sending show.
- Not run: services/agents and the api. This repair changes no file there. Round 2 ran them on the same start commit. The web app's ask tests were not run either: no file there changed.
- Older tests: none weaker. Three older lines now hold the longer new sentence.

## Done when

- The major is closed: yes.
- Minors 1, 2, 5, 6 closed: yes. Minor 3 has its row: yes.
- Every changed word and the counts are here: yes.
- Pushed: yes, with this file.
- No test runs any more: yes.

## Known limits

- After sending, the page names the times for all choices, not only the one picked.
- For "Something else" that is neither about a listing nor about deleting, such as a copy of one's details, no time is named, because `/privacy` names none.
- That a person really does the monthly deletion can not be seen from here.

## What is left

- The rows in `docs/OPEN-ITEMS.md`: r2 minors 3 and 4, and pxpriv1-fix2 #1 to #6.
