# Status

## 2 Jan 2027: places that are no place to go out to are hidden, and no web address is shown that nobody checked (pxL6-r)

A place's web address is shown only when staff opened it and marked it as the place's own, or when the venue typed or confirmed it, or staff typed it; an event's ticket link on the same site follows it. Until then it is gone from the place page, the link-outs, plans and Tilly's answers. The venue's contact card sends only what was changed.

Historic sites that one source alone names, and homes and schools by their name, are hidden and never deleted. A kind that is plainly a place to go is not hidden by its name: a person looks. A second source or a person brings a place back, and a place that a person approved or chose is never hidden. Every load keeps the rule and has its own list to undo. For the places that are there already somebody runs one command, first as a dry run, and not while a load runs; it was not run on any server.

One database step (20261224091100), before the new program; the API goes before the website. No new package. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxL6-r.md`, `.handover/pxL6-r-fix1.md` and `.handover/pxL6-r-fix2.md`.

## Places that are no place to go out to are hidden, and no web address is shown that nobody checked (pxL6-r)

A place's web address is shown only when staff opened it and marked it as the place's own, or when the venue typed or confirmed it, or staff typed it; an event's ticket link on the same site follows it. Saving the venue's contact card says nothing about the fields that were not changed. None from the sources is marked today, so those are gone from the place page, the link-outs, plans and Tilly's answers. Historic sites that one source alone names, and homes and schools by their name, are hidden and not deleted; a second source or a person brings one back, and a place that a person approved or chose is never hidden. What the rule is not sure of is listed for a person. Every load keeps the rule, and each load has its own list to undo. For the places that are there already somebody runs one command, first as a dry run; it was not run on any server. One database step (20261224091100), before the API. What stays open stands in docs/OPEN-ITEMS.md. The second check's findings are repaired: an address counts as the same site however a source writes it, and a place whose source gives a kind that is plainly a place to go (a theatre, a museum, a spa) goes to a person and is not hidden by its name. See `.handover/pxL6-r-fix2.md`, `.review/pxL6-r-r2.md`, `.handover/pxL6-r-fix1.md`, `.review/pxL6-r-r1.md` and `.handover/pxL6-r.md`.

## 2 Jan 2027: the phone's night page, Home safe and the plan pages (pxU2)

A night on the phone is on from its start until 6am, as on the website. The plan leads to the night. On the night page the way to Home safe, Directions, Ride, Call, the rides home and "Share my trip" stand together at the top, and what is about the crew comes after. On Home safe the emergency numbers are first and stay where they are, then the trusted contact and the rides; "I'm home" is there all night and after it. When the answer is slow or missing, the saved copy is there after one second and says that it is a copy.

On these two pages a press goes where it was aimed: a place where another button stood less than a second ago takes no press. When a page gets shorter while it is scrolled, enough words and a way to help stay in view. A page that has just opened waits for a second where the button stood that opened it.

A place that has no "Book" can be called or messaged, and a friend is not offered a booking. No server code, no database step, no new package. Who is told what, and when, is as before. Measured in the browser build only; before real people use it, see it once on a real iPhone and a real Android phone. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxU2.md` and `.handover/pxU2-fix1.md` to `.handover/pxU2-fix5.md`.

## 2 Jan 2027: a venue's no on WhatsApp also ends a request that is already open (pxwaoff2)

A venue can move to another number while a request is open at the old one. Its no now ends that request, and nothing more goes for it, to no number. Three small findings beside it are mended; the part that needs a database step has its row in docs/OPEN-ITEMS.md. Its no now also holds when the worker starts anew before it is carried out, and a STOP from its new number counts while the move there still waits (pxwaoff2-fix6). That STOP holds only the venue that gave it, not another one on its old number, and neither staff's pause nor an older code undoes what the venue said last (pxwaoff2-fix7). WhatsApp is off and stays off. See `.handover/pxwaoff2-fix5.md`, `.handover/pxwaoff2-fix6.md` and `.handover/pxwaoff2-fix7.md`.

## API tests that went red by chance (pxred1)

Tests only, no product code. A test no longer goes red because a random id holds the digits it looks for, because other files left jobs waiting in front of its own, or because a party's limit went up and down inside one round of the random orders. See `.handover/pxred1.md` and `.review/pxred1-r2.md`.

## API tests that went red by chance (pxred1)

Tests only, no product code. A test no longer goes red because a random id holds the digits it looks for, or because other files left jobs waiting in front of its own. See `.handover/pxred1.md`.

## The small tests in tests/unit are in the normal run (pxunit1)

`pnpm test` and `pnpm check` at the root take the folder tests/unit first, and fail when one of its tests fails. Two of them were red and nobody saw it: four storage keys with the old code name are allowed as written, and the list of files behind the store answers is brought up to date; no answer changed. The check on GitHub is not changed: the lines for it stand in `.handover/pxunit1.md`. See `.review/pxunit1-r1.md`.

## The Ask page on the website, sign-in on web and phone, and the phone's first visit (pxU5)

A card on the Ask page says a date only beside the source that was looked at then. The sign-in pages say "That code didn't work." only when the server says so of the code; with no connection, too many tries or a server that fails they give that reason, and a new code that is refused is said. Nothing says whether an account exists. No database step. See `.handover/pxU5-fix2.md` and `.review/pxU5-r3.md`.

## 30 Dec 2026: Ask on the web, sign-in on both, and the phone's first visit (pxU5)

Ask on the web says each fact once, has one main button, starts with four questions to try and offers a way on when nothing came. Sign-in has one main thing to do on each page, and an error stands under its field. The phone's first visit has the brand's letter and nothing on it moves as it loads. "Follow back" waits until the app knows whom you follow. Ages, consent words and the order of the steps are as they were; the two answers about food needs on the web are now equal, as the rule says. No server code, no database step, no new package. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxU5.md`.

First repair after its check (pxU5-fix1, 2 Jan 2027): an Ask card puts our check date only beside the source that was checked. A new sign-in code that does not come is said under the field. See `.handover/pxU5-fix1.md`.

## Venue pages are read by the program, and the date beside an event is true (pxread1)

The nightly job can read a venue's own page for events; no source job is switched on. "Last checked" beside an event is the time when the facts shown there were read: a correction by staff does not make it newer, and the program's own short text follows the facts. Two database steps (20261224090800 and 20261224090900): they go to a server in the same update as 20261224091000. What stays open stands in docs/OPEN-ITEMS.md. See `.handover/pxread1-fix6.md` and `.review/pxread1-r7.md`.

## A person's last word about Tilly holds (pxL1)

A yes or a no about Tilly holds on every open tab and after a reload, also when the browser could not keep it or the line was gone. A no that was not saved is sent again. Order of release: the API before the website. What stays open stands in docs/OPEN-ITEMS.md. See `.handover/pxL1-fix5.md` and `.review/pxL1-r6.md`.

## Long lists on the phone: search, Explore and Takes (pxsearch2)

A later page is added only under the end it was asked for, so a slow or failed page never lands in another list. The count says "+" only when there is more: the server now says so itself (`hasMore` on `GET /activities`). Things to do that could not be read are named. Order of release: the API before the phone app; each works with the other's older version. See `.handover/pxsearch2-fix2.md` and `.review/pxsearch2-r3.md`.

## The plan pages and the night page on the website (pxU1)

On the night page no button or link takes a press that was meant for another one: what has just come to stand where another stood is pale and takes no press for a second. The keyboard and a screen reader are not held, and the way to say "I'm home safe" and the venue's numbers are not held when they have not moved. A copy from before the crew chose is not shown while the night is on. Four small points stand in docs/OPEN-ITEMS.md. See `.handover/pxU1-fix4.md` and `.review/pxU1-r5.md`.

## Today on the website after midnight, and the look of the web pages (pxU3)

The day on Today runs until 5am: the buttons, the cards and the sentences under them use the same words for the time. An event that the chosen button does not show is named under "At other times" with its day and hour, so none is lost and no line says something else than its card. What stays open stands in docs/OPEN-ITEMS.md. See `.handover/pxU3-fix4.md` and `.review/pxU3-r5.md`.

## Fifty test questions to Tilly, and how to score the answers (pxl5a)

A command asks 74 made-up questions (the fifty and the safety ones) and writes a scoring sheet on paper, a page and a CSV. Without a switch, a price and a ceiling no real model is asked. Each safety question carries a rule that needs no list: in doubt an answer is bad, and the lower of two scores counts. Four small points stand in docs/OPEN-ITEMS.md. See `.handover/pxl5a-fix3.md` and `.review/pxl5a-r4.md`.

## A test of the website that went red with the new year is right again (pxyear1)

One test of the website read the real date, so it went red on 1 January 2027. Its clock is held now. Only the test changed. See `.handover/pxyear1.md` and `.review/pxyear1-r1.md`.

## Bookings keep no name of an account that is deleted (pxL2)

When an account is deleted, its name and notes go from bookings too; an approval that is still open keeps what was approved until it is used or has run out. The privacy words say the same. Database step 20261224091000. Three rows for bookings made before the step stand in docs/OPEN-ITEMS.md. See `.handover/pxL2-fix4.md` and `.review/pxL2-r5.md`.

## 30 Dec 2026: phone tests that no longer fail by chance (pxsteady1)

Tests of the phone app only. Where a test waited up to a second for a page to draw, it now waits for the thing itself: asked, answered, drawn. With every turn 100 ms late 9 of these tests were red before and none is now; where the app itself is late they are as strict as before. No app code, no setting, no saved picture and no new package. See `.handover/pxsteady1-fix2.md` and `.review/pxsteady1-r3.md`.

## 30 Dec 2026: the phone's Ask, Today, Explore, map and settings, and My account on the web (pxU4)

These pages are calmer: one way to search, one error at a time, one kind of switch. Ask shows the whole agreed text at once, before the first question. An answer found on the web says so. "Your votes and plans are safe." is said only to somebody signed in whose account stays. No change to sign-in, the server or the database, and no new package. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxU4.md` and `.handover/pxU4-fix1.md`.

## 30 Dec 2026: the host's side of a party, and never more people than places (pxparty1, pxparty3)

Parties stay switched off. The host sees who is coming and says yes or no to each guest. Nobody is let in past the places a party has, also when several answer at one moment. A no, a call-off, a new time or fewer plus-ones reaches each guest it is for, once, also after an account was away; after the party nobody is told to come. One privacy point about the host's guest list is closed. No database step, no new package. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxparty1-fix2.md` and `.handover/pxparty3-fix2.md`.

## 30 Dec 2026: the staff console finds a listing by its whole name (pxwalk14)

The small findings of the staff pages are mended. The searches of Places, Events, Agents, duplicates and takedowns find a listing by its whole name, and a list that is cut says so. The pickers of Editorial and Collections still have their own search and its old fault; that is a row, first of the staff pieces later. No database step, no new package. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxwalk14-fix2.md`.

## 30 Dec 2026: a filtered search is whole, also in a big city (pxsearch1)

Search applies every filter first and cuts the list only after that. In made-up cities of 6,000 and 20,000 places every list shows all matches, or says that there are more. One database step: `20261224090700`. On the phone a long list without words can still get stuck; that was so before, and it is mended in its own small piece (pxsearch2), which must be in before any site is filled with real places and before the next phone build. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxsearch1-fix1.md`.

## 30 Dec 2026: the small findings of the phone sign-up (pxwalk8)

The phone's sign-up reads and works better in many small places, and its last page says what is still on this phone. A code that was refused too often is not offered as just sent. No limit on codes or tries changed. No server code, no database step, no new package. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxwalk8-fix1.md`.

## 30 Dec 2026: room under the size limit on Activity and Plans (pxsize2)

The pages Activity and Plans of the website load about 42 KB less at the start, and so do the pages that share their code. Rules that check a kept plan are light and held to the full ones by a test. No server code, no database step, no new package. Three small findings have their rows in docs/OPEN-ITEMS.md. See `.handover/pxsize2.md`.

## 30 Dec 2026: the small findings of finding places on the web (pxwalk1)

Every list with a filter goes to its true end, page by page, and the words say only what is known. Pictures and areas read right. No server code, no database step. The search function itself still looks only at the nearest places before it filters; that is mended in its own piece before the test site is filled. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxwalk1-fix2.md`.

## 30 Dec 2026: room on the plan page of the website (pxsize)

The plan page loads less before the first screen, so there is room under the size limit again. The question about the terms comes in time on a slow line, and a link opens at once. After a vote by key the keyboard goes on to the next card. No server code, no database step. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxsize-fix2.md`.

## 30 Dec 2026: the phone says about a booking only what is so (pxtrue1)

A request, a wait for the organiser's yes, a booking of one's own and a cancelled one each have their own true words, for the organiser and for friends. An offer that changes under the finger is not taken. The booking switch is off and was not touched. No database step. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxtrue1-fix2.md`.

## 30 Dec 2026: the privacy pages say what is so (pxpriv1)

The website, the app's notice and the web app name the same times and the same rules, and a test compares them. A person who said no to an outside service is told so by the server too. No database step. What is left has its rows in docs/OPEN-ITEMS.md; some points are for the advocate. See `.handover/pxpriv1-fix4.md`.

## 30 Dec 2026: the small findings of finding places on the phone (pxwalk9)

The way back stands under the status bar on every page of a search and can be tapped. "Write a Take" opens from a place, for that place, and sends once. Words in another alphabet get a true answer. No server code, no database step. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxwalk9-fix1.md`.

## 30 Dec 2026: an event says where it comes from (pxvia1)

An event that came from a partner names that partner, and the name carries a link only when the link is that partner's own. No link leads into an inside network. No new package, no database step. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxvia1-fix2.md`.

## 30 Dec 2026: form entries are kept as long as the privacy page says, and no longer (pxpriv2)

One database step: 20261224090600. Each night the entries of the website's own forms lose their words and their contact when their time is over; what is still open, or belongs to a listing that shows, stays. No screen changes. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxpriv2-fix1.md`.

## 30 Dec 2026: the open web page of a party guest (pxparty2)

Parties stay switched off. The page of a guest and of a host says what is so in every state that the server can give, held by a table of 9,872 states, and the address shows only to those who may see it. Web app only: no server code, no database step. Before parties are switched on, the rows marked so in docs/OPEN-ITEMS.md must be done. See `.handover/pxparty2-fix2.md`.

## 30 Dec 2026: the small findings of a first visit to the web app (pxwalk2)

The terms open in a new tab, so a typed number stays. The link under an Ask card is easy to tap and covers nothing. "I'm interested" works when the plan answers late, and it is not offered to a web guest. "Get the app" is now "About the app", because there is no app yet. No server code, no database step. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxwalk2-fix1.md`.

## 30 Dec 2026: the small findings of the staff console walk (pxwalk15)

The console says things in words, not in codes, and a test holds it. A listing is found by its whole name, also with brackets or a comma. An appeal shows the reason of its own decision. Pausing everything and giving the founder role ask first; correcting a fact needs a reason. No role changed, no database step. What is left has its rows in docs/OPEN-ITEMS.md. See `.handover/pxwalk15-fix1.md`.

## 30 Dec 2026: the small findings of the website walk (pxwalk16)

The four links show in the header on a phone. The removal page gives an email address too, and leaving the waitlist asks for no listing. The thank-you page claims nothing that was not sent. With JavaScript off a contact nobody can answer is refused. What is left has its rows in docs/OPEN-ITEMS.md. No database step, no app code. See `.handover/pxwalk16.md`.

## 30 Dec 2026: the event collector may write places again (pxgrant1)

Since the step of 24 December on places that are kept out, the collector's database role was refused every place it wrote. It gets four small rights, held by a rule and by new tests that ask for every job's role whether it may do what its code does. Nothing for public, anon or authenticated. ONE DATABASE STEP: `20261224090500_pxgrant1_01_role_rights.sql`; do not run it while the warehouse job writes its weekly tables. See `.handover/pxgrant1-fix1.md`.

## 30 Dec 2026: the open rows of the cards and sheets (pxkit1)

Twenty rows taken out of docs/OPEN-ITEMS.md. Nineteen were already fixed by earlier work on main; each has a test that fails without its fix. One change: the stepper in "How many of you?" has a ring that can be seen, on web and phone. The web stylesheet is not bigger. No app words changed, no database step. See `.handover/pxkit1.md`.

## 30 Dec 2026: the small rows of the two checks before it (pxrows6)

Before WhatsApp is on (it stays off): a message picked up after the quiet hours began goes back and waits, and goes once. A search answer cut short by one person's own month or deep search limit is never kept for others. Tests that were red under a forced delay are mended. Three new rows from its check. No database step. See `.handover/pxrows6.md`.

## 30 Dec 2026: tests that were red at some hours or on a busy machine (pxrows5)

Tests only, no app code. The WhatsApp tests set their hours on the city's own clock, with new cases for the night: a message waits for 09:00 and goes once. The Takes tests wait for the button before they tap. Three new rows from its check. See `.handover/pxrows5.md`.

## 30 Dec 2026: small open rows and test repairs (pxrows4), built, not merged

A search answer cut short by one person's own daily or monthly limit, or by them leaving before the deep search (still off), is not kept for others. Tests only for the rest: eight phone taps wait for the button to take a tap, and the WhatsApp tests are green on a used database. Rows closed already and taken out: the two of `plans-late-close` (dinner at a set hour, one reading of the clock), the night screens one (it waits for the trip line), and B3, M2 and M4 of the staff console (built 23 and 24 Dec, their tests green). New rows: the small findings of its check. No app words changed, no database step. See `.handover/pxrows4.md`.

## 29 Dec 2026: a phone test that was red now and then (pxjoin4-test)

The cause was the test: it tapped a button the moment it was drawn as free, which on a busy machine can be just before it takes a tap. Six second taps of this kind are mended. With them, from the check of pxjoin4: the phone's loading page no longer stays after a very rare sign-out and sign-in, and one missing test. Whole phone app: 0 failed. Not merged.

## 29 Dec 2026: the terms question and the small rows, joined (pxjoin4)

pxterms and pxrows3 stand together, with the small findings of both checks closed. An answer about the terms that comes late is noted and counts from the next opening, on the phone and the web. While our server is asked, a page shows as loading, so nothing typed is lost; an account with no name goes to its step at once. An invite page asks before it offers Follow. A plan or party link waits three seconds at most. A question that a person stopped says only "Stopped.", and an answer cut short for one person is not given to others. No database step, no switch. Update the API first, then the website, then a new phone build. Two rows stay in docs/OPEN-ITEMS.md, "pxterms3" and "pxrows3". See `.handover/pxjoin4.md`.

## 29 Dec 2026: the apps ask once whether the terms are agreed (pxterms)

A phone or browser that holds nothing about the terms for the person signed in now asks our server once whether there is a record. With a record nobody is asked, also after a terms step left on one device and a tick on another. Without one the terms step comes, also for people signed in from before. With no clear answer the app goes on as before and asks again at the next opening. One small new read in the API, no database step, no switch. Update the API first, then the website, then a new phone build. See `.handover/pxterms.md`.

## 28 Dec 2026: a no to Tilly holds on the server too (pxaiyes)

After somebody has said no to Tilly, our server refuses a question and the help with a Take before it reads a word, and deletes a voice note that waits. Only a recorded no refuses. The new phone build asks again; the website has the switch under Me, Privacy and consents. A phone's own place is left out of the plain place list after a no. No database step, no switch. Update the API first, then the web; needs a new phone build. Review: `.review/pxaiyes-r1.md`; the open rows are in docs/OPEN-ITEMS.md, "pxaiyes".

## 28 Dec 2026: choices that a person takes back on the phone (pxrows2)

On the phone, a choice that a person takes back (Tilly, where they are, picks for them, who sees what) holds from the tap on, on every page, also when the server's answer is late or lost. After turning Tilly off without a confirmed answer, the person is asked once more before a question goes out. With no connection the Ask page says so and keeps the question. The phone app only; no database step, no switch. Needs a new phone build and a phone check. Review: `.review/pxrows2-r3.md`; the open rows are in docs/OPEN-ITEMS.md, "pxrows2".

## 28 Dec 2026: food needs and the terms at sign-up (pxneeds)

A full account with no record of the terms is now asked wherever it signs in: at the name step, after "Keep my account", and on a plan or party link. Somebody who leaves the terms step without an answer is asked again at the next opening, on the phone, the web and links, also with no connection (repair of round 1, `.handover/pxneeds-fix1.md`). On the phone a food need that is tapped and not saved is never forgotten. An older phone build that would drop a food need it has no button for is told "Not saved", and nothing is lost. Two tests that failed now and then are mended. Three food rows and two notes stay open in `docs/OPEN-ITEMS.md`; one of them (nut allergy after a restart) needs a choice by the owner. No database step, no switch changed. Update the API first. Needs a new phone build. Counts: `.handover/pxneeds.md`. Review: `.review/pxneeds-r2.md`; the open rows are in docs/OPEN-ITEMS.md, "pxneeds round 2".

## 28 Dec 2026: small open rows of the plan page (pxrows)

On the phone, an answer or a vote that was saved stays on the plan page, also when the page was left before the reply came, and one that was refused is told. On WhatsApp, which stays off, joining a plan that is called off or over says so before anybody is counted in. On the web, "Ask in the plan" is left out where there is no message box. Two side scripts and three shaky tests are mended. Needs a phone check; the open rows are in docs/OPEN-ITEMS.md, "pxrows round 2".

## 28 Dec 2026: premium feel, the last group (pfp7)

Me, Seen, Takes, Activity, Settings and Plus on the phone answer a tap at once and keep what is on screen while they reload. Choices that protect a person (who sees what, under 18, an unfollow, a consent or permission taken back) say "Saving…" until the server has them, and one that was not saved leaves a line until it is read. A profile or Take the server no longer gives goes from the screen. Needs a phone check: `.review/pfp7-r1.md` and `.review/pfp7-r2.md`, "Needs a real phone".

## 28 Dec 2026: blocking a person (pxblock)

A person can block and unblock somebody and see the list. Across a block, no first name, photo, words or M-Pesa number of the other is shown, in plans, chats, bills, Takes, invitations and notices. The two still see that the other is in a plan or Crew somebody else runs. A person you block is taken out of your own plans, also a booked one. Three database steps (20261224090200, 090300, 090400): run them before the API is updated. Review: `.review/pxblock-r3.md`.

## 28 Dec 2026: joining a plan by WhatsApp message (pxwaminor), WhatsApp stays off

A join code in small letters is accepted. JOIN on a decided plan says where and when, only to somebody who is in, and offers no vote. Somebody invited or in line is counted as in or reads their number in line; a full plan stays full. Nobody is told a made-up time. Review: `.review/pxwaminor-r2.md`.

## 28 Dec 2026: phone tests that failed on a busy machine (pxshaky)

Tests only, no app code. The phone app's tests now wait up to five seconds for the screen in place of one, and two test files of the shared parts that never ran are in the run (20 tests, all green). One test can still go red now and then for a second cause: see the pxshaky row in `docs/OPEN-ITEMS.md`.

## 28 Dec 2026: the plan screens move and answer as they should (pfp5)

Planning on the phone: calmer movement between the steps, waiting pictures in place of empty pages, and an answer that wasn't saved is said and kept on the page. After three seconds without an answer the page says "Still sending…". A refused or older time answer never passes for the newest one. No voting rule changed, no database step, no switch. Not seen on a phone yet. Three small rows stay open (`.review/pfp5-r4.md`); the first is due before "I decide" plans are switched on.

## 28 Dec 2026: the venue pages on a shared computer (pxvenue2)

Signing out clears an unsent claim from the tab. A claim belongs to the account that started it: when the account changes, nothing more of it is sent and the page says so. Three tag names read well, a reload never lands on the terms without a link, and the sidebar and choice cards leave browser shortcuts alone. No database step, no switch changed. The first part was played in a browser, the last repair only in component tests. Two small rows are due before the venue terms are final (`.review/pxvenue2-r2.md`).

## 26 Dec 2026: three small phone faults (pxsheetfix)

The last button of the older sheet ("Join the plan") is whole on Android, closing "Paste a link" with the keyboard up closes the keyboard too, and with booking off a place with no number no longer tells anyone to call. The first two were seen on an emulator, at normal and 2 times text. No database step, no switch changed. Needs a new phone build: `.handover/pxsheetfix.md`.

After review round 1: four stored test pictures updated, one better test, one comment, one open item. No app behaviour changed. Whole phone app and ui-native runs green: `.handover/pxsheetfix-fix1.md`.

## 26 Dec 2026: booking words with the switch off, and the join sheet (pxbookwords), tested

With booking off, a place with no number can be saved as booked and no screen claims a message that isn't there. "Join with a code" scrolls to its button when Android's keyboard comes up. Not tried on a phone. No database step, no switch changed.

## 24 Dec 2026: the phone app makes room for Android's keyboard (stack-o), tested, not yet landed

On Android the keyboard covered the bottom of a page or a sheet, such as the Ask box and "Send code". Pages and sheets now leave room for it. Seen on an emulator on the pages; most sheets are not seen on a phone yet (`docs/OPEN-ITEMS.md`). No database step, no switch changed. Needs a new phone build; web and API stay as they are. Counts: `.handover/stack-o.md`.

## 24 Dec 2026: two checked pieces put together (stack-n), tested, not yet landed

The server keeps who agreed to which terms, and vote totals stay closed to someone who never voted on a plan that ended with no decision. Main with stack-m is merged in. Two new database steps, in this order: `20261224090000`, `20261224090100`. Database first, then API, web and phone. No switch changed. Clashes, counts and limits: `.handover/stack-n.md`.

## 24 Dec 2026: small gaps in the vote rule closed (pfgapm), checked, ready to land

A plan cancelled or expired with no decision gives no counts to someone who never voted (API, data view, live message). The phone says "Loading the totals…" after your vote, never a row of zeros. The "Hide votes" notes, the old "3 voters" words and one social picture give today's rule. One database step: `20261224090100`. Open: open voting (Nilay), the privacy notice draft, and the check's minors: `.review/pfgapm-chk.md`.

## 24 Dec 2026: the server keeps who agreed to which terms (pxterms), checked and fixed, ready to land

The terms tick on web and phone now makes a record at the API, with the server's time. Accounts from before are asked once at their next sign-in. One database step: `20261224090000`. Database first, then API, web, phone. Four questions for Nilay (the privacy notice, the community rules, how long records stay, docs/legal/19): `.handover/pxagreed.md`. The check's major is fixed; its open minors are in `docs/OPEN-ITEMS.md`; the fix is in `.handover/pxagreed-fix1.md`.

## 24 Dec 2026: one checked piece joined (stack-m), tested, not yet landed

Saved food needs are kept on phone, web and API. No database step and no switch changed. The API goes first, then web and phone. One major stays open until every phone has the new build; it and nine smaller items are in `docs/OPEN-ITEMS.md`. Clashes, counts and limits: `.handover/stack-m.md`.

## 24 Dec 2026: saved food needs stay in the account (food-needs-kept), repaired and checked, ready to land

Phone and web sign-up read the account before they save a food need, say so when it cannot be read, and show what is saved. A save now carries what it was based on, and the API refuses it if the account holds something else by then. The API goes first, then the apps.

## 24 Dec 2026: three checked pieces put together (stack-l), tested, not yet landed

What the phone keeps belongs to the person signed in; the Takes feed's open minors are fixed on phone and web; and the web app works from whatever address opens it. No database step and no switch changed. Web and phone can go out in any order. Clashes, counts and limits: `.handover/stack-l.md`.

## 24 Dec 2026: the web app works from whatever address opens it (pxwebaddr, fix 1), checked, ready to land

The staging web build no longer holds a site address. The browser calls `/_api` on the address the page came from, and share links and link cards use that address too. Checked by signing in through two addresses on one build. The phone app's address is still fixed at build time. **Settle before production:** nothing makes a production build name its own address; set `NEXT_PUBLIC_SITE_URL` there. Details: `.handover/pxwebaddr.md`, `.review/pxwebaddr-chk.md`.

## 24 Dec 2026: the Takes feed's open minors fixed on phone and web (pftakem, fix 1), checked, ready to land

Phone: older pages stay on return to the screen; a reaction given while the feed reads again stays; a page that cannot be read again keeps its list; a failed delete is said in its sheet. Web: focus is kept after Undo and delete, Escape closes one menu, and an ignored second reaction is said on the card. Both: the feed belongs to one account. Small chips left as they are (the tap area is already 44). No database step. Open: three new minors (n1 first: a page can be missing from the middle of the phone's feed after a late answer), no time limit on a delete (m3), and the second half of m10: `.review/pftakem-chk2.md`.

## 24 Dec 2026: the phone app keeps things for one person at a time, checked, ready to land

When a person leaves the phone, every page starts afresh, what the app kept in memory is thrown away, and answers still on their way are dropped. What belongs to the phone (light or dark, smaller photos) stays. Phone app only, no database step.

## 24 Dec 2026: two checked wording pieces put together (stack-k), tested, not yet landed

Venue pages promise only what works, and the delete-account words say what really stays. No database step and no switch changed. Web, website and phone can go out in any order. Clashes, counts and limits: `.handover/stack-k.md`.

## 24 Dec 2026: delete-account words say what is really kept (pxdel, fix 1), checked, ready to land

Web, phone and website now say when a shared plan is called off, what stays and for how long, approvals and venue claims included. Two database tests check it against the real nightly job. Words and tests only. **For Nilay:** an approval still keeps the name and notes for 7 years; clearing them needs a database step. The draft privacy notice needs the advocate. Three minors are open: `.review/pxdel-chk2.md`.

## 24 Dec 2026: venue pages promise only what works (pxvenwords, fix 1), checked, ready to land

Booking requests, menu, photos and the bookings list "come later". While the venue terms are a draft, the claim pages say claims cannot be sent yet. The website form promises only that a person checks the claim. Words only. The website does not read the terms switch: change its words by hand when the terms are final. Seven minors are open: `.review/pxvenwords-chk2.md`.

## 24 Dec 2026: four checked pieces put together (stack-j), tested, not yet landed

Takes lists belong to one account on the phone; food, activities and family first, with bars only when asked for and casinos, betting and strip clubs kept out; a night card test that waits for the right text; and the "I decide" fixes. One new database step: `20261224080000`. Database first, then API and notices, then web, website and phone. No switch changed. Clashes, counts and limits: `.handover/stack-j.md`.

## 24 Dec 2026: "I decide" answers after the end or from an old page no longer count (pxidec), checked, ready to land

"Still coming?" closes at the end. A time answer, vote or "Can't make it" from an old screen is refused, on the phone too (needs the next build), but not yet on the phone's night screen. The link picture leaves out a name it cannot draw right. A cancelled event was already right; a postponed one can still be put "on", to fix before "I decide" is switched on in production. No database step. API first, then web and phone. Report: `.review/pxidec-chk.md`.

## 24 Dec 2026: "no bars" now means no bars (pxanyage2-fix2), ready to land with pxanyage2

Tilly leaves out any kind of place the person refuses: "no bars", "not a club", "without karaoke", "anything but a cafe". It works for members, for guests on a plan link and for web finds. Supper clubs, sailing clubs, tapas bars and "Bar & Grill" are no longer taken for nightclubs or bars. The five tests this branch broke pass again. No new database step. Hand-over: `.handover/pxanyage2-fix2.md`.

## 24 Dec 2026: the four majors of the age-rating check fixed (pxanyage2-fix1), ready to land with pxanyage2

Tilly now reads "bars", "pubs", "beers", "clubs", "nightclub" and more. She offers no bar or club nobody asked for, with a time or without, from our list or the web. The website's "Date nights" and "Big groups" show none. Casinos, betting shops and strip clubs are kept out at import and at read. The store answers are complete. **One choice for Nilay: is alcohol "Frequent" (18+) or "Infrequent" (13+) in Apple's form?** See `docs/product/27-store-age-rating.md`. One database step: `20261224080000`. Database first, then API and notices. Hand-over: `.handover/pxanyage2-fix1.md`.

## 24 Dec 2026: food, activities and family first; bars only when asked for (pxanyage2), ready to land

Bars and clubs no longer show in first-screen rows, unfiltered lists, ideas, Tilly's picks or notifications of our own choosing, unless the person or the group's plan asks for nightlife. No alcohol offers. Our words and pictures show no drinking. The true answers for both stores' age forms, and the screens they rest on, are in `docs/product/27-store-age-rating.md`; a test fails when a new screen starts to mention nightlife. No database step. Hand-over: `.handover/pxanyage2.md`.

## 24 Dec 2026: photos on kept Takes, and words that say who sees what (pxeight-fix1), some tests not run yet, not checked

When someone deletes their account and keeps their Takes, the photos stay under a random name of their own, and the old files go. The apps read only the parts of a Take they show. Web, website and the draft privacy notice now say what stays, who sees a profile and what vote totals show. One new database step: `20261224070800`. Database first, then API and worker together, then web, website and phone. No switch changed. Counts and what is open: `.handover/pxeight-fix1.md`.

## 24 Dec 2026: five more checked pieces put together (stack-i), tested, not yet landed

The last wording repairs on web and phone, a restore that works on the small database container, a test stand-in, an event that keeps its venue's age limit, and required WhatsApp settings. With none of the WhatsApp settings the API starts, and venue pages work and show nothing about claims or WhatsApp. One new database step: `20261224070600`. Database first, then API, then web and phone. No switch changed. Clashes, counts and limits: `.handover/stack-i.md`.

## 24 Dec 2026: WhatsApp settings are required, no defaults (pxwasettings), not yet checked or landed

Staging's compose file hands the API `WA_WITH_API`, `WA_ENABLED` (0), `WA_PHONE_HASH_PEPPER` and `WA_CONTACT_VAULT_KEY`. With `WA_WITH_API=1` the API does not start without the last two and names what is missing. Not set, all works as before. No database step. The WhatsApp database tests are still to run. `.handover/pxwasettings.md`.

## 24 Dec 2026: an event keeps its venue's age limit (pxvenueage, fix 1), waiting for landing

An event at an 18+ venue is 18+ too, even when the event names no age (decision 7). Its page and its plan option say "18+, bring ID". Nobody is asked their age and a missing answer blocks nothing (decision 60). Only someone who told us they are under 18 is not offered it. The rule itself came to `main` with pxanyage; this adds its tests, and the event page and list now keep the limit of a venue that is hidden. No database step. Hand-over: `.handover/pxvenueage-fix1.md`.

## 24 Dec 2026: last wording repairs, web and phone, put together and checked (pwfix-chk-o), not yet landed

No blockers. One major, found and fixed here: with WhatsApp off, the venue pages now show nothing about claims or WhatsApp. "Find my friends" on the web asks and stores no yes. Eight minors are open. One database step: `20261224070600`. Database first, then API, then web and phone. Land this branch, not the two on their own. Report: `.review/pwfix-chk-o.md`.

## 24 Dec 2026: closing-walk faults on the web (pwfix-lastweb), on its branch, not yet landed

pwfix1, 2, 3, 4, 5, 7, 9 and 36 are fixed. One new database step: `20261224070600`. Only the tests of changed files and their neighbours ran. The live server still needs a check that `WA_WITH_API` is on. Details: `.handover/pwfix-lastweb.md`.

## 24 Dec 2026: four more checked pieces put together (stack-h), tested, not yet landed

A command for 12 made-up venues for the friends' test, the founder adding staff by work email, booking requests that wait for the final venue terms, and a booking agent that always tells the venue it asked. One new database step: `20261224070500`. Database first, then API, worker, WhatsApp, notices and console, then web and phone. Nothing is loaded anywhere, and no switch changed. Counts and limits: `.handover/stack-h.md`.

## 24 Dec 2026: the venue the booking agent asked is always told, once (pxagent2), checked, with stack-h

At the hard stop every made-up venue that has the request is told, a later message no longer hides its yes, the organiser hears the table was let go, and booking a table yourself tells the venue. No database step. It sends only to the stand-in. Check: no blockers, no majors, five minors (`.review/pxagent2-chk.md`); minors 1 and 2 must be fixed before any real venue. Two choices for Nilay: `.handover/pxagent2.md`.

## 24 Dec 2026: booking requests wait for the final venue terms (pxbookterms), checked and its major fixed, with stack-h

While the venue terms are a draft, nobody can turn booking requests on, and no new record names the draft or holds a yes. Once they are final, the version is stored only from a real yes. The final terms need a new version number. No database step. Three minors are left (`.review/pxbookterms-chk.md`); N1 and N2 come before the terms switch is turned on. Hand-over: `.handover/pxbookterms-fix1.md`.

## 24 Dec 2026: 12 made-up venues for the friends' test (pf24load), ready to land

One command puts 12 made-up venues on the test site (3 each in Westlands, Kilimani, Karen and the CBD) and takes exactly those away. Nothing is loaded yet. On the web the venues' scripted answers can't be seen, because the web has no Tilly booking screen. How to run it: `docs/ops/MADE-UP-VENUES.md`. No database step. See `.handover/pf24load.md`. Checked (`.review/pf24load-chk.md`); the cut-off made-up label it found is fixed on web home and phone cards, with three small fixes (`.handover/pf24load-fix1.md`).

## 24 Dec 2026: five more checked pieces put together (stack-g), tested, not yet landed

Me pages, follows and Takes, activity links, parties off by default, two phone repairs, staff pages (takedowns, pause, console facts), a place page that reads Takes fresh, and called-off plans. Two new database steps: `20261224070300`, `20261224070400`. Database first, then API and console, then web and phone. Clashes, counts and limits: `.handover/stack-g.md`.

## 24 Dec 2026: phone settings tell the truth (pwfix-phonedata, pwfix-phonesettings, pwfix-chkn-fix1), checked, with stack-g

Me counts and Interests come from the account. A save with several steps stays with the account that tapped it. Notifications says On only when this phone is registered. "Keep my account" says so when it is refused. Hand-over: `.handover/pwfix-chkn-fix1.md`.

## 24 Dec 2026: a deleted Take leaves the place page at once (pwfix-takefresh), with stack-g

Takes, ratings and dishes on the web place page are read fresh on each visit. This closes TK-M1 of `.review/pwfix-staff3-chk2.md`. Hand-over: `.handover/pwfix-takefresh.md`.

## 24 Dec 2026: a called-off plan's link says so (pxcalledoff), checked, with stack-g

The link says the plan was called off and, where it may, who called it off. It no longer says the link expired. One minor is left on the phone. Report: `.review/pxcalledoff-chk2.md`.

## 24 Dec 2026: six more checked pieces put together (stack-f), tested, not yet landed

Venue page and draft venue terms, sign-up privacy, testers kept apart from demo people, a Take after Undo and the shared bill, staying signed in after a lost answer, and the old red ranking tests. Three new database steps: `20261224070000`, `070100`, `070200`. Database first, then API, then web and phone. Clashes, counts and limits: `.handover/stack-f.md`.

## 24 Dec 2026: testers kept apart from demo data (pt3), ready to land with stack-f

Testers and made-up people carry a lasting mark. Made-up people are named "(demo)" everywhere. A new demo reset clears demo people and plans and undoes any step that would change someone else's row. One database step: 20261224070000. See `.handover/pt3.md`.

## 24 Dec 2026: the check's two majors and one phone minor fixed (pwfix-chkm-fix1), with main merged in

The API party tests are ready for parties being off. The phone's Take page now says who really sees a Take, before and after posting, and its Seen and invite pages promise no friends' nights out. Hand-over: `.handover/pwfix-chkm-fix1.md`.

## 24 Dec 2026: follows can be undone and Takes for friends open on the web (pwfix-seentakes), built, waiting for its check

Unfollow on Find friends and the invite page; a Take for friends opens for its writer and friends, with its photo; Seen no longer promises friends' nights out; one privacy fix, details held back. Hand-over: `.handover/pwfix-seentakes.md`.

## 24 Dec 2026: takedowns, pause and console facts joined, and their check's faults fixed (pwfix-staff3-fix1), checked and ready to land

The three fixes are merged, with takedowns renumbered to `20261224070400` (J-B1). A hidden listing leaves lists at once and the sitemap within half a minute (T-M1). A booking caught by a pause waits for the lift, and the organiser is told the truth (P-M1). Eight minors are fixed too. Hand-over: `.handover/pwfix-staff3-fix1.md`. Last check (`.review/pwfix-staff3-chk2.md`): no blockers, no majors from this work, five minors. Land `pwfix-staff3-chk2-6mebf0`, which has main at `d81b4a092` merged in. Next: a small fix for a fault already on main, where a deleted Take can still show on the place page (TK-M1).

## 24 Dec 2026: pausing Tilly really stops Tilly (pwfix-pause), built, waiting for its check

The pause switches in the console showed "paused" while Ask, Tilly's picks and booking carried on (B1 of the product walk). Now each agent checks the switches where it works, stops, and tells people it is off for now. One new database step, `20261224070300`. Hand-over: `.handover/pwfix-pause.md`.

## 23 Dec 2026: the console stops claiming alerts, and the cost total holds all recorded spend (pwfix-consolefacts), built, waiting for its check

No alert is sent by the app, so the takedown clock now says "tell the founder" instead of "founder alerted" (M3). The 14-day total comes from the daily budget and says what it leaves out (M5). Hand-over: `.handover/pwfix-consolefacts.md`.

## 23 Dec 2026: takedown pages (pwfix-takedowns), built, waiting for its check

Remove needs a choice, a yes and a reason (M1). A wrong listing can be swapped while the request stays open (M2). B2: privacy fault, details held back. One database step, `20261224070400`. Hand-over: `.handover/pwfix-takedowns.md`.

## 24 Dec 2026: sixteen checked pieces put together (stack-e), tested, not yet landed

Web, phone, server, console and site fixes from the walks, with the new-organiser, under-18, WhatsApp-off and screen-claims work. Three new database steps. Clashes, counts and what was left out: `.handover/stack-e.md`.

## 23 Dec 2026: nobody is asked their age (pxanyage, fix 1 and fix 2), second review fixed, waiting for the re-check

No age question or 18+ gate on web, phone or WhatsApp. A missing answer blocks nothing. 18+ and 21+ places say "18+, bring ID" or "21+, bring ID". People who told us they are under 18 stay protected, from the new "I'm under 18" switch on. Database step 20261224060600 goes in before the API. They are not shown or offered 18+ and 21+ places anywhere: web pages, search, events, things to do, Trending, Today, saves, plans, "I decide", booking and Tilly's booking list. Fix 2 adds alerts and ideas already waiting, older ones in Activity, saving and suggesting, reviews, place search on a plan link, and lists already open on the phone. Two questions wait for the lawyer (`docs/OPEN-ITEMS.md`). See `.handover/pxanyage-fix2.md`.

## 24 Dec 2026: the ranking faults on plain main, fixed (pxrankreds), ready to land

The made-up Nairobi no longer gives a removed place a menu, so the ranking database tests (138 passed) and the warehouse rebuild and pytest (64 passed) run again. The ranking SQL checks pass (299): the service key lost its direct rights on the two trend-count tables, and the check's list of app-callable functions is level with the database tests' list. **One new migration** (`20261224070200`). Hand-over: `.handover/pxrankreds.md`.

## 24 Dec 2026: the founder adds staff by work email (pwfix-staffadd), checked and ready to land

Fixes walk faults B3 and M4 (pwalk15): `/staff` takes a work email, a first name and a role, and ops sees staff first names in the activity log. Before a new person can sign in to production, the founder still has to set up their second factor. Hand-over: `.handover/pwfix-staffadd.md`. Check: no blockers, no majors, four minors (`.review/pwfix-staffadd-chk.md`).

## 23 Dec 2026: a check on the claims page (pwfix-claims), checked and ready to land

Security fix, details held back. Reviewed on the Mac: no blockers, no majors.

## 23 Dec 2026: made-up venues for testers carry their label (pt4), checked and ready to land

Check of the fix (`.review/pt4-chk1.md`): no blockers, no majors, three minors. No server setting changed.

## 23 Dec 2026: every staff action works through the API (pwfix-staff), built, waiting for its check

With the API on, 39 console actions answered "Unknown action." and Trending said the sign-in had expired (B1 and B2 of the staff walk). The API now runs all of them, with the same role check and audit record. Hand-over: `.handover/pwfix-staff.md`.

## 24 Dec 2026: the failures that also happen on plain main, sorted (pxmainreds), ready to land

One was only a date and is fixed: the resting-host test in nairobi_listings now runs on a fixed clock (69 passed). Still failing, each a real fault for its own task: the WhatsApp service build (`pnpm build` fails; the staging web and API build commands pass), the visible-name test, the ranking database and SQL tests, the warehouse rebuild and its pytest, and one meetup test. See `.handover/pxmainreds.md`.

## 23 Dec 2026: the console says when something of ours is down (pwfix-signin), built, not yet checked

Fixes walk fault M9 (pwalk14). Details and limits: `.handover/pwfix-signin.md`.

## 23 Dec 2026: plan deadlines, nudges and asks hold up (pvdead), checked and ready to land

Check of the merge onto main (`.review/pvdead-main-chk.md`): no blockers, no majors, three minors.

## 23 Dec 2026: picks never take a closed or unopened place (pfrankm), checked and ready to land

Check of the merge onto main (`.review/pfrankm-main-chk.md`): no blockers, no majors, two minors.

## 23 Dec 2026: a deleted person's part of a bill stays, without their name (pxleftshare), checked and ready to land

Second check (`.review/pxleftshare-chk2.md`): no blockers, no majors, four minors.

## 23 Dec 2026: honest booking for the organiser (pf35b), checked and ready to land

Check of the fix (`.review/pf35b-c1.md`): no blockers, no majors, three minors.

## 23 Dec 2026: phone Today and Explore feel (pfp3), checked and ready to land

Review (`.review/pfp3-r1.md`): no blockers, no majors; brought onto main with no behaviour change beyond keeping both.

## 23 Dec 2026: venue opt-out links matched however written (optout2), checked and ready to land

Second check (`.review/optout-merge-chk2.md`): no blockers, no majors, four minors. No source switched on or off.

## 23 Dec 2026: a feedback button and screen tracking for testers (pt5), checked and ready to land

Check of fix 2 (`.review/pt5-c2.md`): no blockers, no majors.

## 23 Dec 2026: shorter-trip tie-break and size check count everyone (pxrules), checked and ready to land

Second check (`.review/pxrules-chk2.md`): no blockers, no majors, five minors.

## 23 Dec 2026: small claims on screen are true (pf20m), checked and ready to land

Check of the merge onto main (`.review/pf20m-main-chk.md`): no blockers, no majors, seven minors. The match percentage is gone from Today on purpose (U33).

## 23 Dec 2026: place sources and purge behaviour (pl2-pu2), checked and ready to land

One check of the last fix (`.review/pl2-pu2-onechk.md`): no blockers, no majors, three minors. No source is switched off or purged.

## 23 Dec 2026: phone Ask and onboarding feel (pfp8), checked and ready to land

Review (`.review/pfp8-r1.md`): no blockers, no majors; brought onto main with no behaviour change beyond keeping both.

## 23 Dec 2026: guest details are removed when asked, and my-data says so (pt3a), checked and ready to land

One check of the last fix (`.review/pt3a-onechk.md`): no blockers, no majors, four minors.

## 23 Dec 2026: a closed place cannot win, and the plan says why (pxclosed), checked and ready to land

Check of the merge onto main (`.review/pxclosed-main-chk.md`): no blockers, no majors, seven minors.

## 23 Dec 2026: the opt-out link rule is merged with main (optout-merge), built, checked, its one major fixed (optout-merge-fix1)

Both sides are kept: the one shared link rule, and main's Luma and organiser rules. `lu.ma` and `luma.com` are one site in Python, SQL and the Ask. The check (`.review/optout-merge-chk.md` on its own branch) found one major: an opt-out with a parameter the rule does not know covered less than on main. Now only `id` and five like it make an opt-out narrower. Next: one look at the fix, then land. See `.handover/optout-merge-fix1.md`.

## 23 Dec 2026: motion follows the reduced motion setting (pfw3), checked and ready to land

Review (`.review/pfw3-r1.md`): no blockers, no majors, six minors.

## 23 Dec 2026: premium feel on phone Ask and onboarding (pfp8, PF33 and PF34, group P8), checked and brought onto main's code, ready to land

Review (`.review/pfp8-r1.md`): no blockers, no majors, five minors, all still open. Onboarding fades under Reduce Motion, taps show on every choice and link, first open holds 0.6 s in place of 1.6 s, new Ask turns fade and rise, and a card-shaped skeleton replaces the spinner. Feel, haptics and frame rate still need a real phone. No database step. Details: `.handover/pfp8.md` and `.handover/pfp8-main.md`.

## 23 Dec 2026: Tilly never picks a place that is closed or not open yet (pfrankm), brought onto main, waiting to land

No new pick or fresh Tilly answer includes a place that has not opened; asked for by name, it is still shown with its notice. "Let Tilly pick" now checks again at the tap: a place that closed since the offer is not locked, and Tilly offers another. In the engine only, with no live caller yet: an area notice reaches items with no area set, an unknown price is flagged when a budget is asked, and wider places are kept for a third pick.

Second check (`.review/pfrankm-c2.md`): no blockers, no majors; its minor 1 is fixed here. Still open: minors 2 to 8, of which 3 must be fixed before the live web search key goes in. See `.handover/pfrankm-main.md`.

## 23 Dec 2026: the winner rule counts guests and uses trip times, and says when a place is too small (pxrules, pxrules-fix1), fixed, waiting for a check

A place too small for everyone going can no longer win, and the shorter trip breaks a tie. The group is now told when a place is out for its size: on the list, in the result and when the organiser picks it. See `.handover/pxrules.md` and `.handover/pxrules-fix1.md`.

## 23 Dec 2026: screen claims U25 to U67 fixed (pf20m), brought onto main, ready to land

Screens now show a source or date, say "not known", or drop the claim. A few are partly fixed or wait on a choice. Each claim, its test, and five questions for Nilay: `.handover/pf20m.md`. What was settled while bringing it onto main: `.handover/pf20m-main.md`.

## 23 Dec 2026: a member who joined as a guest can open the plan again (pxthatsme), checked and ready to land

Check (`.review/pxthatsme-r1.md`): no blockers, no majors, two minors. Nine tests in `apps/api/test/contract/plans-late-close.test.ts` fail in the evening (Nairobi); they fail the same on main and are not from this work (docs/OPEN-ITEMS.md).

## 23 Dec 2026: staff can take a phone number out of a guest suggestion (idecide-phone), checked and ready to land

Check (`.review/idecide-phone-r1.md`): no blockers, no majors. Database step 20261224020200.

## 23 Dec 2026: called-off and postponed events, and places checked recently (pf20), checked and ready to land

Last check (`.review/pf20-lastchk.md`): no blockers, no majors; its minor 1 (a day with no time) is fixed in this commit. The two database steps are now 20261224020000 and 20261224020100.

## 23 Dec 2026: notifications ask only for what the plan allows (pf35e2), checked and ready to land

Review (`.review/pf35e2-r1.md`): no blockers, no majors, six minors.

## 23 Dec 2026: a guest who says That's me can open the plan (pxthatsme), built, waiting to land

Their moved vote made the plan answer 500 on web and phone. It reads now, votes already moved too. See `.handover/pxthatsme.md`.

## 23 Dec 2026: web plans and the night feel better (pfw3: PF33, PF34, group W3), built, waiting for review

Four fixes: every tap on the plan pages answers; going back shows the last answer at once; locking a plan moves on as soon as the answer is in; pages no longer jump while they load. Not yet checked on a real phone. Details: `.handover/pfw3.md`.

## 23 Dec 2026: joining a plan by WhatsApp works again (pxwajoin), checked and ready to land

Review (`.review/pxwajoin-r1.md`): no blockers; its one major was already on main and is a task of its own.

## 23 Dec 2026: phone app bugs (pfp4), checked and ready to land

Review (`.review/pfp4-r1.md`): no blockers, no majors, four minors.

## 23 Dec 2026: notifications about a plan only ask for what the plan allows (pf35e2), built, not yet checked

The join, reopen and "no place yet" messages match Simply decide, one-place and "I decide" plans. No "pitch" reminder goes to a friend who cannot add a place. Another branch exists for this task: land one. Details in `.handover/pf35e2.md`.

## 23 Dec 2026: plain dates and honest offline words (pxlooks), checked and ready to land

Last check (`.review/pxlooks-lastchk.md`): no blockers, no majors, three minors.

## 23 Dec 2026: motion and animation (pvmot), checked and ready to land

Review (`.review/pvmot-r1.md`): no blockers, no majors, two minors.

## 23 Dec 2026: hours and ratings page (pf44), checked and ready to land

Last check (`.review/pf44-lastchk.md`): clean.

## 23 Dec 2026: the model that reads a venue's booking reply (pf30), checked and ready to land

Last check (`.review/pf30-lastchk.md`): clean.

## 23 Dec 2026: Luma and Google Trends sources (pfsrc), checked and ready to land

Last check (`.review/pfsrc-lastchk.md`): no blockers, no majors, seven minors. Settings are on per DECISIONS #53; nothing is fetched until the jobs are installed on the server.

## 23 Dec 2026: a plan where every place was turned down still decides (pxstale3), checked and ready to land

Review (`.review/pxstale3-r1.md`): no blockers, no majors, two minors.

## 23 Dec 2026: venue opt-out links are matched however they are written (optout), checked and ready to land

Last check (`.review/optout-lastchk.md`): no blockers, no majors, nine minors.

## 23 Dec 2026: web plan pages: the right words for joining and picking (pf35e), checked and ready to land

Second check (`.review/pf35e-c2.md`): no blockers, no majors, eight minors. Three notifications still carry the old words (task pf35e2).

## 23 Dec 2026: the honest-words check (pvwords), checked and ready to land

Last check (`.review/pvwords-lastchk.md`): no blockers, no majors, seven minors.

## 23 Dec 2026: sign-in brings you back to what you were looking at (pf35c), checked and ready to land

Review (`.review/pf35c-r1.md`): no blockers, no majors, two minors.

## 23 Dec 2026: confirming an earlier time no longer leaves a plan open (pxstale2), checked and ready to land

Review (`.review/pxstale2-r1.md`): no blockers; the one major is already on main and has its own task (pxstale3), so this adds none.

## 23 Dec 2026: the decided card never says nobody voted when people did (pf35fm), checked and ready to land

Second check (`.review/pf35fm-c2.md`): no blockers, no majors, nine minors.

## 23 Dec 2026: a phone number in a reported guest suggestion no longer stays with the desk (idecide-phone), built, waiting for its check

Closing such a report takes the words out of the desk's copy, and staff can do it on a closed report too. The feature stays off in production. Before it is switched on, the API must serve the console's report actions (`.handover/idecide-phone.md`).

## 23 Dec 2026: group plans decide themselves at the deadline (pxstale), checked and ready to land

Second check (`.review/pxstale-c2.md`): no blockers; the one major is already on main and has its own task (pxstale2), so this adds none.

## 23 Dec 2026: guests can suggest a place on an I-decide plan (idecide-suggest), checked and ready to land

Second check (`.review/idecide-suggest-c2.md`): no blockers, no majors, eleven minors. The feature stays off in production.

## 23 Dec 2026: nothing of one person stays for the next after sign-out (pxforget), checked and ready to land

Second check (`.review/pxforget-c2.md`): no blockers, no majors, ten minors.

## 23 Dec 2026: checks that failed on main pass again (pxmainred), checked and ready to land

Review (`.review/pxmainred-r1.md`): no blockers, no majors, four minors. One lint check in services/ingest still fails on main.

## 23 Dec 2026: guests who join by link and are also members (pxguestself), checked and ready to land

Fourth check (`.review/pxguestself-c4.md`): no blockers, no majors, six minors.

## 23 Dec 2026: signed-out visitors and sign-up leftovers (pxsignedout), checked and ready to land

Second check (`.review/pxsignedout-c2.md`): no blockers, no majors, one minor.

## 23 Dec 2026: night safety: sign-out clears the night, messages are not lost or sent as someone else (pxnightm), checked and ready to land

Second check (`.review/pxnightm-c2.md`): no blockers, no majors, four minors. Findings 1 to 3 are rare cases where an "I'm home" can still be lost without a word.

## 23 Dec 2026: the line shown when a plan locks says what happened (pf35f), checked and ready to land

Second check (`.review/pf35f-c2.md`): the branch's major is closed. Two other lock lines, older than the branch, are still untrue and have their own task (pf35fm).

## 23 Dec 2026: splitting a bill when someone joined by link (pxsplit), checked and ready to land

Second check (`.review/pxsplit-c2.md`): no blockers, no majors, three minors.

## 23 Dec 2026: takedowns and source purges (pxdrill), checked and ready to land

Second check (`.review/pxdrill-c2.md`): no blockers, no majors, six minors. Database step renumbered to 20261224000100.

## 23 Dec 2026: invite codes for testers (pt1), checked and ready to land

Second check (`.review/pt1-c2.md`): no blockers, no majors, six minors. Switched on only where `TESTER_CODES` is set; see docs/ops/TESTER-CODES.md before switching.

## 23 Dec 2026: browsers that block storage no longer share one sign-in limit (pxdevtext), checked and ready to land

Review `.review/pxdevtext-r1.md`: no blockers, no majors, one minor.

## 23 Dec 2026: a venue's late yes no longer books a table the plan moved away from (pxagent), checked and ready to land

Second check (`.review/pxagent-c2.md`): no blockers, no majors. Fix its minors 1, 2 and 4 before any real venue is switched on. Migration renumbered to 20261224000000. Deploy order: migration, then API, worker and notify.

## 23 Dec 2026: safety reports keep what was added (pxrep), checked and ready to land

Second check (`.review/pxrep-c2.md`): no blockers, no majors, six minors. Migrations renumbered to 20261223160000 and 20261223170000. After the new API is up, run 20261223160000_pxrep_01_reports.sql once more.

## 23 Dec 2026: safer night screens (pxnight), checked and ready to land

Review `.review/pxnight-r1.md`: the branch adds no blocker or major. Three majors in it are older than the branch (safety messages, and what stays on a shared phone) and have their own task.

## 23 Dec 2026: venue pages: claim by keyboard, and a session that survives a reload (pvven), checked and ready to land

Review `.review/pvven-r1.md`: no blockers, no majors, seven minors (finding 1 is worth doing soon).

## 23 Dec 2026: the terms of use page and the legal links (pxterms), checked and ready to land

Second check (`.review/pxterms-c2.md`): no blockers, no majors, eight minors. The wording is a draft an advocate has not approved, and the page says so.

## 23 Dec 2026: terms of use pages and legal links (pxterms, first fix), ready for its second review

- **Terms:** the web's `/terms` and the site's `/terms/` both show the words of `docs/legal/02-terms-of-use.md`, marked Draft and [TOU-1]. Tests fail when either differs from the document.
- **Legal links on the web:** a build with no landing site address no longer links to the visitor's own machine. Privacy opens the web app's `/privacy`; removal shows the support email. `STAGING_LANDING_URL` turns on the site's pages later.
- **Next:** second review. Still open: no page shows the community rules or the takedown policy.

## 23 Dec 2026: a way out of the name step (pxname), checked and ready to land

Second check (`.review/pxname-c2.md`): no blockers, no majors, eight minors.

## 23 Dec 2026: safety reports are read before they are closed (pxrep, first fix), ready for its second review

Staff cannot close a report that changed after they opened it, and party safety reports come first. A second report about a Take by the same person is now never dropped: a safety concern moves the report up however old it is, and every word is kept. Review: `.review/pxrep-r1.md`; hand-over: `.handover/pxrep-fix1.md`. Deploy: both migrations, then API and console, then discovery.

Open: one minor (another person's report saved in the same few milliseconds as the queue is read).

## 23 Dec 2026: consent and saving in one step (pvcons), checked and ready to land

Third check (`.review/pvcons-c3.md`): no blockers, no majors. After a withdrawal nothing more is saved, also when both arrive together.

Open: four minors in the review (two need small follow-ups: the warehouse flag and an old marketing job). Before real users: a one-time clean-up of what was left by withdrawals made before this. Decide before an AI key is set: typed questions to Tilly after a "no". Small follow-up: the latest consent answer is chosen by clock time, so a database clock that steps back can pick the older one (seen on a developer machine; the race tests fail there for that reason). One WhatsApp test now records consent before it links a number.

## 23 Dec 2026: money owed after an account is deleted (pxbill), checked and ready to land

Review `.review/pxbill-r1.md`: no blockers, no majors, four minors. Its migration number 20261223130000 is also used on two branches not yet landed; they need new numbers.

## 23 Dec 2026: the age tick never shows another person's answer (pxage), checked and ready to land

Third check (`.review/pxage-c3.md`): no blockers, no majors, three known minors.

## 23 Dec 2026: web Ask knows who is signed in (pxasksignin), checked and ready to land

Second check (`.review/pxasksignin-c2.md`): no blockers, no majors. A signed-in question now counts on the account and uses saved allergies and diet; an ended sign-in gets a visitor's answer that says they were not used.

Open: three minors in the review. The plan page is at its 300 KB limit, so the next shared web change must save weight first. Older: visitors on one address share 20 Asks a day, not the 200 the README says.

## 23 Dec 2026: Ask on the web as the signed-in person (pxasksignin, first fix), ready for its second review

A signed-in Ask uses the person's own limit and saved needs. If the sign-in has ended, Tilly still answers and the page says saved allergies and diet were not used. Review: `.review/pxasksignin-r1.md`; hand-over: `.handover/pxasksignin-fix1.md`.

Open: the plan page is 5 bytes under its 300 KB limit and needs a weight-saving task.

## 23 Dec 2026: WhatsApp service, order, retries and STOP (pvwa), checked and ready to land

Second check (`.review/pvwa-c2.md`): no blockers, no majors. A STOP is now lifted only by a START sent at the same time or later, and a venue claim no longer lifts it.

Open: the nine minors in the review.

## 23 Dec 2026: the link limit counts each visitor (pfsecip), checked and ready to land

Second check (`.review/pfsecip-c2.md`): no blockers, no majors. Must be in before pfsecm goes to the test site. The server needs the guest gateway secret set, and the first deploy needs the profile of the link in use (see the runbook and `.handover/pfsecip.md`).

Open: the five small points in the review.

## 23 Dec 2026: opted-out addresses and the AI spend cap (pvai), checked and ready to land

Second check (`.review/pvai-c2.md`): no blockers, no majors. A model call that fails after it was sent now keeps its estimate, and an opted-out address is matched in its standard form in the Ask and in discovery.

Open: the eight minors in the review (first: an opt-out that cannot be read blocks nothing and nobody is told).

## 23 Dec 2026: fix round on the Plus documents (pvplusdoc-fix1), ready to check

Documents only. `docs/business/08-business-model.md` now says Free live searches are capped at 5 a day (DECISIONS #18). The other review points are marks and pointers. No price, limit or code changed. Reviews: `.review/pvplusdoc-r1.md` and `.review/pvplusdoc-r1b.md`. What Plus gives, and whether staff refunds use up the yearly refund, are still Nilay's to decide.

## 23 Dec 2026: premium feel, Takes and Seen on the web (pfw4), checked and ready to land

Review `.review/pfw4-r1.md`: no blockers, no majors, six minors (first: a failed refresh has no "Try again"). Still open in this group: Privacy and `NoAccountMe.tsx` on the web have no press or loading work; pick up now that pf18 is on main.

## 23 Dec 2026: premium feel, venue pages on the web (pfw6), checked and ready to land

Review `.review/pfw6-r1.md`: no blockers, no majors, five minors. First to fix later: the WhatsApp card on the listing page is taller while loading than after, so the cards below jump up.

## 23 Dec 2026: one count of who is coming (pf35a), checked and ready to land

Review `.review/pf35a-r1.md`: no blockers, no majors, nine minors. Guests in the browser now count in the header, the night page and the phone's table size.

Open until pf20 lands: the plan page's decided card and the booking sheet still count account holders only, so one page can show two numbers. The plan page is within 0.2 KB of its 300 KB limit: pf20 must save weight before it lands.

## 23 Dec 2026: privacy check before the first outside testers (pt2), ready to land

`docs/legal/19-tester-privacy-check.md`. Third check (`.review/pt2-c2.md`): no blockers, no majors, three small wording minors. Its advice: do not invite real people yet. Nothing in it says the test is legal or cleared.

Open: the yes or no questions in the document are for the founder; the questions for an advocate are unanswered; a fluent Swahili speaker must read the notices.

## 23 Dec 2026: booking hand-offs to the desk (pf25), checked and ready to land

Third check (`.review/pf25-c2.md`): no blockers, no majors. The migration was renumbered to `20261223110000`. Deploy order: migration, then API, then console. Demo venues only.

Open: the three one-line minors in the review. Own task before any real venue: the booking agent can still confirm a table the plan has moved away from (older than this work).

## 23 Dec 2026: premium feel, phone night and party screens (pfp6), checked and ready to land

Review `.review/pfp6-r1.md`: no blockers, no majors, six minors. Not yet tried on a real phone: see the list in the review.

## 23 Dec 2026: takedown drill and deletion in every store (pf18), checked and ready to land

Fourth check (`.review/pf18-c3.md`): no blockers, no majors. Migration `20261222180000` is older than ones already on main: the deploy must allow it to be applied after them.

Open: five minors in the review, as one later row. Still to build: the tag on events at a removed venue. Whoever lands the source-switch table later must add it to `infra/jobs/drill/test_registry.py`.

## 23 Dec 2026: plans kept without an account (pf27), checked and ready to land

Fourth check (`.review/pf27-c3.md`): no blockers, no majors. `/plans/[id]` has 0.6 KB left of its 300 KB.

Open: the four minors in the review. Next, as their own tasks: the phone's name step has no way out, and the "terms of use" link on the web leads nowhere (no `/terms` page).

## 23 Dec 2026: account deletion completeness (pf37a), checked and ready to land

Second check (`.review/pf37a-c1.md`): no blockers, no majors. Account deletion now also clears the pay-to number, open Square ups and unposted review photos. Apply migration `20261223100000` before the new API.

Open minors: see the review, findings 1 to 6.

## 23 Dec 2026: booking hand-offs (pf25), second fix, on its branch, not landed

Both majors and minors 3 to 6 in `.review/pf25-c1.md` are fixed. Next: a check of these changes, then landing.

Deploy order: apply migration `20261223110000` first, then the API, then the console. Do not use "Take over" until the new API is live.

Open minors: a second request can start while the desk holds a failed one; a suspended member can become the new organiser; friends can read the desk's question. Waiting on Nilay: a yes or no answer to the desk's question.

## 23 Dec 2026: sign-in attempt limits (pf37b), checked and ready to land

Second check (`.review/pf37b-c1.md`): no blockers, no majors.

Open minors: the store reviewer's test number should count its hour limit before its day limit (one line, before store review starts); the web sign-in page says the same advice twice after a wrong code.

## 23 Dec 2026: whole-journey tests (pf35), checked and ready to land

Second check (`.review/pf35-c1.md`): no blockers, no majors. Tests only, no product code.

Open minors: stopping `run.sh` by its own id waits for the tests to end; on a plan with a "maybe" the message to the venue and the booking form count different people (product code, from before); some line numbers in the known-fault cases are out of date.

## 23 Dec 2026: web motion (pfw1), checked and ready to land

Third check (`.review/pfw1-c2.md`): no blockers, no majors. The ten later web groups can start from it. `/plans/[id]` has under 10 KB left of its 300 KB.

Open minors: a press on a round vote button that never becomes a click drops the swipe's vote (the card comes back); the last step of the group-plan browser test is out of date (newer Square up screen).

## 23 Dec 2026: report and claim links (pf22), checked and ready to land

Checked again after the fix round (`.review/pf22-c1.md`): no blockers, no majors. It includes the account-deletion fix for people who reported the same thing. When releasing: start the new API first, then apply migration `20261222190000`; a rollback must put the old index back.

Open minors: see the review. Fix findings 1 and 2 soon; finding 2 (party reports on the staff list) must be fixed before any "Report this party" button ships. Finding 4: count different people, not rows, in the freshness check.

## 23 Dec 2026: report and claim links, fix round (pf22-fix1, on its branch, not landed)

The four majors in `.review/pf22-r1.md` are fixed, with minors 5 to 12, 15 and 17. Two people who reported the same thing can both delete their accounts (new migration), a safety report is no longer dropped, staff see safety first, and the booking page is 267.7 KB of 300. Next: a fresh review, then landing. Open: minors 13, 14 and 16, in `.handover/pf22-fix1.md`.

## 23 Dec 2026: "I decide" plans (idecide), checked and ready to land

Third check (`.review/idecide-c2.md`): no blockers, no majors. In production it is off unless `I_DECIDE` is set; elsewhere it is on.

Open minors: a member can still answer "Still coming?" after the end; a time answer from an old page counts for the new time (the phone app should send `rev` in its next build); a Hebrew name is drawn back to front in the preview picture.

## 22 Dec 2026: the whole journey tested end to end, groups of 1, 3 and 12 (pf35, pf35-fix1)

`pnpm --filter @tonightly/tests journey`: 16 tests green, under 2 minutes of tests, "It's on" in all six groups. No product code changed. Eight known faults are kept as expected-to-fail cases (`tests/journey/faults.journey.ts`, list in `.handover/pf35.md`). First to fix: browser guests are not counted, so the venue is asked for too small a table (F3). Fix round: `.handover/pf35-fix1.md`.

## 23 Dec 2026: guest web pages answer a tap at once (pfw5)

A guest's tap shows straight away and saves in turn, with "Saving your answer…" while anything waits. Review `.review/pfw5-r1.md` (3 majors), fix checked in `.review/pfw5-c1.md`: none left. Open minors there: in a one-tap plan an old failure message can stay over a newer answer that saved; "can't", In, then Pass tapped fast can leave the guest out (the page says so); two quick taps on "I can't make it" can undo it.

## 23 Dec 2026: premium feel, phone component kit (pfp1)

The kit's sheet, swipe card, slider, swipe row, press menu and shared press follow the finger. A swipe votes only past the line. The app's own `Pressable` is gone: there is one, the kit's. It needs a new app build and has not been tried on a phone. Review `.review/pfp1-r1.md` (1 blocker, 3 majors), fix checked in `.review/pfp1-c1.md`: none left. Open minors there: in the browser build the page still cannot be scrolled from the vote card (round 1 finding 11 is only half fixed); a medium sheet that loads under a finger can end too low; an offline vote can look unsent after leaving the screen; a card removed at the instant of release can lose its vote.

## 23 Dec 2026: Today's data states, full place data screens, "why it's trending" (pf21)

Today says how old its counts are, names only the sources it has, and shows paused, failed and quiet states, on web and phone. The full-data screens still use made-up data behind their switch, which a store build ignores. Review `.review/pf21-r1.md` (2 majors), fix checked in `.review/pf21-c1.md`: no blockers or majors. Open minors there: "Try again" can still drop rows when only some rows failed; an area can be called quiet after a partly failed read; saved old counts can still say "Not trending this week".

## 22 Dec 2026: sources switched on where the rules allow (pfsrc, rows PF15, PF16, PF41)

On: the Luma city feed (read by the nightly events job) and Google Trends counts (`searchtrends` job). Both under DECISIONS #53. Everything else that needs a decision stays off, each with its reason: `docs/research/SOURCE-SWITCHES-2026-12-22.md`, which ends with what only Nilay can clear. Nothing is installed on the server yet, so no data has been fetched. Fix round (pfsrc-fix1) after review `.review/pfsrc-r1.md`: its three majors are fixed (a failed `searchtrends` run now alerts, Luma pages cannot be reached through another site's robots.txt, no Luma host name is kept) and were re-checked in `.review/pfsrc-c1.md` (2 majors left). Second fix (pfsrc-fix2): the page memory keeps no Luma feed text, and an organiser's opt-out or takedown works for Luma again. Re-checked in `.review/pfsrc-c2.md` (1 major, 2 minors). Third fix (pfsrc-fix3): words after a host's name in a Luma title (cancelled, 18+, invite only, free) count again, a takedown keeps the note that a page refused us, and `lu.ma` and `luma.com` links are one event. Re-checked in `.review/pfsrc-c3.md` (1 major, 3 minors). Last fix (pfsrc-last): a Luma title that starts with "Hosted by" keeps words only after a colon or its own closing bracket. Its three minors are open. Needs the last check. Open minors: every Luma business event waits for a person; 7 (a person's name made of place names can pass the trends filter), half of 8 (`source-health` does not fail on a source with no register row), half of 10 (no public source id for Luma or Google Trends); `services/ingest/bin/run.sh` does not pass `INGEST_CONTACT` into its container.

## 22 Dec 2026: "I decide" second fix round (idecide-fix2; done, waiting for a check)

The guest now sees their bill on the first screen after the plan is over. Votes, time answers and offered seats close at the end time, and a vote from an old page can be refused. An Arabic or Amharic name no longer spoils the link's picture. origin/main (pfw5, pfp1) is merged in. Left for the phone app: it does not yet send the version of the question with a vote. Hand-over: `.handover/idecide-fix2.md`.

## 22 Dec 2026: "I decide" fix round (idecide-fix1; done, waiting for a check)

All eight review findings are fixed and origin/main is merged in. The bill stays on the link after the plan's time, and the booking page's first screen is down from 301.8 KB to 232.6 KB. One test already failing on main: the old-name check trips on `apps/web/scripts/first-screen-replies.json` line 71. Hand-over: `.handover/idecide-fix1.md`.

## 22 Dec 2026: "I decide", ask the group about one place (web, API and link preview; built, waiting for review)

Plan: `plan/25-i-decide-2026-12-22.md`. One person asks the WhatsApp group about one place, friends say yes, no or suggest, and that person says "It's on". Behind the switch `I_DECIDE`: on for staging, off for production. No database change. An organiser and three guests finished the whole flow in a browser on the real API, at phone and laptop size, light and dark. Preview pictures: `design/i-decide-2026-12-22/`. Hand-over: `.handover/idecide.md`. Next: review, then the phone app as a second task (it also needs the app-link files, so that the link opens the app).

## 22 Dec 2026: the high-harm screen claims fixed (pf20, M1 to M4 and U1 to U24)

Made-up places can no longer reach a real person, whatever the switches say. Cancelled, postponed and sold-out events say so on every plan screen. "Open now" needs a check in the last 7 days; older hours say "usually". "Personalised picks: off" now deletes the taste profile, and visit checks are deleted after 7 days by a new nightly job (`takes_nightly`). Two migrations: `20261224020000`, `20261224020100`. Tests, limits and six questions for Nilay: `.handover/pf20-fix1.md`.

Fourth fix (pf20-fix4, 23 Dec; done, waiting for the last check): WhatsApp no longer answers "It's on" for a cancelled or postponed event, and moving a plan off a postponed event tells the group the time changed. Main is merged in with one count, `coming`. Before landing: give the two migrations new numbers after main's latest. Hand-over: `.handover/pf20-fix4.md`.

## 22 Dec 2026: premium feel, phone app shell (pfp2)

The phone app has the shared press, motion, haptics and list parts (rows M3-01, 02, 06, 10, 11, M5-02, M6-02, M8-02). It adds native libraries, so it needs a new app build, and no phone or native build has been tried yet: the first build is the proof that it starts. M6-02 shows nothing until M6-03 and 04. Review `.review/pfp2-r1.md`: no blockers or majors. Open minors: the shared `Pressable` replaces a caller's own `opacity` or `transform` (groups P3 to P8, note this); Android gains the VIBRATE permission.

## 22 Dec 2026: first screen under 300 KB again (pf26)

All 57 measured pages are under 300 KB, and the check now builds its own copy so a leftover folder cannot hide a page over the limit. Next page to trim: `/plans/[id]/booking`, at 299.1 KB. Review `.review/pf26-r1.md`, fix checked in `.review/pf26-c1.md`: no blockers or majors. Open minors are listed there and in `.handover/pf26-fix1.md`.

## 22 Dec 2026: source health check (pex17s)

The source list, the city config and the migrations are now checked against each other, and the schedule reports source health. OpenStreetMap is listed "on" (weekly places job, DECISIONS #52). 31 known gaps: `python3 ops/tools/opscheck.py source-health`. One to watch: `google_maps_web` is tier 4 (founder's risk), seeded paused and off; keep it so unless Nilay says otherwise. Reviews `.review/pl2-pex17s-c2.md`, `-c3.md`: no blockers or majors left.

Open minors:
1. `google` is seeded unpaused while the list says waiting (cannot run without a key and a second setting); pause it in a migration.
2. `tilly_finder` and `partner` are unpaused with no list row.
3. The check always reports `vendor.apify` paused; a later write of `vendor_sources` would unpause it unseen (the database test catches it).
4. Jobs that make their own source row (`ig:trends`, music charts, TikTok, YouTube, Wikimedia) are not read by the check.
5. `source-register.csv` src-002 and src-003 still say off.
6. A test pins the temporary `--osm-fetch overpass` text.

## 22 Dec 2026: four failing tests on main fixed (pf13)

`freed_up` has a tracked name (new generated migration `20261222150000`), the store listing path and the old-name storage keys are settled, and the chat limit test no longer crosses a minute. Review `.review/pf13-r1.md`: no blockers or majors. Open minors: `docs/product/22-habit-loop.md` does not list `freed_up`; the chat limit test could still cross a minute on a very slow machine. The six old browser tests in PF13 are not part of this.

## 22 Dec 2026: screen claims traced to their sources (pf20, row PF20; report only)

`docs/quality/SCREEN-CLAIMS-2026-12-22.md`: 207 claims, 82 supported, 107 unsupported, 18 only on made-up data; 89 small fixes in order of harm, none started. Read M1 and M2 before `WA_PEOPLE_FLOW=1` or PF14: both would show made-up places. Also first: the allergy promise (U1), cancelled and sold-out events looking normal (U2, U3), "Open now" from old hours (U4 to U7), two privacy promises not kept (U23, U24). For Nilay: how old a place check may be before a screen says so (report suggests 7 days).

## 22 Dec 2026: Reddit, Meetup and allevents.in access (pf42, rows PF42 and PF43)

All three stay off. Reddit needs a written commercial agreement and may be closed to new requests. Meetup needs paid Meetup Pro. allevents.in has a self-serve API (100 trial credits, prices after sign-up, storing rights not published): Nilay sends the draft message first. See `docs/research/EVENT-SOURCES-ACCESS-2026-12-22.md`.

## 22 Dec 2026: motion tokens and `design/MOTION.md` (pft, M2-01 to M2-04)

New `snappy` and `smooth` springs, `slow` 300 ms and `celebrate` 350 ms, one Reduce Motion rule in both kits, and `design/MOTION.md`. Review `.review/pft-r1.md`: one major (the document promised a Reduce Motion fade the web does not give), fixed in the document.

Open:
1. Web: `kit.css` still switches all CSS motion off under Reduce Motion, so no fade (group W1; check older animations before narrowing it).
2. Browsers without `linear()` lose the whole `transition` line that uses a spring variable; add an `@supports` fallback.
3. Springs are cut within 1%, which can snap on long web moves; phone springs settle visually within 350 ms but run longer.
4. The web motion gallery still shows `gentle` and `pop` as 240 ms (group W1).
5. To confirm: switch and segment haptic is `selection` (4 Dec spec); the plan says `light`.

## 22 Dec 2026: partner feed importer and event matching (pex18, pl3)

Partner event and source files can be imported, and two events that only share a booking link now go to a person. The partner source stays off in every city. Review `.review/pl3-c3.md`: no blockers or majors.

Before any partner source is switched on (minors 1 and 2, they would be majors with the source on):
1. After a person approves both events, the writer can join them again on the ticket link (`writer.py:663-684`).
2. For feeds with no ids, some answers to a moved time keep the old time (`README.md:551-554`, `dedupe.py:194`).

Other open minors: one address worded two ways goes to a person even at the same map point; some different addresses merge (non-Latin, one side only); the queue card does not say why a person is asked.

## 22 Dec 2026: saving a thing to do (pf23)

A thing to do can be saved on web and phone, signed in or without an account (moved into the account at sign-in), and deleting the account deletes it. Migration `20261222120000`: apply it before the new API, and on a rollback take the API back first. The phone search puts things first when only they match the words. Not built: things inside `GET /search`; saved things in trending, recommendations, notifications or Today's "Want to go". Review `.review/pf23-r1.md`: no blockers or majors.

Open minors (from the review):
1. Phone screen reader hears "Save" or "Saved" with no name (`ThingScreen.tsx:67`, the prop should be `label`).
2. The heart stays an outline after saving and no pressed state is set.
3. A signed-in keyboard user loses focus after pressing Save on the web (also places and events).
4. A phone app built before this shows a saved thing as "An event" that opens `/event/null`.
5. API before the migration: every saves call fails; keep the deploy order.
6. Removing a save in Me does not clear its heart elsewhere (also places and events; needs its own row).
7. One test name says a thing can be moved to a list but does not move it.
8. The phone shows no "words didn't match" note when nothing matched.

## 22 Dec 2026: premium feel scores for every screen (pl7, row PF32, the part with no real phone)

`docs/design/PREMIUM-FEEL-SCORES-2026-12-22.md` scores 78 web and 98 phone screens and states against the ten-point bar, and lists 90 fixes for M2 to M9 in 15 groups that share no files. No code changed. No web page meets the whole bar yet. Next: the phone half of PF32 on a real Android and iPhone, then PF33. One bug to fix now, outside the ten points: the area and day choices on web Today are white on near-white in light mode (`apps/web/src/consumer/consumer.css:87`).

## 22 Dec 2026: gaps before the test group (pfgaps)

The web plan page now links the booking page. Vote totals follow one rule on the app, web and guest page: after your own vote, or once decided (GD-10, DECISIONS #38). The web delete-account words match the code. "Report a problem" on the web is covered by the PF22 branch, not repeated here.

Open: the privacy notice draft still says live totals, and that plans you organised are deleted; link-only testers still cannot delete their data. Review `.review/pfgaps-r1.md`, fix checked in `.review/pfgaps-c1.md`: no blockers or majors; six open minors are listed there. See `.handover/pfgaps.md`.

## 22 Dec 2026: honest-words check (pbp12) and source register check (pbp01)

`ops/tools/copylint.py` refuses false countdown and scarcity wording in English, Swahili and Sheng; `ops/sources/register_check.py` lets a source be on only if it is Clear or an accepting decision is cited. DECISIONS.md gains rows #53 to #56. Review `.review/pl2-checks-c2.md`: no blockers or majors.

Open minors:
1. "You have only one hour" passes when the hour is written "saa" ("Uko na saa moja tu"), which can also mean a clock time.
2. An honest closure notice is refused ("Baa itafungwa kwa siku mbili kwa ukarabati").
3. A decision saying a source is "off" still lets it be on; only "waiting" wording is read.

## 22 Dec 2026: Plus's Tilly limits and M-Pesa payment design, two documents (pl2-plus)

`docs/business/08-business-model.md` leaves Plus's Tilly turns, live searches and nudge reach open for Nilay, with the rule that Plus gives more than Free. `docs/product/26-paying-for-plus-by-mpesa.md` now has reconciliation covering accounts in grace. Review `.review/pl2-plus-c1.md`: no blockers or majors.

Open minors (from the review):
1. Two figures in 08 that rest on the limits carry no [open] mark (option D's KES 0.25M net, and "about KES 2.5M better than file 03").
2. 26 exempts only the late "paid" staff refund from the once-a-year window, so other staff send-backs could count against the user; the new rule has no [A] or [N] mark.
3. 26 says ops sends money back by hand but names no record of it, nor whether the 72-hour limit applies.
4. "Sends back whatever arrived" and "We've sent it back" do not cover a mismatch where nothing arrived; the ops texts in code still say the venue or partner must send it back.
5. 08 says Free reminders reach everyone; `tiers.ts` says only the first 15 (already on main).
6. 08 refers to the app's daily cap (20 asks a day) without giving it (already on main).
7. `docs/business/06`, `docs/product/03` and `07` still give Plus 200 turns and 60 searches.

## 22 Dec 2026: pdgtr search-trend counts ready to land (PL1, row PF2; source stays off)

`oracle/pdgtr` is merged with `main` on the PL1 branch. `main` already had the 10 Dec build. What is new is the review fix: a search term with a name in another script is now dropped, and the import cycle is gone. Nothing was switched on and Google got no request. Before switching on, see `.handover/pl1-trends.md`, "Known limits".

## 16 Dec 2026: Takes follow-ups, phone and web (pb7, on main)

Builds on the Takes feed that landed in `ae8eaeb5` (despite that commit's message, the feed and the posted toast are on main).
- **Friends:** a "More Takes" button loads older friends' Takes, with no repeats.
- **Your own Takes:** a "…" menu on each card. On the phone: Edit, or Delete after one more tap. On the web: Open, or Delete after one more tap. Web Yours cards now show the place name, filled in after the cards appear.
- **Reactions on web cards:** Yummy and Helpful, plus any kind already used. The friends-only kinds show only when already yours, because the web feed cannot tell a mutual follow. One call per Take at a time.
- **After posting:** on the web, the toast stands in for the form until Undo, and Undo takes focus. On the phone, the keyboard goes, the fields stop taking text, and the form is hidden from screen readers. VoiceOver and TalkBack read "Your Take is up".
- **Leave a Take** now goes to Explore on the web too.

No migration. One Opus review: no blockers. One major fixed: on the phone, typing could still reach the locked form after posting (tested). Minors fixed: crossed reaction answers, friends-only reactions failing for non-friends, raw "HTTP 403" error lines, Yours waiting for every place name, a misplaced doc comment.

Checks: typecheck and lint are clean on web and mobile. Web 1,621 tests pass, plus 48 Takes and 11 Seen. Mobile 1,657 pass, 2 skipped. The Yours menu test failed once in a full run while files were being edited, then passed in two runs on its own and in a full run.

Open minors:
- Phone: More Takes pages drop back to page 0 when the screen comes back into view.
- Web: focus drops to the page after Undo and after deleting from the menu. The Yours menu does not close on Escape.
- Reaction chips are 30 px tall (the kit's small chip).
- The web feed container has no component test: the web tests have no browser DOM.
- v3's Agree / Want to go / Useful still need Nilay's call.

Two later reviews ran: the first found 2 majors, both fixed; the second found no blocker or major. Also open from them:
- Phone and web: a reaction tapped while More Takes is loading is undone on screen until a reload.
- Phone: a late More Takes answer can put back an old list, even the previous account's friends feed after an account change.
- Web: a second reaction tap on a Take while the first is still sending is dropped with no sign.
- Phone: after a failed delete the error sits under the whole list, often off screen.
- Phone: after a failed Undo and then a working one, the old error line stays.
- Web: a failed Undo after posting shows the server's own message or an HTTP status, not a plain line.
- Phone: the feed's error line stays when you change tab.
- Two phone tests check the error line too loosely.

Merged with main `dc13a409` on 22 Dec, with no code changes needed. Lint and typecheck clean on web and mobile. Web 1,698 tests pass, plus 61 Takes and 11 Seen. Mobile 1,698 pass, 2 skipped.

## 16 Dec 2026: F23 premium feel task added (not started)

Nilay asked for the app to feel buttery smooth and premium. The research, the ten-point bar and the work list (M1 audit to M10 re-audit) are in `plan/23-premium-feel-and-motion.md`; tracker row F23 in `plan/16`. Today the phone app has no Reanimated, Gesture Handler or FlashList, seven files use the old `Animated` API, and Reduce Motion is ignored. Best run after the Explore v3 and Takes screens land. Nothing launched.

## 15 Dec 2026: pu1b, the place page, events and low data on the full data (on `oracle/pu1a`, not merged)

The web now has the U1 place page set (place, where this comes from, photos, bare, stale, error), the events list (by Nairobi day, 14 days, six chips; empty, stale, ticket seller paused, error and offline) and the event page, under `/u1/`, on the made-up fixture and only with `TONIGHTLY_U1=fixtures` (never indexed). The live `/places` and `/events` pages are unchanged. Every rule is in `packages/contracts/src/data-rules.ts`: no open claim when stale, offline or when the hours source is paused; every photo credited; missing blocks left out; facts from paused sources hidden; no review text (the place record has no room for it); the "Tell me if a table frees up" button stays on places that take bookings. On the phone, low data (the one existing switch) now shows a banner on the place and event pages ("Change" opens Me), and the place photo and its credit load only on tap.

Tests (after merging main with pb3b, 73d67e77): contracts 209 passed; web 1,075 passed; mobile 1,535 passed and 3 failed (the same 3 Tonight `screens.test` failures as on main; the night `screens.test` file is flaky, about 1 run in 3, on base too). Lint and typecheck clean. One Opus review: no blocker, 1 major (an open claim stayed when the hours source was paused), fixed with tests; 5 minors fixed.

**Not built:** Today's four new states (pb3's Today); the phone U1 screens other than low data; trending-why on screen; "Report a problem" and "Claim the page" rows (no web route for either yet; brief Question 6); a Tickets link (needs the seller's link in the live route); the decision 50 alert on sold-out U1 events; the hero fallback under low data has not been looked at in dark mode. pb3b's `exploreRules` now takes its 7-day limit and checked date from the shared rules. **Needs Nilay:** pb3b rounds counts from 30 ("30+"), the shared rule from 10 ("10+"); one rule should win (brief Question 4). Also a live route or view for per-fact sources, photo credits, run times and source states (brief Questions 2 and 10) before these screens leave the fixture.

## 15 Dec 2026: pu1a, shared data rules plus the trending and sources screens on the web (on `oracle/pu1a`, not merged)

One set of rules now decides, for every full-data screen: "Checked 8 Dec", stale limits (place over 7 days, trends over 2 hours, events not run today), "Usually open" when stale, no open status offline, social counts rounded down ("120+"), exact Takes, credit lines, the source registry with its per-source pause, the 20-post trend threshold, Rising and New, and a 14-day events list by Nairobi day with its chips and a paused ticket seller (`packages/contracts/src/data-rules.ts`). The web has `/trending` (U1 `trending`, stale, error, none, TikTok paused, both paused) and `/sources`, on a made-up fixture, hidden unless `TONIGHTLY_U1=fixtures`, never indexed. Branch name: `oracle/pu1` already held an old plan-19 branch, so this is `oracle/pu1a`.

Tests: contracts 170 passed; web 1,017 passed; mobile 1,496 passed and 3 failed, the same 3 Tonight `screens.test` failures as on main. Lint and typecheck clean on contracts, web and mobile. One Opus review: no blocker, 1 major ("Tonight" after midnight ran to the next morning), fixed with tests, plus 4 minors fixed.

**Not built (pu1b and the rest):** Today's new states, the place page set, the events screens, low data, the phone screens, trending-why on screen. **Open for Nilay:** counts under 10 show exactly (brief Question 4) although the checklist says every social count ends in "+"; "Tonight" has no start time, so a lunch event at 9am counts as tonight; a live route or view for the source registry and trend run times (brief Question 10, a database-access decision).

## 15 Dec 2026: Me, Privacy and Activity on the v3 kit, phone (pb6 and part of pb7, on `oracle/pb6-pb7`, not merged)

On the phone, Me now follows prototype v3. It has a profile row, then Want to go, Lists, Your Takes and Groups with real counts. A count that fails shows "–". Below that are a Settings group (Appearance, Low data, Taste and food needs, Privacy and consents, Notifications) and an Account group. New Appearance page: System, Light or Dark, kept on the phone and applied to the whole app; the one Low data switch; and Reduce motion, which stops kit motion everywhere. New Privacy and consents page: Contacts, Location and Health facts show their real state. Turning one off asks first, then records the withdrawal; the API deletes contact matches and the saved food needs. Turning one back on asks for the yes again; health facts go back through the food form with its own tick and nothing ticked. Activity now shows "Needs you" (unread invites, votes, Still coming?, How was it?, money asks) above "Earlier", with an icon tile per kind. Main (pb1, 72b280c4) is merged in. No migration. One Opus review: no blockers, 2 majors fixed (a "Not now" no longer records a decline; the theme and Reduce motion wiring is now tested through AppTheme). Open minors: Reduce motion does not yet stop screen slide-ins or the old kit's sheet; withdrawals use the same analytics event as a No; the share button shares a line with no link; Me no longer shows About me or a Plans count. Mobile and kit lint, typecheck and tests pass, apart from the 3 Tonight failures already on main. Not tried on a phone.

**Web (added later the same day):** Me on the v3 kit (profile row, Want to go and Groups counts, Appearance, Low data, Privacy and consents; profile, devices and sign out kept) and Privacy and consents (contacts, location and health facts: off asks first and withdraws against the agreed words; on shows the C-CON or C-LOC words and records only a Yes; health facts through the food form with the C-SEN tick). pb2 (e11c74b0) merged in. Web 1,015 tests pass. One Opus review: 1 blocker (the v3 rows drew unstyled on /me) and 3 majors (dialog focus, theme rows' chosen state, health facts with no way to retry) fixed. Open web minors: Me's rows are buttons, not links; the Privacy panels have no component test, because the web tests have no browser DOM; the other consents (notifications, WhatsApp, picks, news) still turn on without showing their words.

**Takes on v3 (added later the same day, phone and web):** a Takes feed with Friends, Near you and Yours tabs. Friends shows friends' Takes from the Seen feed. Yours shows your own Takes; a hidden or removed one says so. Vibe chips filter the feed in place. With nothing to show, the empty art and "Leave a Take" appear. Near you says it opens soon, because no API gives Takes by area. The feed opens from Me > Takes (phone `/seen?view=feed`, web `/takes`). After posting, "Your Take is up" shows Undo for 10 seconds. Undo deletes the Take and keeps every word in the form; after the 10 seconds the Take opens. The star words were already in both forms. No migration. One Opus review: no blockers. One major fixed: on the phone, a slow Undo could be cut off when the 10 seconds ran out, so the timer now pauses while Undo runs (tested). Minors fixed: a failed Undo stays readable; Close after posting opens the Take; web card links name their Take; web loading shows text; a failed web load has Try again. Web 1,063 tests and mobile 1,569 pass. The only mobile failures are the 3 Tonight failures already on main, plus one voice-note test that failed once under load and then passed 3 times. Open Takes minors:
- Friends reads only the first Seen page (20 rows, visits included), with no "load more".
- Web Yours cards show no place name.
- The form stays editable during the 10 seconds.
- The toast is not announced by VoiceOver on iOS.
- "Leave a Take" goes to Explore on the phone and Search on the web.
- The web Composer's post, Undo and timer flow has no component test (web tests have no browser DOM).

**Not built:** web Activity (brief Question 5 says phone only); dish tagging (needs pt31's dishes API); a "…" menu on Your Takes (the Take page keeps its edit and delete); reactions on web feed cards; "Visited" and "places visited" counts (no API holds them); the "Lists kept for offline" row; "Needs you" ordered by deadline (activity items carry no deadline, so it is newest first). Reactions exist on the server but with other kinds (yummy, helpful, want_to_go...), so v3's Agree / Want to go / Useful needs Nilay's call: map to the existing kinds, or change the kinds (a migration). Haptics: the app has no haptics engine yet, so Reduce motion has none to stop.

## 16 Dec 2026: the two pb5 booking-agent tests were red at night (fixed on `oracle/pb5-red-fix`)

The two API database tests in `apps/api/test/integration/pb5-tilly-booking.test.ts` ("cancel a confirmed table: only with its own tap" and "a demo venue taken off the list mid-booking: the guard stops the next message") were not broken by a landing: they depend on the clock. The booking agent sends to a venue only from 09:00 to 21:00 Nairobi (K6, desk hours): at night a first request is queued for 09:00 and a cancel is not sent at all, so the tests' message counts (2 and 1) came out as 1 and 0 whenever they ran between 21:00 and 09:00. The agent is right; the tests now move `Date` into the sending window when the real time is outside 10:00 to 19:00. The product code is unchanged.

## 15 Dec 2026: pb2b, free and paid limits (row B2, on `oracle/pb2b-limits`, not merged; main merged in)

Every price and limit now lives in one file, `packages/contracts/src/tiers.ts`, read by the phone app, the web, the API and the notify service. Every figure shows an "Example" tag until `decided` is true. Nobody can pay: there is no payment code and no payment state, and every upgrade tap ends at "Payment is not open yet". Phone and web have Plansy plans (the comparison), Plansy Plus (monthly or yearly, with the yearly saving worked out from the two prices), "Payment is not open yet" and the plan page in Me (today's asks come live from the server, with a dash if they did not load). Tilly shows "2 asks left today", and a limit sheet when the server refuses an ask for the day (sending is off, typing still works). The plan's people list shows the reminder line, and a sheet once per plan when an add goes past 15. On web, Tilly is always asked without an account, so the limit offers a free account, not Plus. Notify: Tilly's plan reminders and nudges go only to the organiser and the first 15 added (`notify.limits.remind_limit_on`, **off by default**, so production reminds everyone until Nilay says yes). Since main's pt35b, "Still coming?" rides on the reminder, so people past 15 do not get it either (brief question 4 default). New `GET /me/plan` and `PUT /me/plan/notify-when-open`; the second saves a date only (migration `20261215900000`, service-only table) and sends nothing.

**Free asks are 20, not the prototype's 10:** 20 is the cap the server already keeps, and no screen may show a number the server does not keep. Change it in `tiers.ts` once Nilay decides (pbb1).

Tests: contracts 139, notify 267, the API route table, web and mobile full suites (mobile: only the 3 Tonight `screens.test` failures already on main). Lint and typecheck are clean. **Not run here (no Docker):** pgTAP `001_coverage_test.sql`, the API database test `test/contract/tiers-pb2b.test.ts` (the 16th, 20th and 40th person vote; voting uses no ask), and the notify database tests for the rank query. Run them on the server before landing. One Opus review: 0 blockers and 2 majors (a wrong ask number for visitors; the people count not matching the server's), both fixed; minors 1, 2 and 4 fixed.

**Not built:** the "Tilly's asks are back" item in Activity (needs a notify producer); the asks line in Tilly Anywhere; the Plus user view (nobody can reach it). The suppression log reuses the reason `limit` for the reminder limit (its `why` says which limit).

## 13 Dec 2026: the organiser's note and change alerts (T37), dishes and quick reactions (T31) (on `oracle/sob-pt37-land`, ready to land)

**T37:** the organiser pins, changes or removes a note of up to 280 characters on the plan (web and phone). Going and Maybe hear when the note, time, place or booking changes; the person who made the change is not told. The alert says what changed but not the details. A person gets no second alert of the same kind while one is still waiting, and many note edits leave one unread note. Quiet hours and the daily limit still apply. Nothing is sent by WhatsApp.

**T31:** a Take tags up to 3 dishes or drinks (web and phone). The place page shows "Popular here": dishes ranked by how many Takes name them. A dish shows only once two different people name it, and never with anyone's name. Hidden or taken-down places and Takes, and friends-only Takes, never count. Quick reactions (Yummy, Helpful, Found it) are on each Take on the web place page and the phone's Takes tab.

One migration, `20261214130000_pt31_01_take_dishes.sql`. Its one new right lets the API's service key run `private.place_popular_dishes`; a takedown of a Take now also empties its dishes.

**Land check paused (14 Dec, usage line):** main 88c262d2 merged in, migration renumbered to `20261214130000` (after pt35b took 120000 on main). Last full run (on main cb6f7c3c): pgTAP 62 files pass; Takes DB tests 129/130 (one moderation test timed out under load, passed in every earlier run); plans DB tests 173 pass; notify, web unit pass; api, notify, web, mobile typecheck and lint clean; mobile 6 fail, 5 of them fail on main too (onboarding, place page) and the sixth (thing.test) is not touched here. Next: rerun the full set on this head, then hand over to land. Not tried in a browser or on a phone.

## 16 Dec 2026: pb3c, Explore rest of the screens behind `TONIGHTLY_EXPLORE=v3` and `EXPO_PUBLIC_EXPLORE_V3=1` (landed on main)

Both flags are off by default, so `/explore` and the phone Explore are unchanged. The screens run on made-up fixtures. **pb3d holds the follow-ups**, first the phone Allow not yet recording the C-LOC consent through `answerConsent`. Opus review found 5 majors, all fixed.

## 16 Dec 2026: pb3b, Explore first slice behind `TONIGHTLY_EXPLORE=v3` (landed on main)

The v3 Explore is a first slice only. With `TONIGHTLY_EXPLORE` unset or not `v3`, `/explore` is unchanged. **pb3c holds the rest** of Explore (the parts pb3b did not build). Opus review found 8 majors, all fixed.

## 13 Dec 2026: pb2, sign-up, sign-in, no-account mode and taste pick to prototype v3 (on `oracle/sob-pb2`, not merged)

Phone app and web now follow v3: Create account (number, unticked terms box, 18+) or Sign in ("Welcome back"), a six-digit code with real help when it fails (codes last 5 minutes), then for a new account a first name, the taste pick (six tiles, usual spend, areas, C-PER) and three quick taps (food needs, most I'll spend, areas I avoid). Food needs are saved only after the C-SEN tick, with the exact docs/legal/07 words. The taste tiles go to the new `PUT /me/taste`, which sets the suggestion engine's starting taste (used only after a C-PER yes; never replaces a learned profile). Without an account people can look around and save; saves stay on the phone or in the browser and move to the account at sign-in, and a stop names what moved. Me without an account shows "On this phone only" (web: "In this browser only"). Pages that need an account ask "Create account" or "Sign in" and come back.

Tests: mobile 1465 passed, web 967 passed, ranking and contracts passed; lint and typecheck clean on both apps. **Not run here (no Docker):** the API database test for `PUT /me/taste` and the mobile API integration test. Run them on the server before landing.

**Not built:** the "Welcome back" note on Today (Today is pb3); keeping a no-account organiser's plan on the phone (needs a guest-organiser API, pb4); the v3 art (icon stand-ins until pb1's art set lands); v3's shorter health-consent words (need a new C-SEN version in docs/legal/07 first).

## 14 Dec 2026: Tilly recommends and books, on demo venues (pb5, on `oracle/sob-pb5`, not merged)

Tilly suggests places it can book and prepares the request; nothing goes until the organiser taps Send request. The booking agent then asks the venue, reads the reply and shows a live status (asked, seen, answered, booked), with taps to take another time, keep waiting, withdraw or cancel. It books demo venues only: made-up "(demo)" places whose answers come from a script. No model key, no real venue. New migration `20261214100000`. The phone uses it only with `EXPO_PUBLIC_TILLY_BOOKING=1`. Agents, pgTAP, the full API suite and the new phone tests pass. One Opus review: 2 majors fixed. Details and open minors in `.handover/pb5.md`.

**Not built:** no demo venues are seeded anywhere; no new screens beyond the existing booking tracker; desk hand-off and organiser alerts are only logged; an organiser handover strands the booking.

## 13 Dec 2026: UI kit at prototype v3 (pb1, on `oracle/sob-pb1`, not merged)

Both kits (`ui-web`, `ui-native`, import path still `/v2`) now draw prototype v3 in light and dark. The v3 roles (card, sheet, fills, hairline, glass, skeleton, map colours, elevation, soft status fills) and the 13 Nairobi art files come from `design/prototype-v3` through `@tonightly/tokens/v3`. The tab bar is the v3 flat glass bar; avatars are initials. New parts in both kits: Art, ArtCard, MatchScore, Reason, ListGroup, ListRow (with a toggle row), IconTile, Radio, Check, NavBar, Dock, ArtEmptyState. The web plan and Explore pages take the v3 roles. Every screen on the kit changes look with no code change; no screen was redesigned. Tokens, both kits, web and mobile: lint, typecheck and tests pass. Not tried on a phone.

**For pb2 to pb7:** use the new parts rather than drawing rows, cards or empty states by hand. Art stands in for venue photos and is labelled "Stand-in art". Explore's own `--scrim` (a flat dim for the old kit's tones) overrides the v3 gradient inside `.xpl-root`, so an `Art` with `scrim` there shows a flat dim until Explore moves off the old kit. The app test runs need `pnpm build` in `packages/*` and `services/payments` first in a fresh checkout.

**Landing check (14 Dec, `oracle/sob-pb1-land`):** main and the cloud's later commits merged in. Review fixes: every small glass button (the web NavBar's back and close) now answers taps over 44 px; a native ListRow takes `selected` so a Radio or Check row says "selected" or "not selected"; a text `tag` on an ArtCard is drawn as a glass tag on both kits; art cards in a row line up at the top. Left as minors: `.btn.sm` 36 vs 34, avatar font and ring, tab width, the dark segmented thumb colour, the native Dock without its fade, `TAB_BAR_HEIGHT` in `apps/mobile/src/shell/frame.tsx` still 64 (about 9 pt too much room).

## 11 Dec 2026: search and filters for things to do (on `oracle/sob-thingsave`, not merged)

Web and phone search now find things to do by words and filter them by kind, free, the most a head, group size, kids, youngest age, indoor or outdoor, and booking, through `GET /activities`. Area warnings and hides apply to that list. No migration. Not tried on a phone or in a browser.

**Not built:** saving things to do (`public.saves` has no `activity_id`; needs a migration, a contract change and a listed check in the saves routes); things to do inside `GET /search` (needs a migration on `ranking.search`); `GET /explore` and the Explore screens (pex35, pex40 to pex42); pins for things on the phone map.

## 11 Dec 2026: "Plan this" on the phone from an Ask answer (on `oracle/sob-askplan`, not merged)

"Plan this" on an Ask card now opens New plan with that place or event, and "Start a plan with these" opens it with up to three as the first pitches. With several, the organiser picks the day and time. Mobile lint, typecheck and tests pass. Not tried on a phone.

## 11 Dec 2026: "Plan this" on the phone for places and events (on `oracle/sob-planthis`, not merged)

"Plan this" on a place or event page, and "Start a new plan with this", now open New plan with that item as the first pitch. An event that lasts 18 hours or less sets the day and time. Mobile lint, typecheck and tests pass. Not tried on a phone. **Still open:** "Plan this" from an Ask answer still goes to the Plans tab, which ignores it.

## 11 Dec 2026: bill split and who has paid (pt40, on `oracle/sob-pt40`, not merged)

The server side was already on main. Added on top: a service charge and VAT shared in proportion on a by-item split (web and mobile); "paid in cash" for payer and collector (web and mobile); guests by link in a split (the web organiser adds them); and the guest's own share, the M-Pesa number, "I've paid" and who has paid on the plan link. Plansy only records amounts and marks. No migration, no new rights.

**Not built:** reading a photographed bill (needs a paid reading service); adding guests from the mobile app, or by a bill payer who is not the organiser (the guest list route is organiser only); the guest page does not name the bill payer or app members. Not tried in a browser or on a phone.

## 11 Dec 2026: booking rule fixes ready to land (on `oracle/sob-pbkfix`)

A confirmed table now stands until the venue agrees a change. A party-size change of 1 is never sent; 2 or more needs the organiser's tap. A cancel or waitlist message that did not send is said so. Waitlist replies are read and a silent waitlist expires. The group hears when the table is booked, cancelled or not available. All 20 booking scripts pass. Still failing, and not from this branch: the cost-map tests flag `services/agents/eval/tilly/run.ts`. **Nilay to decide:** a waitlist table is confirmed on the venue's plain "confirmed" with no second tap, so a venue that says "confirmed" only to mean "you are on the list" would still book it.

## 10 Dec 2026: one suggestion engine ready to land (ps39, on `oracle/sob-ps39`)

Today and Explore feeds, Pitch a spot (new `GET /plans/:planId/pitch-ideas`), Tilly's suggest and pick, and Tilly's chat finder order through one engine (`packages/ranking/src/engine`), checked by a 50-ask set (made-up catalogue). Main has been merged in. Area advisories are the ps30 ones only (the branch's own advisory table and migration were removed), so ps39 adds no migration and no new rights. An event leaves every surface at its start time (ps25). Round 1 review: 0 blockers, 5 majors, all fixed; the minor findings stay open (`.review/`). Lint, typecheck and the API, ranking, contracts, agents, advisory and freshness tests pass; one ask test (`tilly-unknown-hours`, a made-up area name with a hyphen) fails the same way with main's code.

**Met only in the eval (T6, T22):** on live rows the engine still has no weekly hours on feeds (only the SQL's `open_now`), no friends' saves, no trending counts, and no asker budget or tastes; the Trending feed keeps its own SQL and does not use `trendRow`. Next: add `week_open`, friends' saves (respecting `pex31_for_you_consent`) and trending counts to the ranking display.

## 9 Dec 2026: staging moved to today's main (`3d4154c7`, up to "Land ps15")

Nilay asked for it. Same test link: (address kept in the private plan repository). Deployed with `infra/staging/deploy.sh deploy --apply`. The database was backed up first, 13 new migrations were applied, and the API is healthy. Staging checks pass, and the home, Explore, sign-in, plans and guest pages load. Roll back with `deploy.sh rollback --apply`. The new staff-action settings (`ADMIN_AUTH_URL`, `ADMIN_AUTH_ANON_KEY`) are empty, so those actions are off. There is still no AI key on staging.

## 8 Dec 2026: the two red test files on main are fixed (`oracle/plmainfx-fix1-a1`, not merged)

On shapes B and C the walk-in offer, plan expiry and re-pick close now count from the winning time slot, not the window start; the cancel tests were out of date. Same code and test changes as `oracle/plshape` and `oracle/plcancel`, applied to current main.

## 8 Dec 2026: app-side store readiness (branch `mac/tonightly-store-readiness`)

**Done:** the app side of App Store and Google Play review that no Plan 19 row owned. Reviewer sign-in (one reserved +254 000 number, a fixed code and an end date, set only in server settings, no SMS); Tilly's AI consent (C-AI v1, naming Groq, Cerebras, Google Gemini and Brave Search) before the first question leaves the phone; Nucleus Cloud Limited filled into the legal texts and site; new site pages `/delete-account`, `/child-safety`, `/terms`, `/support`; listing and privacy-form drafts. Every rule with its status and owner: `docs/store/STORE-READINESS.md`. **For the orchestrator:** blocking comes with plsblock, which must be on `main` before submission. **Nilay:** accounts, keys, reviewer number and code on the server, registered address, DPO, ODPC, hosting, SMS provider, advocate review, an AI tier with no training. Not merged; the Plansy merge seat lands it after review.

## 8 Dec 2026: Nilay's review feedback recorded

Nilay reviewed staging and gave 22 points (F1 to F22); each is answered with a build plan in `plan/17-review-feedback-build-plan.md` (Claude Doc: https://claude.ai/artifact/7ysNJShn5bNUXTNAHTjyhe), waiting for his approval, now in the review checklist's "Feedback tracker" and in `plan/16` (top section). Biggest: Today must become an immersive, Netflix-style feed; Tilly must recommend and book; accurate place, review, event and social trending data comes first. **Waiting:** usage 96%, nothing built until the reset (Tue 8 Dec 18:00 EAT). **F8 (Nilay, 8 Dec):** app stays free, so data must be nearly free; Nilay accepts the risk of bot-block-bypassing scrapers but build agents only build free sources and a public-page scraper (see plan/16 F8). Next: a free-source plan; no builds until he approves. **Nothing runs yet (Nilay, 8 Dec):** the full sprint plan is `plan/19-sprint-plan-2026-12-08.md` (F1–F24, T1–T21, N1–N16, all placed in P0–P5); work starts when Nilay says when. The research, source plan, scraper evaluation and own review go into that plan. **Next at the reset:** F1 rename, F2 going-out filter, F3 collections, then F4 to F7; F9 after F8.

## 7 Dec 2026: Plansy on staging for Nilay's review

**Waiting for the reset (Tue 8 Dec 18:00 EAT, usage 95%):** Review checklist for Nilay: https://claude.ai/artifact/V82uf8Jw4SBtWcD2XgivWJ. the full Plansy rename (plan/16 R3), Kenyan illustrations (R7), then a staging redeploy with today's four merges.

Nilay: "get it ready to review with a backlog of open items for the next sprint". Staging on jenga-cloud now runs main `81a3c740` (16 new migrations, health OK) at the public test link (address kept in the private plan repository) (changes if the tunnel restarts). Sign-in with any made-up number and any 6 digits (decision 44). 57,837 Nairobi places loaded from Overture; no events yet. Fixed on main today: every web page failing on the Explore theme (8b4235b3); staging build fixes stranded on `oracle/plansy-staging-seed-mac` (81a3c740). Not done: Android test build (no build tools on the server). Next sprint: `plan/16-next-sprint-backlog.md`. Review guide (Claude Doc): https://claude.ai/artifact/Xmd7CJuGj4i8qDtRuV1dwz

## 2 Dec 2026: launch hold lifted for the 2–8 Dec sprint

Nilay lifted the launch hold on 2 Dec for this week's sprint lanes, and N-1 to N-23 are taken as recommended (DECISIONS #39, sprint D5). **Nothing paid this sprint** (DECISIONS #40): staging on free tiers, locally or on jenga-cloud only; no paid keys, vendors or store accounts; the Android test build by a free route. Merges that add a paid dependency are held. **Done:** P4 prototype v2, approved by Nilay on 2 Dec (DECISIONS #41) and merged; P5 (UI-1 kit) is unblocked. Tabs: Today · Explore · Plans · Activity · Me. The feed lives on Today (#42): trending with buzz labels, this weekend, friends' Takes, new this week, collections; P5 includes those cards. **Running:** server lanes P7 (G0 spec) and P1 (B42 API wiring) via the orchestrator. **Next:** P2 staging setup (Thu), then the Mac deploys to staging with Nilay's accounts; merges as branches are handed over.

## 1 Dec 2026: two-week sprint plan (proposal; waits Nilay's go)

`plan/14-two-week-sprint.md`: all of `plan/13`'s beta scope built and reviewed on staging by Tue 15 Dec, in two sprints on the 1 Dec and 8 Dec resets. Readable copy: https://claude.ai/artifact/AKwfWjDULdYH9XYR4EfZvL. **Running:** nothing (usage 92% before the 1 Dec 18:00 EAT reset). **Next:** Nilay lifts the hold and answers the four same-day inputs (plan/14 s6), then batch A launches at the reset.

## 30 Nov 2026: B27 vendor import and kill switch (done, off by default; on `oracle/tonightly-vendor-import`)

### Status

**Done, within the review cap.** Built, tested and reviewed three times by Opus; every finding of
the three rounds is fixed and tested. Round 3 found no blocker and 3 majors; those fixes are
tested (80 Python tests, every pgTAP file, B21's 99 admin database tests on this branch, the
drill) but were not reviewed again (the cap). Plan/00 asks for a Fable review of B27's provenance
and purge before merge: still owed. Nothing is bought; vendor data is **off by default**.

### Merge review (server orchestrator, data rules), 30 Nov 2026

Independent review of provenance, switches, purge, review text, fixtures, secrets and grants.
Verdict: **ready to merge switched off.** No blocker. Three majors, fixed and tested:
(1) the migration's timestamp `20261203120000` was also used by B26 and B46, which breaks
`supabase db reset` on merge: now `20261203122700` (d5c0ab5); (2) a plain `source on` reopened a
purged source, so data purged for a takedown could write back: it now refuses unless
`--reopen-purged` (c4ba974); (3) one reviewer's notice could only be met by removing the whole
listing or the market's text, and a hand-deleted excerpt came back with the next file: new
`excerpt-takedown` removes one excerpt and blocks its text hash for that place (c4ba974). Minor,
fixed: new places' vendor values now carry the vendor's collection time, not the import time; the
samples test reads every sample and reviewer field. Minor, open: a city or country switch still
serves vendor facts that fill gaps on shared places (request 12 to B08; the global switch is
complete); B27 cites "DECISIONS 25", which is #24 (changed by #35) on main; B21's console should
refuse to unpause a purged source and offer `excerpt-takedown`. Checks: ruff clean, 82 Python
tests, every pgTAP file (20 files, 0 failures) on `tonightly_b27_rev`.

### Founder said

- 30 Nov (B27 session): carry out B27 fully in `services/vendor-import/` (plus own migration and
  pgTAP file); follow DECISIONS.md exactly; the founder buys the vendor file later, so build
  against made-up sample files in Apify's documented output shape; the kill switch and purge by
  source must work; never build a scraper; requests for other folders in STATUS.md; UI kit,
  contracts and fixtures for anything shared; never reset the shared stack, use an own test
  database; port 5188 only, stop only own PIDs; no real keys, sign up for and buy nothing; check
  screens at phone size, light and dark; Opus reviews until clean (cap three); commit and push
  each step, never main; no mention of the AI vendor (the concierge is Tilly).
- 30 Nov (orchestrator note): the app is renamed **Plansy**; anything a user or reader sees says
  Plansy; code names (`tonightly_*`, `@tonightly/*`, database names) stay until a separate pass.
- 30 Nov (orchestrator note, plan/10): keep the vendor import as built but **off by default**, and
  add a start-up check that refuses to run with both the vendor source on and a Google Places key.
- Note: the request named "DECISIONS #24" for the vendor purchase; in DECISIONS.md that is #25
  (#24 is hosting). Built to #25: review text on in the closed beta (1 Mar 2027), off at public
  launch (2 Apr 2027), no Google key alongside.

### Done

- `services/vendor-import/` (Python 3.12, Docker, like `services/ingest`); how it works and every
  command: `services/vendor-import/README.md`.
  - One import interface, a plug-in per vendor format: Apify Google Maps (places) and Apify Google
    Maps Reviews. Plug-ins read only named keys: reviewer names, IDs, links and photos, place
    photos and owner replies are never read. Excerpts: contact details removed, cut to 300
    characters, newest 5 per place, shown as "A Google Maps reviewer", stored only where the
    market's review-text switch is on.
  - Mapping with licence class `vendor` (field values, rating, excerpts, credit, the vendor's
    place ID); a vendor value never beats a venue's, ours or open data.
  - Matching per the data plan (0.9 merges, 0.6 to 0.9 to a person, below new), with guards found
    on the 500-venue run: no automatic merge of a venue inside another (a hotel and its lounge),
    of names alike only once generic words go, or of chain branches across town.
  - Opt-outs (domain, URL, handle, venue name or ID; checked on our matched place too), takedowns
    and removed listings are honoured on import, refresh and reviews; what the vendor held about
    a place that opts out is removed.
  - Monthly refresh of ratings and counts; jumps held for a person (`holds`), superseded by a later
    value. A vendor "closed" never changes a place: it goes to the admin console as a venue-change
    item. Queue decisions are B21's; `apply-decisions` adds the vendor's ID, credit and rating.
  - Switches: `source off|on` (the same global switch as the admin console); off pauses every vendor
    source and hides every place no running source names; a guard and a commit-time check keep
    any other door from showing such a place; city and country switches hide vendor data there.
    Start-up check: never with `GOOGLE_PLACES_API_KEY` (or `GOOGLE_MAPS_API_KEY`) configured.
    `text-switch KE on|off` and `--apply-plan` (DECISIONS 25 dates, enforced at read time too).
  - `purge` (B08's purge_source plus proof) and `drill` (copies only).
- Migration `supabase/migrations/20261203122700_b27_01_vendor_import.sql` (sorts after main's last,
  20261202180000): vendor source row; run log; rating holds; switch tables and triggers; purge
  hooks; `private.place_vendor_ratings()` for the API (the data plan's label, every switch
  applied); `private.vendor_source_on()` for start-up checks; DECISIONS 25 plan and jump
  thresholds in app_config; `vendor_sources` off by default. It replaces B08's
  `private.review_text_on` (same signature, B08's body plus the plan) and adds restrictive read
  policies on `place_ratings_external` and `place_review_excerpts` for city or country switches.
- pgTAP `supabase/tests/b27_vendor_import_test.sql` (48 checks). Python: 80 tests (lint clean).
- Made-up samples in `services/vendor-import/samples/`, built on the fixture Nairobi: the
  500-venue import, a month-later refresh, a reviews file, the fixture venues as open data.

### Results (own database `tonightly_b27`)

- **Import of the made-up 500-venue file:** about 6 s. 176 matched automatically, 279 new, 30 to a
  person, 25 closure signals, 5 outside Nairobi, 5 broken and 5 repeated records counted.
- **Text switch off:** 1,426 excerpts served before; 0 straight after (read time), all deleted,
  none readable signed out, none from the API.
- **Purge:** about 7 s; every vendor row gone; 176 shared places live with their other values;
  279 vendor-only places hidden and emptied; new rows refused; proof kept with the run.
- **Screens** (web place page, real API, phone size, light and dark, before and after the purge):
  `services/vendor-import/screens/`. A shared place keeps its page (only the vendor's price band
  and hours go); a vendor-only place shows the app's 404 page.

### Reviews (repo rule 7, cap 3)

- Round 1: 1 blocker (off left vendor-only places live), 8 majors, 9 minors. All fixed.
- Round 2: 1 blocker (a place with one non-vendor value stayed live), 6 majors, minors. All fixed.
- Round 3: no blocker, 3 majors (a place published live where vendor data was off; overlapping
  switches stranding places; a purge missing listings B21 removed), 7 minors. Majors and 2
  minors fixed and tested; not re-reviewed (cap).

### Requests (one line each)

1. **B34 (CI):** add a `vendor-import` job: Python 3.12, `pip install -r services/vendor-import/requirements-dev.txt`, `ruff check`, `pytest` with `VENDOR_TEST_DB_URL` on a copy named `tonightly_b27*` (change filter `services/vendor-import/`, `supabase/`).
2. **B09:** serve the place page's Google tile from `private.place_vendor_ratings(placeId)` (never read the rating or excerpt tables with the service key), and refuse to start when `GOOGLE_PLACES_API_KEY` is set and `private.vendor_source_on()` is true.
3. **B18 and B14:** show the tile as in the prototype's "Ratings by source", with the API's `line` ("Google rating 4.4 (1,210), via third-party data, checked 12 Nov"), excerpts as "A Google Maps reviewer" and "Read more on Google Maps".
4. **B18:** the place page caches for up to 10 minutes (`revalidate = 600` plus a 5-minute fetch cache), so a purged or taken-down listing can still show for 10 minutes: revalidate on demand after a purge or takedown, or shorten it.
5. **B18:** the 404 page logs a dev warning ("Encountered a script tag while rendering React component").
6. **B21:** switching `vendor_sources` on in the console must refuse when the environment holds a Google Places key (the same check as `vendor-import`).
7. **B21:** show `vendor_rating_holds` (accept or reject through the importer's rules) and `vendor_import_runs`.
8. **B21:** after a takedown rejection or the listing switch, re-read `listing_status`: B27's guard may keep a vendor place hidden while vendor data is off, and the console now reports it as shown.
9. **B21:** a city-scale vendor switch runs B08's recompute per place (minutes in one request): run it as a queued job, or warn.
10. **B21 and B08:** `sources.market_switches` is honoured by nothing; wire it up or drop it from the console.
11. **B25:** the vendor-rating prior should skip places where vendor data is off for the city or country (`private.b27_market_vendor_off`), and mark them dirty when a market switch flips.
12. **B08 (integrator):** a city or country vendor switch does not yet remove vendor values that fill gaps on shared places (a phone, hours); recompute would need to skip vendor values where `private.b27_market_vendor_off` is true. Note: B27 replaced `private.review_text_on` (same signature) to add the DECISIONS 25 plan.
13. **Worker or B34 scheduler:** run `vendor-import text-switch --apply-plan` daily (reading already follows the plan; the job deletes the excerpts) and, once bought, `refresh` monthly.
14. **Integrator:** drop database `tonightly_b27` on the server after merge.

### Questions for Nilay

1. plan/10 says hold the vendor purchase until the coverage test on 10 Jan, then choose the vendor
   path or a Google Places key. DECISIONS #25 says buy by 18 Jan with no Google key. Recommended:
   follow plan/10 (decide on 10 Jan); B27 is ready either way and stays off until you switch it on.
2. Price bands for Kenyan shillings per person are an assumption: 1 up to 750, 2 up to 2,000,
   3 up to 4,000, 4 above. Keep?

### Open (small, not fixed)

- Staff who pause a vendor source that the global switch had already paused: the next global "on"
  unpauses it (no record of the second reason).
- A manual city-scope "on" after the launch date does not override the plan's "off" (only
  country scope does). Safe direction.
- Fixes after review round 3 are tested, not re-reviewed; the Fable review is still owed.

### Left

The founder's decision on 10 Jan (vendor or Google key), the purchase, the requests above, and
the Fable review. The real import is `source on --founder-decided "…"` then `import inbox/<file>`.

## 30 Nov 2026: B26 discovery go-live (built and reviewed; the 7-night staging run waits for the schedule to be switched on; on `oracle/tonightly-discovery-live`)

Plansy now finds events on its own every night: public calendars and ticketing pages are read politely, what is sure goes live with its source, what is not waits for the curator in the admin console's queue, and staff decisions flow back. It costs nothing today: rules read almost everything, and the model step waits for a key.

### Done

- **Nightly schedule:** cron runs `discovery tick` every 15 minutes (`services/discovery/deploy/install-cron.sh`). Between 00:00 and 06:00 server time every source due by its cadence (nightly, weekly, monthly) is read once in one combined run, each with its own budget (pages, minutes, model spend) and its own `discovery_runs` row, never past 06:00. Every tick, day and night: staff decisions come back first, then due re-checks (soonest events first; hourly in the 6 hours before start, docs/product/16), the live writer, the model batch, monitoring and a heartbeat. The first tick after 06:00 writes the night report (`discovery_nights`, and `var/reports/<city>-<night>.md` and `.json`). `discovery report --nights 7` gives the 7-night report.
- **Live source list** (`config/cities/nairobi.toml`, robots.txt checked 30 Nov): Luma Nairobi (iCal), Ticketsasa, Mookh and Quicket (per-site rules), venue seed pages (schema.org; the KICC events page), venue and organiser iCal and RSS lists (empty until ops fills them, B38), WhatsApp-forwarded posters. The vendor feed is off (founder's risk, plan/10 section 11; B27 owns it). Form submissions are B31's.
- **Writer into the real queue** (`writer.py`, runs as the narrow database role `tonightly_discovery`, which cannot read users, Plans, bookings, payments or messages): auto-published items become live `events`, `places` (our values in `place_field_values`) or `venue_changes`, with one sighting per source; everything uncertain becomes a `candidates` + `verification_queue` row in the console's shape (B21); console decisions (publish, edit and publish, merge, reject, hold) come back once, even when a run closed the queue row first; listings staff hid, removed or put under a takedown are never revived; staff edits and a staff-set status are kept; paused, opted-out, purged and human-only sources are honoured; forwarded WhatsApp posters are queued for the curator.
- **Cheap discovery (plan/10):** change detection before any read (sitemap dates, ETag/Last-Modified, a hash of the main text from our own readability reader, trafilatura, Apache-2.0); rules first (iCal, RSS, schema.org, per-site parsers for Ticketsasa, Mookh and Quicket); a caption keyword filter; the model only for what rules cannot read, in one batch a night, tool-less and in a fixed shape, tier S then L only when needed, capped per source and by the day's budget. No key: requests wait and nothing is sent.
- **Monitoring and alerts** (`monitor.py`, `discovery_alerts`, a log and an optional webhook): blocked, empty or over-budget sources; source breaker (over 3% wrong spot checks in 7 days, at least 20 samples: human-only until staff reset it); city breaker (over 3 corrections per 100 listings a week: publish line 0.95); company model budget (70% warn, 100% pause); failed or unfinished nights; a stopped or hung schedule; a failed tick step; opt-out violations; overdue queue; writer errors. `discovery health` exits 1 when something is wrong. Spot checks: 5% of auto-published items go to `spot_checks`.
- **Rules kept:** logged-out public pages only; robots.txt read by RFC 9309 (longest match; Python's parser read Mookh's `Allow: /` before `Disallow: /api/` as "everything allowed"); private addresses never fetched (Ticketsasa's markup links to 127.0.0.1); any pushback stops the source and the host rests 24 hours or what Retry-After says; opt-outs (domain, URL, venue, organiser, social handle) checked before fetch and before publish; no personal data: `discovery pii-scan` checks everything discovery stores and writes.
- **Schema:** one migration, `supabase/migrations/20261203121000_b26_01_discovery_live.sql` (listing and candidate links, run numbers, alerts, night reports, page state, model queue, host rests, two narrow functions, the writer role and its policies). B08's pgTAP suite passes with it (2,262 checks including the purge drill, run on the own database `tonightly_b26`).
- **Tests:** 203 at hand-over, 219 after the merge review (offline 133; the rest on Postgres as the writer role, each rolled back). `tests/test_review_round1.py` pins every review finding.
- **Live check, 30 Nov:** a dry run of all live sources read 143 real events (Luma 8, Ticketsasa 7, Mookh 114, Quicket 11); all went to a person (each new source's first 20 do) or were rejected (past or outside Nairobi); no fetch errors.
- **Two real nights** (`discovery night`, into the own database `tonightly_b26` with the 57,837 Nairobi places, 30 Nov): night 1 read 143 events (Luma 8, Ticketsasa 7, Mookh 117, Quicket 11) with 0 errors: 113 queued for the console with reasons, 27 rejected (past or outside Nairobi), 13 with an unconfirmed location sent to a person, 0 auto-published (every new source's first 20 go to a person), $0 model cost. Night 2 re-read with change detection: Mookh took 1 request instead of 120 (119 pages skipped on unchanged sitemap dates), Ticketsasa's 7 pages were unchanged by text hash, and the same 143 events gave the same 113 queue rows (updated, none duplicated). A run killed mid-night was marked "failed: interrupted" and tried again. `discovery pii-scan`: 920 rows, no personal data.
- **Reviews** (Opus, three reviewers a round, three rounds, the cap): round 1 found 3 blockers and 28 majors, round 2 0 blockers and 16 majors, round 3 1 blocker and 9 majors. All are fixed with a test each. **Round 3's fixes are tested but not re-reviewed** (the cap).

### Merge review (server orchestrator, data rules)

Independent review on 30 Nov 2026, against hard rules 1 and 2, plan/10 (section 11), decisions 33 and 35. Brought in `main` and renamed the migration to `20261203121000` (B46 on `main` already holds `20261203120000`; B27's `20261203122700` stays after it). **Majors fixed, each with a test** (`tests/test_merge_review.py`): (1) social platforms could be fetched: a ticket or website link sent the link check to Instagram, Facebook or TikTok pages; the fetcher now refuses those hosts (and WhatsApp links) outright, so social comes only through official APIs; (2) a robots.txt that redirects to a login page (Instagram's does) was read as "everything allowed"; a login wall, bot check or redirect to a web page in place of robots.txt now means fetch nothing on that host; (3) Mookh and Quicket mark every seller "Organization", so a person's name passed as a business; ticketing organisers are now judged by name and withheld when they may be a person; (4) the cron installer squeezed blank lines in the whole crontab and a half-removed block would swallow the lines after it; it now leaves every other line as it was and refuses a broken block, an unreadable crontab or an odd city name. **Minors fixed:** three 5xx answers in a row rest a host for the run; the writer role may update only a place's listing status and last-seen (not a claimed venue's owner, phone or details); unused imports. **Checks:** 219 Python tests pass (16 new; with the database, on the own database `tonightly_b26_rev`, then dropped), B08's pgTAP suite 2,218 checks, 0 failing, on main plus B26; ruff (E4, E7, E9, F) clean apart from one unused test variable. No live crawl, no crontab touched. **Open, for Nilay or ops:** the terms of use of Ticketsasa, Mookh and Quicket are still unread (plan/10 marks them [U]); if any forbids collection, that source is founder's-risk option F and should carry licence `founder_risk` and stay off until he says yes. Model inputs (page text, phone numbers and emails removed) wait up to 14 days in `discovery_extractions` while there is no key. **Verdict: safe to merge; switch the nightly schedule on after the terms check.**

### What is left

1. **Switch the schedule on** (Nilay or the orchestrator): put `DISCOVERY_DATABASE_URL` in `~/.config/plansy/discovery-nairobi.env` (staging database; today the own database `tonightly_b26` stands in), optionally `DISCOVERY_ALERT_WEBHOOK`, then `bash services/discovery/deploy/install-cron.sh nairobi`. After 7 nights: `discovery report --nights 7` is the B26 done report. Not switched on here: it crawls live sites unattended every night.
2. **Model key** (founder, plan/00 item 7): a provider behind `extract.ModelProvider` (batch) and the poster reader (B28); then the extraction suite on the real model (plan/03 section 6; 150 cases at beta). Until then model-read items always go to a person.
3. **Onboarding:** a person checks each new source's first 20 items in the console (then `onboarded = true`), and ops grows the seed and feed lists (B38).

### Requests to other workstreams (one line each)

1. **B21:** on publish, set `candidates.match_id` to the listing created (the writer finds it by sighting today); show `evidence.notes` and `evidence.where`; list open `discovery_alerts` and the night reports.
2. **B08 (or integrator):** the unique index on `events.ticket_url_normalised` stops a weekly series sharing one ticket link; make it unique per `(ticket_url_normalised, starts_at)`. Today later dates are listed without the link.
3. **B31:** `submission_event_published` links an event only for source `submissions`; include `poster:whatsapp`, so a published forwarded poster links back.
4. **B34/B35:** give `tonightly_discovery` a login in staging/production (or the service connection runs `set role`); run `discovery health` from monitoring; the CI discovery job can run the Postgres tests with `DISCOVERY_TEST_DATABASE_URL` after `supabase start`.
5. **Integrator:** `services/discovery/uv.lock` changed (psycopg 3.3.9, trafilatura 2.4.0); the role `tonightly_discovery` is cluster-wide; drop the database `tonightly_b26` after the merge.
6. **B28:** implement `ModelProvider` and a model poster reader with the tool-less contract in `extract.py`.
7. **B13/B18:** show "Found on …" and the label (`found`, `verified`) from `events.label`; "Not re-checked yet" from `events.last_checked`.

### Minors left open

- Model cost that arrives after 06:00 lands on the latest run row, not that night's report.
- Link checks use the polite fetcher but not the source's page budget.
- A replay of an unchanged page drops sub-categories and the `free before` tag; feed replays can drop `organiser_withheld`.
- The city breaker counts listings published this week as the denominator; confirm with Nilay that this is "per 100 listings".
- Tests run inside one rolled-back transaction, so real commits and rollbacks are exercised only by the commit-inside-savepoint guard and the live runs.
- Venue matching without a map point misses some typos ("Kiza" and "Kizza").

### Founder said

- 30 Nov (through the orchestrator): the app is renamed **Plansy**; write Plansy in anything a person sees; code names stay until the rename pass; the concierge is still Tilly.
- 30 Nov (through the orchestrator): discovery as cheap as possible: follow plan/10 (change detection, own fetch and readability reader, rules first with per-site parsers for Ticketsasa, Mookh and Quicket, caption keyword filter, the model only for the rest, in batch); founder's-risk sources off; robots.txt Disallow respected.
- 30 Nov: carry out B26 fully on `oracle/tonightly-discovery-live`; no model key; logged-out public pages only, robots.txt respected, never bypass blocks; own test database; port 5187 only; sign up for and buy nothing; record anything Nilay says here.

## 30 Nov 2026: B46 social buzz label, steps 1 and 2 (docs and signal; on `cloud/tonightly-buzz`)

### Done

- **Spec** `docs/product/19-social-buzz.md` (feature H15): what buzz is and how it differs from Trending,
  why it gives real value (warns, reassures, explains), the lawful sources only (Instagram Business
  Discovery once Meta approves, connected venue accounts, ticket pages, press, forwarded posters, Plansy's
  own saves, Takes, shares and searches), how it is computed (one voice per account or person per day,
  weights, 3-day half-life, per-source caps, baseline), the three labels (Selling fast, Talked about,
  Saved on Plansy) and **no label when data is thin**, anti-gaming (self and paid posts not counted,
  suspect rows dropped, two independent sources, holds for a tenfold day or suspect signals, paying buys
  nothing, venue opt-out), takedown and privacy, and the **card spec** for the redesign (no UI built).
- Docs updated: `00` (index), `03` (H15; count now 220 features, 154 MVP), `05` (buzz input at weight 0,
  buzz section, anti-gaming row), `16` (what each adapter writes, adapter rules, schedule row), `18`
  (warehouse tables, buzz tracking events for V1, buzz weights in the training plan).
- **Signal**: migration `supabase/migrations/20261203120000_b46_01_buzz.sql` (after every migration on
  main), all in schema `ranking`, service key only: `buzz_observations` (written only through
  `record_buzz()`; an outside account is a keyed fingerprint, a handle cannot pass the check),
  `refresh_buzz()` (hourly), `buzz`, holds and `release_buzz_hold()`, `buzz_optouts`, `buzz_labels()`,
  `buzz_sources()`, settings `ranking.buzz` in `app_config`, purge of a source deletes its buzz in the same
  transaction, `wh_export.buzz_observations` (no link, no fingerprint).
- `packages/ranking`: `ranking.buzz(items)`, `ranking.buzzSources()`, `buzzText()`, `countText()`,
  `roundDownTwoFigures()`, `buzzAllowedWith()`. Buzz is shown, never ranked (`feed_weight` 0).
- `services/warehouse`: `buzz_observations` table spec (purged with its source) and `fact_buzz_daily`.

### Tests (run in this cloud session)

- pgTAP `packages/ranking/sql-tests/b46_001_buzz_test.sql`: **42 of 42 pass**.
- B08, B09, B22, B30, B31 and B32 pgTAP suites in `supabase/tests` still pass with the new migration
  (2,177 checks pass). One check in `015_b09_api_test.sql` fails here only because this session's
  stand-in `auth.users` lacks Supabase's `instance_id` column; it is not touched by this work.
- `packages/ranking` unit tests: 59 pass (18 new); typecheck and lint clean.
- `services/warehouse` unit tests: 43 pass (4 new); ruff clean.
- **Not run here:** the B25 migrations need pgvector 0.7 or later (sparsevec) and this container has
  0.6, so the local database skipped the four B25 files (the buzz migration does not depend on them).
  The B25 database tests and the warehouse integration tests need the full stack: **run them on
  `jenga-cloud` before merge** (`bash packages/ranking/scripts/db-create.sh --fresh`, `pnpm test:db`,
  `bash packages/ranking/scripts/run-sql-tests.sh`, `bash services/warehouse/bin/test.sh`).

### Next

1. Orchestrator: review the branch; the Mac merges it (B46 was on the launch hold of 30 Nov; this
   session was started for it by the orchestrator).
2. Worker: add the hourly `ranking.refresh_buzz()` job next to `refresh_momentum()` when the worker's
   ranking jobs are wired (B09 job schedules hold no ranking jobs yet).
3. Discovery (B26 and the social connectors in plan/10, to be renumbered from B40): write ticket signals,
   press mentions and poster counts through `ranking.record_buzz()` now; Instagram once App Review lands.
4. Step 3, the label on cards: after the redesign (D9 to D11), from the card spec in `docs/product/19`.

### For the founder

- The walkthrough notes (`docs/FOUNDER-WALKTHROUGH-2026-11-30.md`) were not in the repo; the spec follows
  the tracker row and the research report section 6. Please check it matches what you said.
- Until Instagram is approved, most cards will show no buzz label. That is deliberate: a label shows only
  when it means something. Widening the sources is your call (spec, "Sources we use").

## 30 Nov 2026: B47 open models, code part (done; on `cloud/tonightly-models`)

### Done

- **Research note** `knowledge/research/2026-11-30-open-model-bake-off.md`: the pick per job (extraction, posters, finder parse and answers, venue replies, Take drafts), the 2026 open-weight models (Gemma 4, Qwen3.5, Mistral, DeepSeek V4, gpt-oss, Llama 4), three ways to run them (hosted per-token APIs, serverless GPUs, our ARM64 server on CPU) and the cost per 1,000 tasks. Every job is under $1 per 1,000 on open models; the hub's full extraction run is about $6 a month. Prices are from plan/03 section 1a and search snippets (host pages were blocked from the cloud session): check them before relying on them.
- **OpenAI-compatible adapter** (`services/agents/src/model/openai-compat.ts`, `TILLY_MODEL_PROVIDER=openai-compat`): one adapter for DeepInfra, Groq, Together, Fireworks, OpenRouter, Cerebras and llama.cpp, vLLM or Ollama on our server. Host, model, key and price per tier; a vision model for posters; automatic fallback when a host refuses JSON mode; `<think>` blocks removed; retries on 429 and 5xx. No key is committed; recordings never hold one. 13 tests on recorded responses.
- **Bake-off harness** (`services/agents/eval/bakeoff/`, `pnpm --filter @tonightly/agents bakeoff`): runs the 50 finder requests, 36 venue replies (13 Swahili, Sheng or mixed; 5 injection attempts), the same replies through the real booking agent, 10 Take transcripts, and a poster folder against any provider. The report shows the hard rules first (no invented places, hard limits, tap before booking or paying, zero false confirmed, privacy, JSON validity), then quality by language, cost per 1,000 and speed per job. A spend cap is required. It runs in `pnpm test` on recorded answers, over a fake HTTP host, and against a careless model, which it fails.
- One behaviour change in the booking reply reader: a reply that is empty after injection cleaning is read as unclear with no model call, and a reply that is not valid JSON is read as unclear instead of throwing. Both are safe: unclear asks the venue for YES or NO.
- Review round 1 (one fresh Opus reviewer): no blocker; 2 majors fixed with tests that failed first. (1) A reasoning model cut off mid-thought could leak a draft "yes" from its unfinished `<think>` text into the venue-reply reader: an unclosed `<think>` is now dropped, and a JSON reply cut off at the token limit is read as unclear. (2) A tier on its own host could be sent the default host's key: it now gets only its own key. Minors fixed: the timeout now covers the whole reply; one retry budget instead of nested loops; host error text has the key removed (none at all on 401 and 403); a run with any errored case fails; the gate uses the agent's own 0.90 bar; injected replies the model never saw are listed apart; the privacy check also reads the system prompt; a venue reply whose model read failed is no longer dropped as a duplicate when WhatsApp retries it. Not changed: the spend cap counts answered calls only (README says to keep the key's own limit). Round 2 followed.
- Review round 2 (fresh Opus reviewer): round 1 fixes confirmed; no blocker; 3 majors fixed with tests that failed first. (1) Round 1's duplicate fix let two copies of one venue reply through when the second arrived while the first was being read: the id is marked at once and un-marked only if the read fails. (2) A failed model call that the finder or Take helper falls back from quietly no longer lets the run pass. (3) `recordingFetch` now removes the key from recorded bodies and URLs and does not store 401 or 403 bodies. Minor fixed: a poster reply that is not JSON counts against JSON validity instead of crashing the run. Round 3 followed.
- Review round 3 (fresh Opus reviewer): **no blocker or major**; all earlier fixes confirmed. Reviews stop here (rule 7). One minor fixed with a test: asking for the posters suite with a missing folder now fails instead of passing on zero cases; posters run by default only when a folder is given. Two minors left open (safe, not needed before merge): if handling a venue reply fails after it was read (for example the note to the organiser fails), the gateway's retry is dropped and the booking can stall without a false confirm or payment; and the finder eval's privacy check skips model calls made in a case's `after` warm-up step.
- services/agents: 210 tests pass (was 179); type-check, lint and build clean. A smoke run of `pnpm bakeoff` against a local mock host on port 5189 wrote a report (deleted after).

### Next

- **Founder:** one DeepInfra key (covers every default) and optionally a Groq key (Whisper, gpt-oss), with a hard limit ($30 for December, as in plan/08). Then run the bake-off per candidate with `TILLY_EVAL_MAX_USD=0.50` (about $0.05 a pass) and pick per job by plan/03 section 1a's rules.
- Grow the sets toward the beta sizes (finder 200, venue replies 300, Takes 60, posters 150), with real anonymised Nairobi phrasing.
- Finding from the harness: limits typed into a request ("vegan", "nut allergy", "under 1,500") reach the finder only through the model's parse. Suggest a code keyword backstop for allergy, diet and budget words (small follow-up in services/agents; needs a B number).
- Run `llama-bench` on jenga-cloud with Gemma 4 E4B and Qwen3.5 4B before relying on the CPU fallback figures.

## 30 Nov 2026: B16 the night and Square up on the phone (done within the review cap; Mac device check owed; on `oracle/tonightly-m-night`)

### Status

**Done on the branch, within the review cap.**
- **What's built:** screens 33 to 35 (the plan card for the night, Square up, Home safe) in
  `apps/mobile/src/features/night/` only.
- **Checks:** tested, and walked at phone size in light and dark against the real API (own database
  `tonightly_b16`, port 5182, server stopped afterwards).
- **Reviews:** Opus reviewed it three times, the cap for B16.

| Round | Blockers | Majors | Minors | Fixed |
| --- | --- | --- | --- | --- |
| 1 | 1 | 9 | 15 | all blockers and majors, 14 minors, with tests |
| 2 | 0 | 5 | 4 | all, with tests |
| 3 | 0 | 2 | 7 | both majors and 5 minors, with tests; not re-reviewed (the cap) |

The branch includes B14's merge-review fix (28d7c0a, merged in on the orchestrator's note). Votes
stay In / Maybe / Pass (founder, 30 Nov: Maybe kept as a provision). B16 shows no vote buttons.

**Merge review (server orchestrator, money).** One independent pass over B16's own diff. Found 0
blockers, 1 major, 4 minors; all fixed with tests that fail on the old code (5888be2).
- *Major:* an STK success was matched to a share by plan and payer only. After the collector started
  over, a KSh 3,000 payment for the old split settled the payer's new KSh 4,000 share. Now a payment
  carries its split and amount and settles only that share; an older one shows a warning instead.
- *Minors:* a fixed amount typed for someone, who was then picked as the payer, still counted with no
  field to clear it; a double tap could send a third reminder or post the split twice; a stopped
  home-safe retry could start a timer that later stopped the next account's retries.
- *Checked and fine:* B23's maths copy matches word for word (whole shillings, rounded up, totals add
  up); only the payer marks paid and only the collector confirms, waives or reminds; no M-Pesa call
  outside the sandbox, and the flag is off by default; no location is tracked; fake numbers only.
  The "0712 345 678" format hint on two screens is left as it is: the shell uses the same one.
- *Checks:* mobile lint and typecheck clean; 188 tests pass (70 night tests).

**Left:**
- the Mac device check: Maestro `e2e/maestro/f07-the-night.yaml` on the iOS simulator and an Android
  emulator;
- the Square up routes from B09 (until then a stand-in keeps the split on the collector's phone);
- the requests below.

### Done

- **Plan card** (`/plan/<id>/directions`, where B24's "leave now" and "2 hours to go" land):
  - venue, booked time (or "From" the window), table size, who's coming;
  - booking code and free cancellation;
  - one line that follows the clock ("Starts in 3 h", "Leave in about 25 min", "It's on now");
  - Directions (Google or Apple Maps), Ride (Uber fills the drop-off; Bolt and Little open with the
    address shown), Call the venue, Calendar (.ics, or Google Calendar's page);
  - address, parking ("not known yet" until the data exists) and source credits;
  - the reminders view, matching B24's schedule and rules, plans and parties;
  - "Can't make it";
  - the next morning, "How was it?" with five stars, which opens the Take with that rating.
- **After a re-plan**, the card follows the booking: if the runner-up was booked, the venue,
  directions, share text and calendar are the runner-up's, also after a restart. After a re-vote,
  an old booking is not shown.
- **Flight mode (E12):** the card opens from a copy saved per account, and says when it was saved.
  - The copy is written only once the booking and place have answered.
  - A failed call never wipes the booking code or address.
  - Copies are removed a week after the night, when the plan is no longer open to the person, and at
    sign-out (once wired; see requests).
- **Share my plan (E4):** where and when (with the day), a map pin and the booking code, sent from the
  person's own WhatsApp or SMS to a trusted contact or any chat. Plansy tracks no location.
- **Home safe (E5):**
  - the check at the end of the night (or 1 or 2 hours later), and once more 30 minutes later, as
    local alerts;
  - "I'm home" posts "I'm home safe." in the plan chat, words only. With no connection it is kept,
    the screen says so, and it is retried while the app is open, only for the same signed-in
    account;
  - the trusted contact is kept on this phone only;
  - rides home, and Call 999 or 112.
- **Square up (calculator at launch, plan/03 9.2):**
  - Even, By item or Custom, with a tip, on B23's maths (whole shillings that always add up; a copy of
    B23's file with a test that fails if they ever differ).
  - The person who paid shares only after a sheet shows each amount, their number and what happens
    next. They must also turn on "Post this number in the plan chat".
  - If the post doesn't reach the chat, they see a warning and can post again.
  - Payers see the amount, who gets it and the number (with Copy, in M-Pesa's local form) before
    "I've paid". The collector confirms, says it hasn't arrived, lets someone off (with a "can't be
    undone" check), or sends up to two reminders from their own WhatsApp.
  - Plansy never holds the money.
- **STK Push screens** (V1, behind `EXPO_PUBLIC_STK_PUSH=1`, off by default, sandbox only):
  - the sheet shows amount, registered payee and till, what it's for (day, time, table), fee, the
    refund line and the PIN phone;
  - the tap approves exactly that sheet (D3); the payment is tied to one plan and payer;
  - "Check your phone", then "Please don't pay again yet" (D6); "Pay" never comes back while waiting
    or after a success; a failure gives the reason and "Try again" (D7).
- **Tests:**
  - 66 night tests in `src/features/night/__tests__`;
  - the mobile suite: 184 tests, typecheck and lint clean;
  - the browser walk: `e2e/walk.mjs`, 16 screens in light and dark, in `e2e/shots/`. The
    screenshots predate the last fix (reminders due before the decision are now left out).

### Assumptions (please check)

1. The plan card lives at `/plan/<id>/directions`. That is B12's route name, and B24's "leave now"
   link opens it.
2. In Square up, the person who paid the bill is the collector, and any plan member can start one.
   The data model says "pay-to organiser"; usually they are the same person.
3. Home-safe check times: the end of the night is the window's end, or the start plus 3 hours.
4. The 30-minute second check and 999 / 112 come from docs/product/12. Emergency help is marked V1
   there; it is one line here, because it costs nothing and could matter.
5. Square ups kept on the phone go after 30 days, or once settled and a week past the night.

### Requests

1. **B09:** Square up routes in packages/contracts: `createSquareUp`, `getSquareUp`,
   `squareUpShareAction`, `notePosted`, on `square_ups` and `square_up_shares`. The rules are at the
   top of `data/squareUp.ts`. Also B23's payment routes for the STK screens (`approve`, `start`,
   `status`, `latest` per plan and payer), and a client message ID on `postMessage` so a retried
   "I'm home safe." can't post twice.
2. **B12 (shell):**
   - call `forgetNightData(kv, userId)` (exported from `features/night`) in `forgetAccount` at
     sign-out. It removes the cards, home-safe settings, the contact and the Square ups, cancels the
     alerts and stops the retries;
   - optionally call `retryHomeSafe` at app start.
3. **Integrator (`apps/mobile/package.json`):**
   - `@tonightly/payments` as a dependency, or Metro resolving `.js` to `.ts`. Then
     `logic/b23/squareup.ts` goes.
   - `expo-file-system` and `expo-sharing` (calendar file on phones);
   - `expo-clipboard` (Copy on phones; the share sheet stands in until then).
4. **B25/B09:** the place's `safe-parking` tag in the place contract, so the card can show parking.
5. **B14:** a "The night" button on It's on once the plan is booked. Today the card is reached by
   B24's links and deep links only.
6. **B17:** read `?rating=N` on `/plan/<id>/take` (the morning-after stars).
7. **B24:** a server `home_safe` job, so the trusted contact can be told when both checks go
   unanswered. That needs the contact's number held with consent; the phone alone can't do it.
8. **B10 (UI kit):** switch to the brand v2 tokens (Cobalt). The night screens use only theme colour
   names, so they follow. Icons wanted: receipt, calendar-plus, house, phone.

### Open (minors, not blocking)

- **STK (flag off):** a payment is now tied to the Square up's ID and amount (merge review), but the
  collector can still "Start over" while a payer's STK payment is waiting; the payer then sees a
  warning, not a settled share. The live routes should refuse that. Fix before V1.
- **Home-safe retries:** 403/404 errors are retried every minute like any other failure. A
  home-safe key with no card is never swept.
- **On-device check needed:** the Bolt and Little links, Apple Maps on iOS, and the local alerts.

### Founder questions

None new. Square up stays a calculator until V1 (decision 3), and votes are In / Maybe / Pass.

## 30 Nov 2026: B14 Plan flow on the phone (done within the review cap; Mac device check owed; on `oracle/tonightly-m-plan`)

### Status

**Done on the branch, within the review cap.** Screens 21 to 32 are built in `apps/mobile/src/features/plan/`
only, tested, checked at phone size in light and dark against the prototype, and reviewed three times by
Opus (the cap for B14). Round 1 found 4 majors, round 2 found 2, round 3 found 1; all are fixed and tested.
Round 3's fixes are tested but not re-reviewed. **Left:** the Mac device check (Maestro F-4 and F-5 on the
iOS simulator and an Android emulator), B29's booking routes (the screens use a local stand-in until then),
and the requests below.

**Merge review (server orchestrator, 30 Nov):** a fresh review of the whole branch, round 3's fixes
included, found 0 blockers, 2 majors and 12 minors (7 fixed, 5 left). Fixed with tests: (major) a release build told the
organiser a booking made directly was "saved on this phone" and told members "You'll see it here", but
the stand-in keeps it only until the app closes and never reaches anyone else: the words now say so
and point to the plan chat; (major) after a quick re-vote, It's on told members "No winner yet. The
organiser can open the plan again" while the plan was open: it now says voting is open again, with a
button to the Huddle. Minors fixed: lock refused while my own votes still wait to send (the flush did
not stop it); a refused vote now reloads from the server so an undone newer tap can't linger; polling
catches up the Plan even while a vote waits on a busy server; Realtime totals are checked against the
contract before use; the dismissible offline note is read out in full by screen readers; private needs
no longer promise "where you start", and a failed read no longer opens an empty form that would wipe
saved needs. Minors left: the stand-in booking is shared by accounts on one phone for this run of the
app; `queueVote` and `dropQueued` are used only by tests; the runners-up toggle shows a left caret when
open (no down caret in the kit yet); a very fast second tap on the swipe buttons can land on the card
just voted on; about 6 MB of screenshots are in the folder; and the open minors
below. Judged ready to merge once the Mac device check is done or waived.

### Done

- **The core loop on the phone:** Plan tab (happening, past, Crews, join with a 6-letter code), New plan
  (who, occasion, day, time slider, pitches each, when the Huddle closes, Tilly's picks on or off), Invite
  (WhatsApp share with the words people see, link, keycode, add from Crews and recent plans, add from
  contacts), Plan home (status steps, "does this time work?" with Works for me, Another time on the slider
  over the crew's histogram, Can't make it; the organiser confirms the best band; private needs; who's
  coming; chat), Pitch (counter, search, Tilly's picks, the pool, a private warning only the pitcher
  sees, undo), the Huddle (vote list and swipe), the deciding moment, It's on (winner, top two reasons,
  runners-up folded, tie and confirm actions for the organiser), the booking sheet (exact details before
  the one tap), tracker, You're booked, another time, and re-plan (runner-up, a 10-minute quick re-vote,
  or contact the venue yourself).
- **Founder decisions followed:** #17 three votes, In, Maybe, Pass (a stored "love" shows as In); #4 live
  totals only from 3 voters or after the lock, with a small-Plan notice in their place; #11 C-NOT says "No
  more than 3 a day unless your plan is tonight".
- **"Can't make it" on every Plan screen**, one confirm, one tap to rejoin.
- **Live totals through Realtime:** a small client for the private topic `plan:<id>` (no new package),
  joined with the API's access token, refreshed tokens, back-off, dead-socket detection; polling every
  15 s whenever it is not live (60 s when it is). Switched on by `EXPO_PUBLIC_REALTIME_URL` and
  `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- **Works offline and back:** every vote goes through one ordered chain per plan and is saved before it is
  sent; no internet, a busy server or a request hanging past 15 s keeps it queued; it sends when the phone
  is back; a lock sends queued votes first.
- **Privacy:** budgets, "not tonight" items and other people's votes never appear on a shared screen
  (tested by rendering every shared screen with them set); the app never asks who voted what. C-NOT is
  asked when someone creates or joins a plan, our words before the phone's pop-up (B12's hand-over).
  Contacts: C-CON first, then numbers are hashed (SHA-256 of E.164) on the phone; names never leave it;
  nothing is sent until B09 has a match route.
- **Booking rules (plan/03 8.1):** Tilly's WhatsApp route only for venues that opted in and only 2 hours
  or more before the chosen time (checked again at the tap); otherwise a pre-written message for the
  organiser's own WhatsApp or a call script with "They said yes / no"; the approval records exactly what
  the sheet showed, window included; "You haven't been charged" on every state; honest cancel words when
  only the organiser can reach the venue.
- **The name people see is Plansy** in every screen, message and booking request; Tilly stays Tilly.
- **Tests:** 46 Plan tests (logic, Realtime client, offline queue, booking stand-in, and screen flows F-4
  and F-5 with three simulated members on an in-memory Plan API whose answers are checked against the
  contract, the privacy test, offline and back, "Can't make it" everywhere). The whole mobile suite: 118
  tests; lint and typecheck clean.
- **Browser check against the real API:** `e2e/walk.mjs` signs up the organiser in a 393 × 852 browser,
  two more members join by keycode, answer, pitch and vote through the API, then lock, It's on and booking.
  Own database `tonightly_b14` (built like `apps/api/scripts/test-db.sh`, plus the made-up Nairobi);
  preview on port 5182 only; the shared stack was never reset. Screenshots, light and dark:
  `apps/mobile/src/features/plan/e2e/shots/`. Only console noise: B12's known "missing privacy URL" line.
- **Maestro flows for the Mac:** `e2e/maestro/f04-group-plan.yaml`, `f05-booking.yaml`, with
  `sim-members.js` playing the other two members. Not run (no simulator on the server).

### Choices made without asking (please check)

1. **A plan with no Crew** opens at `/crew/pick/new-plan` (B12's router has only `/crew/<id>/new-plan`).
2. **Tapping your vote again takes it back** (the API's clearVote).
3. **Who has voted shows as a count** ("3 of 5 voted"), not faces with ticks as in the prototype: the API
   has no per-member flag, and in a small plan faces plus totals give votes away.
4. **"Start from where I am" is left out of private needs:** it needs the location consent asked in place
   and B09's areas route; budget cap and "not tonight" items work.
5. **Deadlines are whole quarter hours** ("5:30pm", not "4:59pm") and always sent.
6. **Release builds offer only "book it myself"** until B29's routes exist, and say the result shows only
   on this phone until the app closes, so the organiser tells the crew in the plan chat. Dev and test builds (or `EXPO_PUBLIC_BOOKING_TEST_MODE=1`) play Tilly's route with a
   "Test mode: nothing is sent" badge.
7. **Stand-in booking codes start `PLS-`** (Plansy).
8. **Within 2 hours of the time, the call script comes first**, then the venue's WhatsApp.

### Requests to other workstreams (one line each)

- B12: add `app/plan/new.tsx` re-exporting `NewPlanScreen` (no-crew plans use `/crew/pick/new-plan` today).
- B12: call `forgetPlanData(kv, userId)` (exported from `src/features/plan`) in `forgetAccount`, so queued votes leave the phone at sign-out.
- B12: widen `ConsentWords` (`id`, `type`) to take C-NOT; the Plan flow casts it today.
- B12: the "needs an account" guard with a return path, so a plan link opened while signed out comes back to the plan.
- B09: `matchContacts` (POST /me/contacts/match: SHA-256 of E.164 in, matched people out, nothing else kept) and a match column it can use (users keep only a keyed hash today).
- B09: hold back `planTotals` and the Realtime `totals` broadcast below 3 voters before the lock (decision 4 is kept only on the phone today).
- B09: `listAreas`, so private needs can take a start area.
- B29: booking routes in `packages/contracts` (get the plan's booking, send after `createApproval` booking_send, accept another time with counter_accept, cancel with booking_cancel, record a booking made directly), the venue's opt-in on the place, booking status on the plan's Realtime topic; then replace the port in `src/features/plan/data/bookingPort.tsx`.
- B28: Tilly's picks into the pool (`byTilly` pitches with a reason) and "3 similar places with space" for re-plan.
- B10: icons minus, phone, paper-plane-tilt, address-book, lock-simple, calendar-plus, copy, qr-code, chat-circle; `TillyAvatar` draws as a plain circle on the web (no moon-bubble or eyes, also in the kit's own gallery shot); a `TimeRangeSlider` option to hide its header.
- B36: the EAS project ID, so `getExpoPushTokenAsync` works and the C-NOT yes can register the phone.
- B33: replace `tests/e2e/mobile/flows/f04-group-plan.yaml` and `f05-booking.yaml` with B14's flows in `apps/mobile/src/features/plan/e2e/maestro/`.
- Integrator: add `EXPO_PUBLIC_REALTIME_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_WEB_URL` and `EXPO_PUBLIC_BOOKING_TEST_MODE` to the mobile `.env.example`; drop database `tonightly_b14` on the server after the merge.

### Open minors (not blocking)

- Realtime is tested with a fake socket only: the shared stack's Realtime serves the shared database, not a private test one.
- A vote request that hangs past 15 s and still reaches the server later could land after a newer queued vote (rare; B09 could reject votes older than the latest by tap time).
- `logic/time.ts` reads offsets at the moment, not at midnight: right for Nairobi, an hour off on daylight-saving change days elsewhere.
- Swipe up for Maybe is not wired (the kit's card takes left and right); Maybe is the middle button.
- The plan's opening question shows on Plan home and again as the first chat line (the API posts it).

### Founder said

- 30 Nov (B14 session): carry out B14 fully in `apps/mobile/src/features/plan/` only; three vote options in
  the app (DECISIONS #17); live totals stay visible with the small-Plan notice (#4); follow DECISIONS.md
  exactly; requests for anything outside the folder in STATUS.md; the UI kit for every component,
  `packages/contracts` for every API call, `packages/fixtures` for data; never reset the shared Supabase
  stack, build an own database as `apps/api/scripts/test-db.sh` does; port 5182 only, stop only own PIDs;
  no real keys, sign up for and buy nothing; check every screen at phone size, light and dark, against the
  prototype (Expo web); Opus reviews until a round finds no blocker or major (cap three rounds); commit and
  push after every step, never main; no mention of the AI vendor anywhere (the concierge is Tilly).
- 30 Nov (orchestrator note during the session): the founder renamed the app to **Plansy**. Write Plansy in
  anything a user sees (screens, notifications, templates, page titles, READMEs); keep code names
  (`@tonightly/*`, `tonightly_*`, `TONIGHTLY_*`, database names) until a separate rename pass after this
  wave merges. The concierge is still Tilly.

## 30 Nov 2026: B13 mobile hub: Tonight, Explore, map, place and event pages (on `oracle/tonightly-m-hub`)

### Status

**Done on the branch, pending the Mac device check and merge.** Three Opus review rounds (the cap), two
reviewers each (correctness and privacy; design, accessibility and the prototype), plus a verification
pass. Round 1: 2 blockers, 15 majors; round 2: 0 blockers, 10 majors; round 3: 1 blocker, 4 majors. All
fixed and tested; the verification pass found one major left (map cards cut off when they carry
warnings), fixed and checked on screenshots at 360 × 640 and 393 × 852. None open. Not yet run on a
simulator or phone: that needs the Mac (see "What is left").

### Done

- **Screens 8 and 10 to 19** (`docs/product/11`) in `apps/mobile/src/features/{tonight,explore,place,event}/`,
  on the UI kit, from the prototype's "tonight" and "detail" flows: Tonight (area, Ask bar and Tilly chips
  into B15's Ask, your live plan first, Events tonight, Right now, New this week, For you and Seen tabs);
  Explore (search as you type, category chips, filters sheet, list or map, a row per feed); feed screens
  for all twelve B25 feeds and Right Now; the place page (ratings by source, freshness and sources, open
  now, allergy notice, Directions, Save, Book, Pitch to a plan, Overview, Menu with "my allergies", Takes
  with network and public views, Events, Report a problem); the event page (date, trust label, source
  and checked time, tickets from the organiser, Plan this or Pitch, Takes, Report a problem).
- **Every card shows its source and when it was checked**, and every B25 flag in words. Right Now says
  "No live space info yet" on each card. Details and rules: `apps/mobile/src/features/explore/README.md`.
- **API**: every call through `packages/contracts`, except the routes contracts don't have yet (B25 feeds
  and search, B30 ratings and Takes, a proposed menu route), called with the same session rules; when the
  API hasn't mounted one, the screens fall back to the contract routes or say plainly what is coming.
- **Location asked in context** with B12's `ConsentCard` (C-LOC v1 words), recorded before the phone's
  pop-up; "Not now" offers areas and never shows the pop-up (B12's request done).
- **Opening soon "Notify me" creates a save** (B24's request, via B12).
- **Low-data mode** reads `tonightly.settings.low-data` (B17 writes it): icon tiles, no hero art.
- **Tests**: 67 B13 tests (pure helpers, data layer and fallbacks, contract drift against B30's routes and
  B25's feed names, menu safety, location consent order, sign-out clearing search, screens on a fake API
  built from `packages/fixtures`); the whole mobile app: 139 tests, lint and types pass.
- **Screenshots**, phone size, light and dark: `apps/mobile/src/features/explore/dev/shots/`.
- **Smoothness** (web build, 360 x 640, CPU slowed 4x and 6x, a stand-in for a low-end Android phone):
  Tonight and feed lists 59-60 fps (p95 frame 17 ms), carousels 48-51 fps.
- **Maestro F-2 and F-3** with the real screen ids: `apps/mobile/src/features/explore/e2e/` (B33 to move).
- Own database `tonightly_mobile_hub` (built with `apps/api/scripts/test-db.sh` plus the fixtures); the
  shared stack was never reset. Preview on 127.0.0.1:5181 only; stopped at the end.

### Requests to other workstreams (one line each)

- B09: add B25's `GET /feeds/:feed` and `GET /search` to packages/contracts and mount them, with the query names in `apps/mobile/src/features/explore/hub/routes.ts` (B25 asked for the routes).
- B09: add `GET /places/:placeId/menu` (shape `MenuResponse` in hub/routes.ts), with an optional `planId` that returns "safe for the group" per dish without saying whose limit.
- B09: mount B30's Takes routes (B30 request 1); the place page's ratings and Takes tab use them.
- B09: add the place's top tags (slug and label) to `getPlace`, for the tag chips on the place page.
- B09: add `lastChecked` and `source` to place cards from `GET /places` (B18 asked too), so basic lists stop saying "Not checked yet".
- B09: a place's outside ratings by source (`place_ratings_external`, attributed, switch per market) for the third ratings tile.
- B30: add `place` and `event` to `ReportTargetType` with listing reasons (wrong details, closed for good, listed twice, unsafe, offensive or fake); the app already sends them and says "reports open soon" until then.
- B25: add `lat` and `lng` to event cards (events can't go on the map today); the source label still says "Tonightly checks" (the app shows Plansy).
- B12: add `app/feed/[feed].tsx` as a re-export of a `FeedRoute` from features/explore, so feeds stack over any tab (today `/explore?feed=`), and map it in `screenFor` to "feed" / "right_now".
- B12: move `@tonightly/geo` from devDependencies to dependencies (the map and the area picker use it at run time).
- B12: `app.json` still names the app Tonightly (rename pass).
- B14: "Plan this" opens `/plans?placeId=<id>` or `/plans?eventId=<id>`: start a new plan with it pitched.
- B15: `/ask?q=<text>` runs the question (Tilly chips); `/ask?voice=1` opens with the microphone.
- B17: Settings writes `tonightly.settings.low-data` ("1" or "0"); a Take composer route that takes `?placeId=` or `?eventId=` so "Review" on a place page can open it.
- B33: replace `tests/e2e/mobile/flows/f02-home-and-ask.yaml` and `f03-place-page.yaml` with the files in `apps/mobile/src/features/explore/e2e/`.
- B10: add icons lightning, confetti, tag, phone, globe, flag, arrow-up-right, calendar-check, hand-pointing; a footer slot on `EventCard` (for the source line); the web focus outline in `TextField` (B12 asked).
- B37 and B12: the consent words say "Tonightly"; Plansy needs new wording versions (c-loc-2 and the rest), never an edit under the old version.
- B36: set `EXPO_PUBLIC_WEB_URL` per build profile, so shared place and event links point at the web pages.
- B11 (founder's cost call): host the Kenya tile file so the map can swap to MapLibre with B11's style.
- B09: a deal route (`GET /deals/:id`, or the offer on `getPlace`), so a tapped offer doesn't travel in the link.
- B09: vote counts and my own vote in `listPlans`, so Tonight's plan card can say "3 of 5 voted. You haven't yet."
- B25: a closing time on Right Now cards ("open until 11pm"); `lat`/`lng` on event cards; deals in This weekend only on the days they run; stale offers out of Deals.
- B32: an `outbound_link_tapped` kind for WhatsApp (counted as `phone_call` today).
- B12: `messageFor` says "We can't reach Tonightly" (B13 shows it as Plansy); on `ConsentCard`, "Allow while using the app" wraps and sits left while "Not now" is centred.
- B10: let `Badge` shrink and wrap inside a card; a sticky footer slot on `Sheet`; half stars in `Stars`; a pressable `TakeCard` with a target line; `Freshness` saying "may be out of date" in words, not only amber.

### Choices made without asking (please check)

1. **Feed screens open inside the Explore tab** (`/explore?feed=...`) until B12 adds a feed route.
2. **Basic fallbacks** when B25's routes aren't mounted, labelled "Sorted by distance and time for now";
   feeds with no honest basic version (New this week, Opening soon, Deals, Trending, Collections, Seen)
   say they are coming instead of showing a look-alike.
3. **The map is drawn**, not tiled: B11's launch areas (CC BY ward shapes, credited) and pins; labels that
   would overlap become dots. No tile server exists and none was bought.
4. **Freshness turns amber** after 30 days for places, 2 days for events (B25's re-check rule) and 7 for deals.
5. **Booking from a place page** shows the venue's own WhatsApp, phone or website (Plansy takes no fee);
   "Plan this with friends" leads to Tilly booking inside a plan (B29).
6. **Signed out, only areas** are offered for location (a consent can't be recorded without an account).
7. **Area chips are sent as words** in the search (B25 reads area names) until there is a `listAreas` route.
8. **Founder decisions applied**: #6 signed-out visitors see 18+ places with an "18+" flag (as B25 returns
   them); #8 Right Now shows places with unknown hours after known-open ones, flagged "Hours not checked
   yet"; #10 the menu never calls a dish safe unless the venue confirmed its allergens.

### Review rounds

- **Round 1** (2 blockers, 15 majors): location could be read or prompted without a recorded C-LOC yes
  (an area picked, or after a no); the menu called dishes safe for allergies a venue can't confirm and
  read "nuts" as tree nuts only. Majors: basic search silently ignored filters; closed places and moved
  events had no status in basic lists; "Open now" on closed places; menu filtered on an empty allergy list
  while loading; collections and Takes without proof lines; row labels hid the date and proof from screen
  readers; Opening soon without its date; safety badges cut off on the art; proof on two lines; ratings
  not spoken; filters' apply button buried; "Nut-free" meant peanuts only; report sheet said "can't send"
  after typing; Right Now didn't say open now.
- **Round 2** (0 blockers, 10 majors): a dish listing a word the app can't read could be "safe"; the
  Events chip showed nothing in basic mode; a place category mixed in events; an old area's list stayed
  under a new chip; a consent withdrawal didn't take effect until the screen remounted; sources cut to
  stubs; long safety badges clipped; deal end dates lost; a tapped deal didn't show the offer; low-data
  tiles dropped trust labels.
- **Round 3** (1 blocker, 4 majors): search results not tied to the signed-in person (the next person on
  the phone could see the last one's allergy flags); badges beyond the first few dropped silently (could
  be a warning); map cards under the tab bar; no way to start a new plan when one was live.
- **Verification pass**: all round-3 items fixed except the map with warning cards, then fixed by letting
  the map give way to the card strip.

### Merge review (server orchestrator, 30 Nov)

Independent review of the whole diff: 0 blockers, 2 majors, both fixed in `8c0f976`. (1) The menu
showed a dish listing an allergen outside the nine a venue can confirm (say "mustard") as "not
confirmed" to someone allergic to it, and the notice counted it as 0 dishes containing it; it now says
"Contains". "Coeliac" now reads as gluten. (2) The place-page test skipped its allergy checks whenever
the notice didn't show (the fake refused the allergy save), so it tested nothing; it now records C-SEN,
saves the allergy and must find the notice. Also: a failed allergy load now says so on the place page
and the menu, and the location test now proves the consent is sent before the phone is asked. Scope
clean (own folders plus STATUS.md), no AI vendor named. Lint, types and 142 mobile tests pass. Merges
cleanly with `main`; with `m-plan` and `m-ask` only STATUS.md conflicts (keep both sections).
Minors left: Takes, plans and the friends line are keyed on signed-in or not rather than the account;
times use Nairobi's offset for any time zone; a 404 "No such endpoint" is remembered for the whole
session; `hub/routes.ts` imports types from `apps/api` and `packages/ranking` by relative path until
B09 moves them into contracts; a website without `https://` won't open from the Book sheet.

### Open minors (none blocks use)

- Map: labels only for pins that don't overlap; events have no map position yet (B25); at 360 × 640 the map
  is small when the cards carry several warnings.
- "Report a problem" treats any 400 answer as "reports open soon" (B30's validation message can't be told
  apart yet).
- The offer card on a place page reads from the link (no deal route); it is off on the web build.
- Feed screens live inside the Explore tab until B12 adds a feed route; the back gesture from a feed opened
  on Tonight is not yet checked on a device.
- Collections open as a feed of places (`occasion`), not a list page; the Collections feed with
  `collectionId` depends on B25 routes.

### What is left

- **Mac device check**: iOS simulator and an Android emulator (and a low-end Android phone if possible):
  scrolling, VoiceOver and TalkBack on cards and the map, the location pop-up after a yes, Maestro F-2 and
  F-3 once B33 moves them into `tests/e2e/mobile/`.
- **Routes from other workstreams** (requests above): B25 feeds and search in contracts and mounted; B30
  Takes mounted and place/event reports; B09 menu, deal, tags, outside ratings. The screens already fall
  back honestly without them.
- Merge: no migrations and no lockfile change; only `apps/mobile/src/features/{tonight,explore,place,event}/`
  and STATUS.md.

### Founder said

- 30 Nov (B13 session, work order as written): carry out B13 fully on `oracle/tonightly-m-hub`; own folders
  only, requests in STATUS.md; UI kit, packages/contracts and packages/fixtures; own test database, never
  reset the shared stack; port 5181 only; screenshots at phone size, light and dark, against the
  prototype; Opus reviews until clean (cap three); commit and push after every step; no mention of the AI
  vendor anywhere (the concierge is Tilly).
- 30 Nov (relayed by the orchestrator): the app is renamed **Plansy**. Write Plansy in everything a user
  sees; keep code names (`@tonightly/*`, database names, env vars) until the rename pass. Tilly stays.

## 30 Nov 2026: B15 Ask and Tilly chat on the phone (done on the fixture Tilly; waits for B28's routes and the Mac device check; on `oracle/tonightly-m-ask`)

### Done

- `apps/mobile/src/features/ask/` (route `/ask`, B12's `app/ask.tsx` unchanged): the Ask bar's results
  page and Tilly chat in one screen, from prototype screens "Ask results" and "Tilly chat". How it
  works, the proposed routes and run steps: `apps/mobile/src/features/ask/README.md`.
- **Ask with streaming:** what Tilly understood (chips), our records at once, a "Searching the web…"
  row, then live finds; one pick card, then rows; Verified, Found or Unconfirmed on every card, a live
  find never Verified (checked on the phone too) and linked to its source; "Left out 17 places that
  don't serve halal"; "Wrong or missing? Tell us"; "Start a plan with these 3".
- **Tilly chat:** follow-up chips ("Cheaper", "Tomorrow instead", "In Westlands", "Something else") or
  typing; cards with buttons; `/ask?chat=1` opens with starters ("Plan Friday with my crew"). Stated
  limits (diet, no alcohol, budget, party size) carry into follow-ups. A booking Ask never books; it
  points at Plan this and the tap (plan/03 G2). Off-topic, unsafe, vague, rate-limited, budget-breaker
  and "Tilly is down" each get their fixed line.
- **Voice:** C-MIC v1 word for word (with Plansy), asked at the first voice Ask only, equal buttons,
  our ask before the phone's pop-up, "Type instead" never triggers it; recorded with ID and version
  when signed in. Hold to talk up to 60 s, or tap to start and tap to send; screen readers start and
  send with "activate". The microphone is always released when the sheet closes.
- **Posters, links and forwarded invites:** B31's real routes (`startPosterUpload` → PUT →
  `createSubmission` → `confirmSubmission`); check the name, day, time and venue; "I made this, or it's
  public" required; organisers get C-POS v1 with equal choices; others the C-POS thank-you.
- **Caps (founder decision 18):** 5 live web searches a day ("4 of 5 live web searches left today"),
  20 Asks a day, per account (per device signed out), reset at midnight in Nairobi; the honest notes
  from B04 when a cap or the budget breaker stops a live search.
- **B28 not built yet:** coded against B04's shapes (`model/contract.ts` mirrors `FinderAnswer`) with a
  **fixture Tilly** that runs B04's finder rules on the phone over a slim copy of `packages/fixtures`
  (297 places, 150 events, 8 posters). It switches to the live routes once `packages/contracts` has
  `askStream`; a release build never shows made-up places unless `EXPO_PUBLIC_TILLY=fixture` is set.
- **Tests:** 55 Ask tests (parser, finder rules and guardrails G1/G3/G4/G8, caps and midnight reset,
  stream reader, reducer, posters live and fixture, consent words against `docs/legal/07`, screens);
  the app's 127 tests, lint and types pass.
- **Screenshots and browser walk:** 19 screens each in light and dark at 393 × 852 against the
  prototype, `apps/mobile/src/features/ask/dev/shots/`; `dev/walk.mjs` runs flow F-6's steps on Expo web
  (11 of 11 checks, no console errors, both themes) on the preview server on port 5183 with its own
  database `tonightly_b15_test` (dropped at the end; preview server stopped). The shared stack was never reset.
- **Flow F-6 for phones:** `apps/mobile/src/features/ask/maestro/f06-ask-and-chat.yaml` (not run: needs
  the Mac and the requests below).
- **Reviews:** three Opus rounds (the cap). Round 1: no blocker, 10 majors (overlapping) fixed: stuck
  turns, posters going to the fixture, C-MIC asked twice with `voice=1`, TalkBack, a hold-to-talk race,
  keyboard in sheets. Round 2: no blocker, 3 majors fixed: microphone left on after closing, keyboard
  space in the wrong place, an edited question jumping to the bottom. Round 3: no blocker, 1 major
  fixed with a test (allergy "not confirmed" and "not checked" lines hidden in chat rows); its fix is
  tested but not re-reviewed.
- **Merge review (server orchestrator, 30 Nov):** no blocker, 3 majors, 7 minors. Fixed in `b423978`
  with tests: (1) the fixture showed unchecked web finds for a diet Ask ("Halal" with a tick on an
  Unconfirmed place; B04 drops them), now dropped and web finds' why lines carry no tick; (2) an answer
  built the B04 way (`requestId`, no `notes` or `followUps`) was dropped, so every turn would end "Tilly
  stopped before answering" once B28 is live; now accepted; (3) round 3's LOW_QUALITY recording is
  AMR-NB `.3gp` on Android but was sent as `audio/mp4`; now mono AAC `.m4a`, typed from the file.
  Minors fixed: closing the voice sheet while a note finishes no longer sends it; a broken quota is
  ignored; the close-while-starting test now closes while starting (debug logs gone); the release-build
  Tilly choice is tested. Left (minor): signed in, if saving C-MIC to the API fails the microphone is
  still used that visit and C-MIC is asked again next visit; `world.json` still ships in the bundle
  (B36 request); the live client hard-codes its paths while switching on the name `askStream`; a 429
  from `POST /ask` reads "That didn't work on our side"; web poster object URLs are not revoked. 55 Ask
  tests, the app's 127 tests, lint and types pass. Ready to merge.

### Choices made without asking (please check)

1. **One screen for Ask results and Tilly chat:** the first Ask reads as the prototype's results page;
   a follow-up turns it into the chat. The prototype's sticky "Start a plan with these 3" sits under
   the cards instead, so the bottom bar can hold the follow-up chips, the field and the microphone.
2. **Voice shows what Tilly heard as your question** (no confirm step before the search); tap the
   question to edit it and ask again.
3. **After "Type instead", tapping the microphone again shows C-MIC again** (the person asked for voice);
   it is never shown unprompted.
4. **Posters are photos only (JPEG, PNG, WebP, 5 MB)**, B31's limits; other files get "We can't read
   that kind of photo yet".
5. **"Tell me if one shows up"** (alerts, V1) is not offered on "no results": nothing would send it yet.

### Requests to other workstreams (one line each)

- B28: build `askStream` (POST /ask, newline-delimited events), `startVoiceUpload`, `askFeedback`, `askQuota` as in the B15 README; keep B04's `why` and `intro` built from record fields; add `category`, `subtitle`, `venueName`, `searched`, `leftOut`, `followUps`.
- B28: send the `run` event before the voice upload ends (or say how long uploads may take), so the phone's 25-second limit can tell an upload from a stall.
- B09: add those routes to `packages/contracts` (the app switches from the fixture on `askStream`).
- Integrator: add `expo-audio`, `expo-image-picker` and `expo-file-system` to `apps/mobile/package.json` (loaded as optional modules today; voice and photo picking are off on phones until then).
- B36: microphone and photo-library purpose texts in `app.json` (C-MIC words), no camera; drop `src/features/ask/fixture/world.json` from release builds once B28 is live.
- B12: let `tonightly://ask` and `tonightly://ask?chat=1` through `src/shell/links.ts` (flow F-6 opens them).
- B12: `forgetAccount` should also clear `tonightly.ask.caps.<id>` and `tonightly.ask.mic.<id>`; widen `ConsentWords.id` to include C-MIC (the Ask casts it today).
- B12: `Screen` on Android uses no keyboard avoidance; check on a device that the composer stays above the keyboard (edge-to-edge in RN 0.88), else use `behavior="padding"`.
- B12 / rename pass: `messageFor` in `src/shell/api.ts` and the consent words in `src/shell/consents.ts` still say "Tonightly" on screen; `app.json` name too.
- B10: the kit `Sheet` needs keyboard handling, `keyboardShouldPersistTaps="handled"` and bottom safe-area padding; icons for image, send and stop.
- B13: wire Tonight's Ask bar microphone to `/ask?voice=1` and the chips to `/ask?q=...`.
- B14: read `/plans?from=ask&startWith=place:<id>,event:<id>` and open New plan with those pitched.
- B17: withdrawing the microphone consent in Settings should clear `tonightly.ask.mic.<id>` on the phone.
- B31 / B37: `ConfirmSubmissionBody` has no wording-version field, so C-POS v1 is not stored with its version (docs/legal/07 rule 8).
- B37: update docs/legal/07 to the name Plansy (the app shows Plansy in C-MIC and C-POS; a test maps the old name).
- B33: point `tests/e2e/mobile/flows/f06-concierge-chat.yaml` at B15's flow (or replace it); its appId should be `app.tonightly.dev`.
- B04 / B28: the rate-limit line "finder requests ... the feeds" reads like jargon; consider "You've used today's 20 Asks. Come back tomorrow, or browse what's on tonight." (the app copies B04 today).

### Founder said

- 30 Nov (B15 session): carry out B15 fully on `oracle/tonightly-m-ask`: own only `apps/mobile/src/features/ask/`, one-line requests in STATUS.md for anything else; B28 not built, so code against B04's shapes and `packages/contracts` with a mock; free live searches 5 a day (decision 18); UI kit for every component, contracts for every call, fixtures for data; own test database, never reset the shared stack; servers on port 5183 only, stop only own PIDs; no real keys, sign up for and buy nothing; screenshots at phone size, light and dark, against the prototype; Opus reviews until clean (cap three); commit and push after every step, never main; no mention of the AI vendor (the concierge is Tilly).
- 30 Nov (orchestrator note): the founder renamed the app to **Plansy**. Everything a user sees says Plansy; code names (`@tonightly/*`, `tonightly_*`, `TONIGHTLY_*`, database names) stay until a separate rename pass; the concierge is still Tilly.

### Status

**Done**, on the fixture Tilly. Left: B28's routes (then the app switches to live Tilly), the three
dependencies for voice and photos on phones, and the Mac device check (iOS and Android simulators,
Maestro F-6, keyboard on Android, VoiceOver and TalkBack).

## 30 Nov 2026: B17 mobile Takes, Seen, profile, Activity, settings and privacy (on `oracle/tonightly-m-me`)

### Status

**Done on the branch, waiting for the routes and route files other workstreams own (requests below),
the Mac device check and merge.** Three Opus review rounds (the cap): round 3 found no blocker; its
2 majors and 8 minors are fixed with tests and not re-reviewed. Hand-over: `apps/mobile/src/features/me/README.md`. The app's
user-facing name is now Plansy (founder, 30 Nov); code names stay `@tonightly/*`.

### Done

- **Takes:** composer (half-step stars, tags and your own, four details by venue type, prompts, up to
  6 photos re-drawn on the phone so location data never leaves it, voice note by hold or tap with the
  transcript above Tilly's tidied draft and her stars offered but never applied, "I'm here now" Visited
  check, safety-report mark, edit); a Take with reactions (friends-only ones for mutual follows), the
  venue's reply, comments where only the author replies, votes, report, delete, comments off; Takes on a
  place with People you follow / Everyone.
- **Seen** (under Me, founder decision): friends' Takes and shared visits, "people with your taste" when
  you follow nobody.
- **Me:** profile, numbers, Takes / Spots / Lists / About, someone's profile with Follow, Report and
  Block, followers and following, Crews with members and "Start a plan".
- **Activity:** notifications by day with unread dots and Mark all read; moderation notices with one
  appeal (an upheld one says we kept the decision, founder decision 31).
- **Settings and privacy:** name and profile (also "correct my details"), interests, notifications per
  type and quiet hours, language, low-data mode, who sees what, permissions with one-tap withdrawal
  (docs/legal/07 rule 7), allergies diet and faith (edit, delete all), blocked people, signed-in phones,
  download my data, delete my account, sign out.
- **Consents at first use** (founder decision): C-MIC at the first voice note, C-LOC at the first Visited
  check, each its own card with equal Yes and No, our ask before the phone's pop-up.
- **Tests:** 67 new unit and screen tests (mobile now 139), 2 integration tests against the real API on
  own database `tonightly_b17_it` (Takes through the app's client with B30's rules; account deletion
  through B08's nightly job: account gone, Take kept as "Former user" only when asked), contract-drift
  checks against B30's and B24's contracts, consent words against docs/legal/07. Lint and both
  typechecks clean.
- **Screens checked** at 393 × 852, light and dark, 48 each, against `design/prototype` (Seen, profile,
  take, notifs, settings): `walk-b17.mjs` signs up, seeds, visits every screen and deletes the account to
  the end (phone signed out, API answers 401). Preview server on 127.0.0.1:5186 only, own PID, stopped at the end.
- Shared Supabase stack never reset. Own databases: `tonightly_b17` (preview), `tonightly_b17_it` (tests).
- **Review round 1** (two Opus reviewers, one per half): no blocker, 13 majors, 25 minors. All majors
  fixed with tests: a first "yes" to the location ask asked again; with C-MIC already yes the phone's
  own microphone permission was never asked (new phone, reinstall); loads kept the previous key's or
  previous account's data (another Crew's members, another person's Activity) until the new answer;
  lists did not refresh after an edit, post or delete on a screen above them; screen readers heard
  only "Wanjiru's Take, 4 stars" and could not reach the author link; offline errors said Tonightly;
  turning a notification off and on left WhatsApp off for good (B24's rule); the master switch promised
  Activity would keep everything; low-data mode hid photos even on the Take's own page; quick taps on
  quiet hours raced; Interests promised changed suggestions while the picks stay on the phone.
  Minors fixed: double posts and comments, letting go while the recorder starts, voice hidden when
  editing, edit-mode thumbnails, friends-only reactions tappable by others, name lookups repeated and
  failures cached, more than 100 comments, reporting the venue's reply, PlaceTakes retry and paging
  across tabs, "opens soon" grammar, the integration test's database guard, the typed DELETE surviving
  a cancel, errors and the "if no" line inside the Turn on sheet, C-SEN withdrawal against the agreed
  version, failed consent loads, Activity's Mark all read, closed and expired appeals, a failed appeal
  closing its sheet, "Finding me" as a real switch, item names on repeated buttons, Correct my details
  wording, username and first-name edge cases, low-data storage, double taps on Sessions and Blocked.
- **Review round 2** (one Opus reviewer, whole workstream): 1 blocker, 7 majors, 7 minors. Blocker
  fixed with a test: a second tap on a consent card while the first answer was saving recorded both,
  and a Yes then No still showed the phone's pop-up (and could send a location check). Majors fixed:
  B24's "How was it?" link (`/plan/<id>/take`, B12's route) showed Not Found, now it opens the composer
  on the place the Plan chose; the C-SEN tick in Settings said Tonightly; the report screen promised an
  answer nothing sends; offline errors used the kit's "your vote is saved" words; place names could
  stay "A place" until an unrelated re-render; buttons inside list rows were hidden from screen readers;
  letting go of hold-to-talk while the phone's permission was asked left recording on. Minors fixed:
  small photos upscaled, edit thumbnails with no photo address, Activity read state on failure and
  duplicate pages, C-SEN failure path and its [Skip] and "if no" line, the reaction label, docs drift.
- **Review round 3** (one Opus reviewer, the cap): no blocker, 2 majors, 8 minors, all fixed with tests.
  Majors: "Keep my Takes public" on deletion would have published Takes the person kept to friends or
  to themselves (B08 shows "Former user" Takes to everyone), so that person now sees "Make my Takes
  public as Former user" with a plain warning; a voice draft could leave the person's own typed words
  labelled as Tilly's and drop her draft, so her version is now offered beside their words ("Use
  Tilly's version" / "Keep mine"). Minors: what still works after "Not now" on location; failed
  consent loads pause voice and Visited with Try again; removed comments say so; double taps on report,
  appeal, export, permission answers and the food save; Close asks before dropping a written Take;
  Download, Correct, Signed-in phones and Delete now sit under Privacy (as the privacy notice says);
  a Plan notifications row for one-tap withdrawal of C-NOT; signed-out visitors get only the settings
  list; longer waits in the screen tests on a busy machine.
- **Last full run:** 150 mobile unit and screen tests (B17: 78), 5 integration tests on
  `tonightly_b17_it` (B17: 2), lint and both typechecks clean; the walk passes in light and dark
  (48 screens each, account deletion to the end). Final screenshots, 1×:
  `apps/mobile/src/features/me/dev/shots/`.

### Merge review (server orchestrator, privacy)

30 Nov, independent Opus review of the whole branch, privacy and consent first. No blocker. **1 major,
fixed:** voice recordings stayed in the phone's cache after they were sent or dropped, and photo
copies after posting, although C-MIC says "the recording is deleted" and deletion should leave nothing
on the phone; now the recording is deleted once sent, dropped or too short, and photo copies when the
composer closes (app cache folder only; expo-file-system added to `apps/mobile/package.json`).
**Minors fixed:** someone else's Take opened in the editor with their words (B30 refused the save);
Delete my account showed the mild "Keep my Takes public" while the Takes setting was loading or had
failed. Tests for each (they fail without the fixes). **Minors left open:** `package.json` and the lock
file are outside B17's folders (merges cleanly; integrator request above); B17 types B30's contract
by importing `apps/api` source, not `packages/contracts`, so the mobile typecheck now needs the API's
workspace packages built; C-LOC's words name "near me" and fair travel but not the Visited check it is
asked for (B37 wording); no warning before posting a phone number (B30 hides the Take; the author sees
"Hidden while we check it"); the dev Seen stand-in ignores visit privacy and blocks (dev only; B25's
real feed applies them). Consents checked: asked at first use, before the phone's pop-up, exact
version recorded, one-tap withdrawal against the agreed version, nothing reads location or the
microphone before a yes, contacts never read. Checks: lint and both typechecks clean, 154 of 154
mobile tests (B17: 82), 5 of 5 integration tests on own database `tonightly_b17_rev` (dropped after).
Merges cleanly with `main`; with `oracle/tonightly-m-plan` and `oracle/tonightly-m-ask` only
`STATUS.md` conflicts. Verdict: ready to merge.

### Requests to other workstreams (one line each)

- B12: add route files `app/take/[id].tsx` (TakeScreen), `app/take/new.tsx` (NewTakeScreen), `app/takes.tsx` (PlaceTakesScreen), `app/user/[id].tsx` (UserScreen), `app/crews.tsx` (CrewsScreen), `app/people.tsx` (PeopleScreen), `app/settings/[page].tsx` (SettingsScreen), all from `@/src/features/{takes,me,settings}`; B17 then changes `me/nav.ts` only.
- B12: founder decision (location and contacts at first use, on their own screens): take C-LOC and C-CON out of onboarding's Asks step; B17 asks C-LOC at the first Visited check, B13 at Near me, B14 C-CON at the first invite.
- B12: add `take/<id>` to the deep-link allow-list (`links.ts`) and B17's screens to `SCREEN_PATHS` (take/new, profile, saves, crews, activity, settings, privacy).
- B12: `src/shell/dev/walk.mjs` taps `me` › `sign-out`; Sign out is now in Settings (Me › Settings › Sign out), as in the prototype.
- B12: `src/shell/consents.ts` words still say Tonightly; B17 shows them with Plansy (`plansy()`), the rename pass should change them at source with B37.
- B09: mount B30's Takes (`mountTakes`) and B24's five notification routes; until then those parts say "opens soon".
- B09 with B25: `GET /me/seen` (shape `SeenFeed` in `apps/mobile/src/features/me/data/types.ts`) over `ranking.feed(viewer, "friends")`, Takes hydrated with B30's view plus place name and category.
- B09: `POST /me/uploads` (purposes take_photo, take_voice, profile_photo; B20's Upload shape; objects under `<user id>/` in `takes`), and a public or signed read address for Take photos (`EXPO_PUBLIC_TAKES_PHOTO_BASE`).
- B09: blocks: `GET /me/blocks`, `PUT` and `DELETE /users/:id/block` (also removes follows both ways; blocked people never see each other's Takes, plans or profile).
- B28: `POST /takes/drafts` (audio path and seconds → transcript, tidied text, language, suggested stars and tags; row in `take_drafts`; audio deleted on post or after 7 days).
- B37: `GET /me/data-requests`, `POST /me/data-requests/export`, `POST /me/delete` {confirm "DELETE", keepTakes} (ends every session at once, `deleted_at` at most 13 days ahead; `me/dev/standins.ts` is the exact path the integration test proves).
- B30: `VERIFICATION_BADGE` says "Booked with Tonightly"; the app shows its own words by level, rename at source.
- B24: give `take_comment`, `take_comment_reply` and `take_reply` the link `tonightly://take/<take id>` (Activity opens it).
- B13: place and event pages link to `nav.write(...)` and `nav.takes(...)` from `src/features/me/nav.ts`.
- B16: "How was it?" after the night opens `nav.write(target, { planId })`.
- B10: icons gear-six, trash, camera, image, chat-circle, download-simple, share-network, prohibit, flag, user-plus, sign-out, dots-three (nearest kit icons used now); `testID` on Chip; a rating input (B17 drew stars and dots from `Icon`).
- B36 (before any native build): add the `expo-audio` config plugin to `app.json` (it is not added automatically) with the microphone purpose text from C-MIC (iOS NSMicrophoneUsageDescription, Android RECORD_AUDIO), or iOS crashes at the first voice note; also the photo library text for expo-image-picker, `EXPO_PUBLIC_TAKES_PHOTO_BASE` per build profile.
- B33: Maestro F-7 and F-9 on the real ids (README "Checks"; composer `star-4`, `details-toggle`, `dot-Food-5`, `take-text`, `voice`, `ask-microphone-yes`, `add-photos`, `post-take`; profile `me-name`, Spots/Lists/About tabs, `open-seen`, Settings › `settings-privacy`, `settings-data`, `export-ask`, `settings-delete`, `delete-start`, `delete-word`, `delete-confirm`, `account-deleted`).
- B37 (release blocker): docs/legal/07 v1 still says Tonightly while the app shows Plansy under the same versions (`c-loc-1`, `c-con-1`, `c-per-1`, `c-mic-1`); change v1 to Plansy before any release (it is still a draft), or issue 1.1 versions.
- B37 with B25 and B14: C-CON's "turning it off deletes your matches" and C-PER's "deletes your taste profile within 24 hours" are shown in Settings, but nothing deletes them on withdrawal yet (only sensitive_profile and location have effects in B09).
- B37: C-NOT has no Settings line in docs/legal/07 (B17 shows "Plan notifications" with a one-tap withdrawal) and C-MKT's words have placeholders; B17 adds the C-MKT ask once its words are final.
- B37 with B08: a deleted account's kept Takes become public whatever their audience was; decide whether "Former user" Takes keep only the ones already public, or carry the audience over (B17 warns the person meanwhile).
- B10: a radio-style Chip (`role="radio"`, `aria-checked`) for one-of-many choices (who sees what, quiet hours, persona, budget); B17 uses the kit's Chip, announced as selected buttons.
- Integrator: four Expo modules in `apps/mobile/package.json` (expo-audio, expo-image-picker, expo-image-manipulator, SDK 58, free; and expo-file-system, already installed with Expo, added by the merge review to delete recordings from the phone); regenerate the lock file; drop databases `tonightly_b17` and `tonightly_b17_it` after the merge.

### Choices made without asking (please check)

1. B17's extra screens are pages of `/seen` and `/settings` until B12 adds routes (the router is B12's).
2. Seen is the Friends feed only; the prototype's For you and Nearby segments are Tonight and Explore feeds (B13).
3. Stamps and "your year in nights out" are not built: no data or rules exist yet. Me says they come later.
4. Lists are saves in named folders (`saves.folder`); there is no collections route yet. A spot can move to a list but not back out (the API keeps the old folder).
5. Voice notes record by holding or by tapping (start, then stop), so screen-reader users can record too.
6. The badge words come from the verification level in the app (Visited, Booked with Plansy, Verified receipt).
7. Marketing and WhatsApp reminders can only be turned off from Settings; they are turned on where they are asked (C-MKT's wording still has placeholders).
8. Quiet hours are four presets on top of 23:00-09:00; language is English only (Kiswahili "coming soon").
9. Delete my account asks the person to type DELETE; "keep my Takes public as Former user" is off by default.

### What is left (status: done, with these open)

- The routes above (B09, B25, B28, B37) and the route files (B12). Until each lands, its part of the
  screen says "… opens soon" and the rest works; B17 then changes only `me/nav.ts`.
- Maestro F-7 and F-9 (B33) and a simulator or phone run (Mac): VoiceOver and TalkBack, hold-to-talk
  and photo picking on a real phone, `expo-audio` plugin in `app.json` first (B36).
- "Delete account works end to end on staging" waits for B37's route and staging (B34); it is proven
  locally instead, through the app's sign-out and B08's nightly deletion job.
- Release blocker for the integrator: the consent words show Plansy under the v1 versions recorded for
  the Tonightly text (B37 request above).
- Not built (no data or rules yet): Stamps and the year in review; collections beyond save folders;
  the back gesture does not ask before dropping a written Take (Close does).

### Questions for Nilay

1. When someone deletes their account and keeps their Takes as "Former user", should Takes they had
   shared with friends only become public, or be deleted? Recommended: keep only the ones that were
   already public, delete the rest.
2. Stamps and "your year in nights out" are on the prototype's profile but have no rules or data yet.
   Build them in V1 with B25's data, or drop them from the profile for the beta? Recommended: V1.

### Founder said

- 30 Nov (B17 session): carry out B17 fully in its own folders; location and contacts consent at first
  use on their own screens (#31); tabs Tonight, Explore, Plan, Activity, Me with Seen under Me (#32);
  requests for anything outside the folders in STATUS.md; UI kit for every component, contracts for every
  call, fixtures for data; never reset the shared stack, own test database; port 5186 only, stop only own
  PIDs; no real keys, sign up for nothing; screenshots light and dark against the prototype; Opus reviews
  until a round finds no blocker or major (cap three); commit and push after every step, never main; no
  mention of the AI vendor; the concierge is Tilly.
- 30 Nov (orchestrator note): the founder renamed the app to Plansy. Anything a user sees says Plansy;
  code names (`@tonightly/*`, `TONIGHTLY_*`, database names) stay until a separate rename pass. The
  concierge is still Tilly.

## 30 Nov 2026: B28 Tilly go-live (built on fixtures, live steps wait on keys; on `oracle/tonightly-tilly-live`)

### Done

- **The Ask bar answers from our data and, when a key exists, the live web, within budget.** Everything
  sits behind settings and defaults to fixtures or off. With no keys Tilly reads each Ask with rules
  and answers from our own places and events. Nothing was bought, signed up for or called live.
- **Tiers, not models** (decision #33). Tier S, tier L, STT and EMB are set up in `services/agents/src/live/config.ts`.
  - Chat runs on any `/chat/completions` host, STT on any `/audio/transcriptions` host. EMB uses B25's embedder.
  - Planning prices are the open-model ones. After 30 tier L turns a person stays on tier S.
- **Live adapters:**
  - Brave web search.
  - **Our own polite page reader.** Same rules as the discovery fetcher: robots.txt (merged groups, encoded paths), stop at any 401/403/429 or challenge page, never retry another way, honest `PlansyReader/` user agent, a gap between requests to one host, opt-outs and takedowns, public addresses only (checked at connect time, every IPv6 spelling, ports 80/443).
  - Speech to text.
  - A hard spend meter for live runs.
- **Caps and breakers** (plan/03 section 7). These are money rules:
  - Per person, in `usage_counters` (migration `b28_01`): 20 Asks, 5 live web Asks (decision #18), 20 voice notes a day, and **a hard $0.50 a month**. Every paid step books its worst case first (one person at a time) and settles the real cost after, even when it fails.
  - Per company, per service per Nairobi day, in `budget_days` (tier_s, tier_l, stt, search, pages, social). Reservations are kept apart from settled spend. The 70% alert and the trip are each sent once. The trip comes when real spend leaves no room for the next step. Caps come from `app_config` (`budget.company_day_usd` for `budget.stage`, or `tilly.service_day_usd`). Ops switch: `private.b28_budget_force`.
- **Breaker demo:** trip it and you get data-only answers.
  - `pnpm --filter @tonightly/agents demo:breaker`
  - API tests "the breaker demo": tier S tripped means no model call, the Ask is read by rules, our data answers with a plain note. Search tripped means no web.
- **Streaming `POST /ask`** (`apps/api/src/modules/ask/`) in the order B15 reads: run → heard → understood → searching → options → answer.
  - B04's answer, with `runId`, plus `category`, `subtitle`, `venueName`, `searched`, `leftOut` and `followUps`.
  - Follow-up chips are applied in code.
  - Other routes: quota, feedback (missing goes to demand signals, wrong goes to the queue), voice upload links, the Take helper, and Tilly's picks.
- **Who gets what:** members get the above. Web guests get 20 Asks from data. Visitors get 10 a day per device from data, no voice.
- **Hard limits typed into an Ask** (diet, allergies, no alcohol, budget, age) are in the parse and in a rules backstop. A follow-up chip keeps them. Under-18s never get a drinks-led place with no stated age.
- **Takedowns win over caches.** Every answer is checked again before it is sent. Cached pages re-check opt-outs. Place answers are cached for 12 hours.
- **Voice:** the real length is read from the file (M4A sample table, or WAV) before a host is paid. Notes over 61 s, and other formats, are refused. The note is deleted at once, and the sweep catches leftovers within 3 to 4 hours.
- **Suggest agent** (Tilly's picks):
  - Candidates come from B25's search with the Plan's members' limits. The Huddle engine checks and scores them, and they go into the Plan through `addPitch` (pool 12, at most 3 of Tilly's).
  - Reasons are templates. No model is called.
  - The limit is 1 picks run and 2 "More ideas" runs. "More ideas" retires Tilly's unliked picks. A place closed for now is never picked.
- **Take helper:** speech to text, then the draft. G11 checks: no new opinion words, no dropped "not", stars must agree with the quote. It never posts.
- **Submission reader for B31** (`TillySubmissionReader`): text and links, redacted and tool-less. Posters wait for the vision tier.
- **Evaluation at the plan/03 sizes** (`services/agents/eval/suites/`): 1,060 cases in 9 suites plus a cost check, all passing on fixtures.
  - Finder routing and grounding 200 (83 not plain English), hard limits 150 (independent oracle, 30 typed-limit cases), extraction 150, venue replies 300, injection 60, privacy 40, Take helper 60, WhatsApp scope 100.
  - The booking simulation (40) is B29's and is reported as "not run".
  - The weekly live run is `eval/live.run.ts`, with a $5 cap.

### Checks

- `services/agents`: 250 tests pass (the 3 suite tests run all 1,060 cases). Typecheck, lint and build are clean.
- `apps/api`:
  - Ask module: 31 tests on its own database `tonightly_b28`.
  - The whole API suite: 148 tests, 14 files, pass on `tonightly_b28` with migration b28_01.
  - `tsc` and eslint are clean.
- Live path smoke test against a local fake host on port 5185 (stopped after): the run stopped at $0.041 of a $0.05 cap and wrote its report. The report was deleted.
- The shared Supabase stack was not reset. `tonightly_b28` was dropped at the end.

### Reviews

Three rounds, each with three fresh Opus reviewers (money rules, API module, adapters and evals).

- **Round 1:** 4 blockers, about 18 majors. All fixed, with tests.
  - Soft monthly cap.
  - Voice cost.
  - SSRF through IPv6 spellings.
  - Typed limits.
  - Breaker trips and alerts.
  - Pitch rules.
  - Opt-out spelling.
  - and others.
- **Round 2:** 4 blockers, about 8 majors. All fixed, with tests.
  - Billed-but-unusable model answers counted at $0.
  - Takedown lists.
  - Trailing-dot hosts.
  - More typed-limit phrasings.
  - Worst-case estimates.
  - Picks evicting pitches.
  - Phone feedback body.
- **Round 3** (the cap): 4 blockers, 6 majors. **All fixed after the round, with tests, but not reviewed again.**
  - Voice length.
  - URL takedowns.
  - Cached answers after a takedown.
  - Under-18s and drinks venues.
  - Search failure.
  - wa.me links.
  - Robots encoding.
  - Opinion flips.
  - Rule phrasings.
- **Not fixed (minors from round 3):**
  - A Take-draft model timeout is booked at $0 (at most about $0.0005).
  - Estimates assume 4 characters a token (emoji can overrun by fractions of a cent).
  - A reserve that trips does not stamp the 70% alert first.
  - Releasing a forced trip uses the stored cap.
  - If the breaker settle throws, the month settle is skipped (over-count, safe).
  - More bot-check vendors (Incapsula, AWS WAF 202, Sucuri).
  - `::ffff:0:a.b.c.d`.
  - Login walls on another host.
  - A few budget phrasings ("budget ya 2000").
  - A visitor's device count is kept when the IP backstop refuses.
  - `ask_voice_uploads` rows go with a deleted account (see B37).
  - Pausing `tilly_finder` does not stop write-backs.
  - Raw IPs in the in-memory audit.
- **A deeper review is owed.** Caps and breakers are money rules, and round 3's fixes had no fresh round. If the founder approves, run one more Opus review of the money rules, takedowns and the voice path before any key is used.

- **Independent review (Mac integrator, 30 Nov):** one fresh round on the money rules, the stream, voice, takedowns, the reader and round 3's fixes. **0 blockers, 3 majors, 7 minors.** All majors fixed with tests:
  - Voice length could be faked. An M4A whose timing table says 1 s can hold an hour of AAC frames, and a WAV could claim a huge byte rate or a data size of 0. Hosts bill what they decode, and a timeout settled at the tiny estimate. Now M4A counts frames at the AAC core rate (non-AAC refused) and WAV uses the decoder's own rate.
  - "Message the venue" made dead wa.me links from local numbers (0712 ...). Numbers now go to international form, or the card offers walk-in.
  - The new `ask_voice_uploads` table failed pgTAP `001_coverage` (service-only list); added there. All supabase tests and B25's ranking tests (check 14 included) pass.
  - Also fixed (minor): a model reply that is not JSON and has no usage is booked at the worst case, so B47's adapter (which calls it `bad_json`) books it too.
  - Checks: services/agents 253 tests, API Ask module 33 tests on `tonightly_b28_rev` (dropped after), typecheck and lint clean.
  - `runId`: answers already carry `runId` and `requestId`; B15 reads `answer.runId` (and the `run` event's `runId`). A test now covers every answer kind.
  - Minors left open: the visitor day is a UTC day (resets 03:00 Nairobi); the STT estimate ignores a host's minimum billed seconds; B47's adapter retries up to 3 times while the finder books one call (set retries to 0 for finder steps, or book 3 calls, when `openai-compat` is turned on); URL opt-outs match lower-cased paths with unescaped LIKE (only ever over-matches); a settle error in `paidStep` hides the step's own error; the round 3 minors above still stand.
  - No second round needed.

### Waiting on keys (exact steps)

1. **Model host key (founder, by 14 Dec).** On staging set:
   - `TILLY_MODEL_PROVIDER=http`, `TILLY_MODEL_BASE_URL=<host>/v1`, `TILLY_MODEL_API_KEY=<key>`
   - `TILLY_MODEL_SMALL=<tier S>`, `TILLY_MODEL_LARGE=<tier L>`
   - `TILLY_MODEL_PRICES='{"small":{"inputPerM":..,"outputPerM":..},"large":{...}}'`
   - For voice: `TILLY_STT_PROVIDER=compat`, `TILLY_STT_BASE_URL`, `TILLY_STT_API_KEY`, `TILLY_STT_MODEL`, `TILLY_STT_PRICE_PER_MIN`, `TILLY_STT_MIN_SECONDS`.
   - Keep a hard limit on the key at the host.
2. **Weekly live run under $5:**
   - `TILLY_LIVE_EVAL=1 TILLY_EVAL_MAX_USD=5 <the TILLY_MODEL_* settings above> pnpm --filter @tonightly/agents eval:live`
   - It writes `services/agents/eval/reports/<date>-live.md` and fails unless every suite passes, the cap was never hit, and no suite was left out.
   - Re-record the B04 parses if a case fails (services/agents README, "Refreshing fixtures").
3. **Tier bake-off:** run B47's harness (`cloud/tonightly-models`, once merged) per candidate with `TILLY_EVAL_MAX_USD=0.50`, then this live run on the winner.
4. **Brave key (founder, 3 Jan):** `TILLY_SEARCH_PROVIDER=brave TILLY_BRAVE_API_KEY=<key> TILLY_SEARCH_PRICE_PER_CALL=0.005 TILLY_READER=own`. Level 2 runs only with both set.
5. **Staging timings** (level 1 under 3 s, level 2 under 15 s):
   - Time one Ask: `curl -sS -o /dev/null -w '%{time_total}\n' -X POST https://<staging-api>/ask -H 'content-type: application/json' -H 'authorization: Bearer <test member token>' -d '{"mode":"text","conversationId":"t","text":"rooftop bar in Westlands"}'`
   - Then the 95th percentile from the runs:
     ```sql
     select level_used,
            percentile_cont(0.95) within group (order by latency_ms)
       from agent_runs
      where agent = 'finder' and started_at > now() - interval '1 day'
      group by 1;
     ```

### Requests (one line each)

- **B09, `src/app.ts`:** add `mountAsk(app, deps)` from `./modules/ask` after `mountRoutes`.
- **B09, `apps/api/package.json`:** add `"@tonightly/agents": "workspace:*"` and `"@tonightly/ranking": "workspace:*"`; then `modules/ask/agents.ts` becomes one line. The bundle keeps `zod` external, and agents use zod 3.24 while the API uses zod 4: bundle the agents' zod, or move agents to zod 4.
- **B09, `server.ts` and `worker.ts`:** `setSubmissionReader(new TillySubmissionReader(deps))`.
- **B09, worker schedule:** run `sweepVoiceNotes(deps)` hourly.
- **B09:** add the `TILLY_*` and `EMBEDDINGS_*` lines to `.env.example` (`apps/api/src/modules/ask/README.md`).
- **B09:** export `resolveAuth` (or let `mountRoutes` take a table) so `ask/binder.ts` can go; add `src/modules/*/test/**` to the API's vitest include.
- **B09, `packages/contracts`:** move `ask/contract.ts` in as `ask.ts` and spread `askRoutes` into `routes`.
- **B15:** switch to live Tilly.
  - Record voice as M4A on every platform, web included. WebM and Ogg are refused because their length cannot be read before paying. Notes may be up to 2 MB, and `seconds` may be a decimal.
  - Visitors get 10 Asks a day and no live web.
  - Voice refusals arrive as `error` events.
  - The rate-limit wording changed (B15's suggestion).
- **B29:** the venue-reply rules read "No problem, see you at 8" as a no (safe direction, 3 of 300 replies). The 40-venue booking simulation is yours.
- **B21:** show `budget_days` (state, reserved, alerts) and the `b28_budget_force` switch in the console; until then breaker alerts are log warnings ("tilly budget breaker").
- **B24 or ops:** an alert channel for those warnings.
- **B37:** on account deletion, delete the person's `voice-notes/<user id>/` folder: the `ask_voice_uploads` rows go with the account.
- **B47 (merge):**
  - Both branches change `ModelError`: B28 adds `response`, and both add `budget`.
  - Re-enable `openai-compat` in `live/config.ts`.
  - `DEFAULT_PRICES` are now the open-model prices.
- **B22's request 8** (read `whatsapp_agent_events` stream `member`) belongs to the plan manager on the night. Not built here.
- **B31's request 10** (party Plans out of export views): Tilly runs only for `kind = 'plan'`, so no party Plan id reaches `agent_runs`.

### Founder questions

1. Company caps are per service: in the build that is $5 × 6 services, up to $30 a day in all. Is that what you mean, or $5 in total?
2. Signed-out visitors get 10 Asks a day from our data, with no live web and no voice. OK?
3. "More ideas" retires Tilly's own picks that nobody said In to, so the engine's limit of 3 Tilly picks holds. OK?
4. Approve the deeper money-rules review owed above?

## 30 Nov 2026: B38 seed content and ops set-up, tool and data-file parts (done; on `cloud/tonightly-ops`; independent review 30 Nov: clean after fixes, ready to merge)

### Done

- `ops/` created (B38 owns it). Index: `ops/README.md`.
- **Top-500 venue checklist:** column format and check steps (`ops/venues/README.md`); a read-only
  candidate query over our own places (website, phone and hours counted only from Overture, OSM, claims
  and our checks through per-field provenance; no vendor or Google data; read-only transaction);
  quotas by area and category with weekly targets (25 by 17 Jan up to 500 by 28 Feb). The checklist CSV
  is empty until the query runs against the database. `opscheck.py checklist` fills it by quota and
  keeps progress; `progress` reports against the targets and exits 1 when behind.
- **12 curated collections:** definitions and selection rules in `ops/collections/collections.toml`
  (no venue picks). `opscheck.py collections` says which are ready.
- **Recurring events 2027:** 49 rows (12 public holidays; Safari Rally, Magical Kenya Open and AFCON 2027
  with announced dates; 34 fairs, summits, festivals, film and sport series), each with a source link
  and a confidence mark. Checked by web search on 30 Nov 2026 (search summaries, pages not opened); most
  dates are patterns from 2026. `due` and `series` (fields for the console's `series.save`).
- **Sources:** 36 rows with risk tier 1–4, licence class, schedule and switch, matching plan/10 and
  decision #35. The 8 founder's-risk options (plan/10 s11 A–H) are tier 4 and **off**; `validate`
  refuses otherwise. 16 business-event sources (KICC, KAM, KNCCI, KEPSA and AmCham URLs checked by
  search). 30 hashtags (leads only).
- **Instagram business-account list:** format and rules (business handles only, a source link for each
  handle, personal accounts never active); empty list.
- **Partner hotels:** 10 targets from the 29 Nov research, offer record format, one draft offer,
  outreach email, weekly `offers` check.
- **"You're on Plansy, claim it free":** WhatsApp, follow-up, after-YES with booking opt-in, email,
  Instagram, printed card, check-call script, correction and takedown replies (brand v2 voice; no fees,
  decision #37; claim by replying from the listed number, decision #30).
- **Curator handbook:** rules, daily and weekly routine, the console screen by screen (queue keys and
  reject presets from `apps/admin`), what to check, takedowns within 24 hours, weekly note.
- `ops/tools/opscheck.py` (standard library only) with 18 tests; `validate` passes (8 data files, no
  personal data).

### Open

- The checklist itself is empty until the candidate query runs on the database. Pattern and uncertain
  event dates were read from search summaries (only the 3 confirmed rows' pages were opened, in review).
- Not done (curator's or founder's part of B38): the 500 checks, the collections' venue picks, entering
  series in the console, hotel outreach, the 20 WhatsApp opt-ins.
- Asks: B21 bulk import for series and collections, and a places export with check fields; B26 to read
  the source switches and account list; integrator to run the ops tests in CI.
- Founder: confirm the 12 collections; Swahili message versions need a native speaker; the 2027 holiday
  substitutes and Eid dates need the gazette notice.
- Curator, from 1 Feb: run the candidate query, then the checks. Load is about 17 hours a week in
  February (risk in `ops/README.md`).

### Independent review (Mac integrator, 30 Nov)

One round (decision 144). Found 0 blockers, 4 majors, 8 minors. Fixed all 4 majors on this branch:
(1) the candidate query read the places row's website, phone and hours, which can be a vendor's winning
value, and let vendor-only places in; it now counts those fields only from open, venue and our own
values in `place_field_values`, leaves vendor-only places out and runs in a read-only transaction
(checked on a throw-away Postgres with vendor rows); (2) the Instagram list kept personal handles as
`removed` rows in this public repo; personal rows are now never written and `validate` refuses them;
(3) the booking opt-in message did not say requests come from an AI booking assistant; it does now
(doc 07 rule 3); (4) claim messages said groups "use" Plansy and "are already planning" before launch;
reworded. Also fixed one minor: `series` no longer gives a usual month of January for year-only rows.
Confirmed-2027 dates checked on their source pages and match. Seven minors open: the repo is public while
`CLAUDE.md` says private, so outreach status and the checklist will be public once filled; `skip` counts
as done in `progress`; `offers` crashes on a malformed date if `validate` was not run first; the phone
guard catches Kenyan mobiles only, not 020 landlines; `aggregators` (10times) is on without a recorded
robots.txt or terms check; Jamhuri Day's Monday substitute is marked `fixed-by-law` while Boxing Day's
is `uncertain`; nothing checks "Google key or vendor, never both" in `sources.csv`. Tests: 18 pass;
`validate` OK.

## 30 Nov 2026: B20 venue page (done; proposed routes wait for B09; on `oracle/tonightly-venue`)

### Done

- `apps/web/app/(venue)/`: the light venue page, V1 to V8, phone first with a sidebar from 1024 px,
  light and dark. Claim landing and proof (WhatsApp code from the listed number, site link or
  documents), venue terms VT-1 (summary, full text at `/venues/terms`, unticked acceptance), then the
  WhatsApp booking opt-in V-OPT v1 word for word **on its own screen** (docs/legal/07), listing editor
  with a checklist (hours with split days and holidays, "still right", closed for now, contact,
  parking and security, how guests book, booking requests on WhatsApp, photos, about and prices,
  tags), menu upload and reading review with allergens per dish under plan/03 G4, read-only bookings,
  Takes with one reply each (and report), remove-or-correct requests with the 24-hour clock. Members
  who are not on the team are refused everywhere; hosts read only. How it works and the run steps:
  `apps/web/app/(venue)/README.md`.
- **Real API** for sign-in, claims and the opt-in (B22) and Takes and replies (B30). **Local mock**
  (`VENUE_MOCK=1`, local or test only) for the listing editor, photos, menu, bookings and requests,
  because no route exists yet: 17 routes proposed to B09 with their rules in the README (the mock
  applies each rule). With the mock off those parts say "opens soon" and the rest works.
- **Done criteria (plan/04):** Playwright flow F-10 passes end to end on a production build against
  the real API on the own database `tonightly_b20` (about 30 s; 10 checks; no console errors), run
  through a one-port harness on 5184 (`_e2e/harness.ts`). The opt-in writes `venue_messaging_optins`
  with `how = claim_flow` and evidence (checked in the database); `venue_claims` verified with VT-1;
  an edit publishes at once and resets the freshness date (mock today; the exact rule for B09 is in the
  README: `place_field_values` from source `venue`, recompute, `last_verified = now()`, audit).
- Tests: 61 unit tests in `_tests/` (hours, rules, G4 menu rules, checklist, caller, mock access,
  freshness, uploads, contract drift against B22's and B30's real schemas). The web app's own 74
  tests, lint and types still pass. Screenshots: `apps/web/app/(venue)/_e2e/shots/` (phone light and
  dark, two desktop).
- Review round 1 (three Opus reviewers): no blocker; majors fixed with tests: G4 holes (rename,
  re-reading), "contains" ticks dropped on unchecked dishes, no link to the full terms, untrue "we'll
  text you", an endless wait on a claimed venue, documents dead-ending with uploads off, irreversible
  reply take-down, unsaved menu lost on a tab, a reading poll that came back after Cancel, the takedown
  form hidden, a 401 that signed staff out with a valid refresh token.
- Review round 2 (three fresh Opus reviewers; **the last round allowed for B20**, plan/04): no
  blocker; 6 majors fixed with tests: a new reading dropped saved dishes and their locked risks (now
  kept and flagged; each dish matched once so ids never repeat; locks kept by name across saves), wrong
  advice for a misread risk (now a "dish allergen info is wrong" request), rejected claimants pointed at
  documents, a correct sender told to resend on a claimed venue, unsaved listing edits lost, an untrue
  sign-in privacy line. Round 2's fixes are tested (unit tests and F-10 again) but not re-reviewed.

### Working defaults (DECISIONS-WAITING.md, until Nilay decides)

- #12 and #23: the opt-in wording is V-OPT v1 as drafted; WhatsApp stays on B22's local fake until
  Meta set-up. #26: VT-1 is the advocate's draft, shown with its bracketed placeholders on
  `/venues/terms`. B22 founder question 1 (first claim by the listed WhatsApp is automatic): built as
  B22 has it.

### Requests to other workstreams (one line each; full list in the README)

1. **B09:** build the 17 proposed routes (`_lib/routes.ts`, `pending`); move B22's and B30's contracts into `packages/contracts`; let `createClient` take a route table.
2. **B18:** expose `getToken` on the consumer session context (so the venue page can share one sign-in).
3. **B18 (`apps/web/vitest.config.ts`):** add `"app/[(]venue[)]/**/*.test.ts"` to `include`.
4. **B18 (place page):** "Is this your venue? Claim it free" to `/venues/claim/<placeId>` on unclaimed places; "Manage this venue" for its staff.
5. **B18 (`next.config.ts`):** Storage origin in `connect-src` and `img-src` once uploads go to Storage.
6. **B10:** select, text area, checkbox and file picker; the prototype's venue icons; a whole-day countdown wording.
7. **B08:** `menu_items.may_contain_from_menu` (G4 locks); `takedown_requests.place_id` and `requested_by`; `route` and `created_at` in `venue_bookings`; parking and security note columns; `hours.special`; a retention rule for claim documents.
8. **B22:** store the opt-in wording version (V-OPT-1); add `codeReceivedAt` or `needsReview` to `VenueClaim`.
9. **B21:** claims from this page in the claims queue; act on `takedown_requests` from channel `venue_page` (including "unclaim" and "dish allergen info is wrong").
10. **B26 or B28:** the menu reader (may-contain only, never allergens).
11. **B21 or B24:** tell a claimant when staff decide a link or document claim.
12. **B33:** the F-10 stub can call `_e2e/f10.mjs`.
13. **B37:** the approved VT-1 replaces the draft on `/venues/terms` (regenerate with `_e2e/gen-terms.py`).
14. **Integrator:** drop the database `tonightly_b20` on the server after the merge.

### Minors left open

- Arrow keys do not move between the custom radio cards, and Up/Down do nothing in the desktop
  sidebar (the kit's TabBar answers Left/Right only).
- Tag labels come from slugs ("M pesa accepted"); real labels wait for B09.
- A reload in the middle of the claim's method or terms step forgets the choices.
- The 401 retry reads the current token, not the one the failed call sent (an extra refresh in a race).
- No unit tests for `_lib/session.tsx` (covered by F-10 sign-in only).
- The claim tracker is hidden on phones (desktop only).
- F-10 failed once in five production runs, in the screenshot phase, right after a harness restart; it
  did not repeat.

### Founder said

- 30 Nov (B20 session): carry out B20 fully in `apps/web/app/(venue)/` only; B22 gives the claim and
  WhatsApp opt-in endpoints and B05's site claim forms feed the same queue; requests for anything
  outside in STATUS.md; the UI kit for every component, `packages/contracts` for every API call,
  `packages/fixtures` for data; never reset the shared database, build an own one as
  `apps/api/scripts/test-db.sh` does; port 5184 only, stop only own PIDs; no real keys, sign up for
  nothing; check every screen at phone size, light and dark, against the prototype; Opus reviews until
  a round finds no blocker or major; commit and push after every step, never main; no mention of the
  AI vendor anywhere; use the Recommended answers in DECISIONS-WAITING.md as working defaults.

### Status

**Done, within the review cap.** Everything B20 can build without B09's routes is built, tested
(unit, F-10 in a browser, screenshots) and reviewed twice (the cap; round 2's fixes tested, not
re-reviewed). Left: B09's 17 routes (then delete `_mock/` and flip the routes to `live`), the
requests above, and the founder's decisions on the opt-in and terms wording.

## 30 Nov 2026: B30 Takes, trust and moderation (on `oracle/tonightly-takes`)

### Done

- `services/trust` (new package `@tonightly/trust`, pure TypeScript): criteria by venue type, limits,
  weights, trust score v0, fake-review patterns v0, phone-number and offer checks, moderation
  categories and due times, custom-tag cleaning, the location check. 59 tests (4 run over the
  `packages/fixtures` world's Takes).
- `apps/api/src/modules/takes`: 29 routes in a contract written in B09's shape (`contract.ts`), mounted
  by a binder with B09's rules (`binder.ts`). Takes (create, edit, delete, read, lists, ratings,
  criteria, tags, location checks), reactions, comments and votes, venue replies, reports, the
  moderation queue and decisions, notices and one appeal, custom tags, the nightly trust sweep.
  How each rule works: `apps/api/src/modules/takes/README.md`.
- Migration `20261202150000_b30_01_takes_trust.sql` (renamed on merge from 20261202100000 so it sorts after B22): location-check
  results (no position), comment votes, custom-tag uses, moderation notices, per-Take device and
  network hashes, report category and due times, `place_stats` kept by trigger from any write path,
  notices from a trigger on `moderation_actions` (so the admin console's decisions tell authors too).
- Tests on the module's own database `tonightly_b30` (the shared one untouched): 83 API tests, 52 new
  pgTAP checks (all 1,909 pass), B09's 104 API tests still pass with the migration. Lint and types clean.
- Review round 1 (Opus): 1 blocker, 11 majors, 13 minors. All fixed except the minors listed under
  "What is left". Blocker: one decision closed every report on an item and a dismissal could bring a
  phone number back live. Majors: legal reports decidable by changing the category; reports on deleted
  items stuck; suspended people could not appeal; overturning an old appeal undid a later removal;
  the 48-hour reply window reopened by delete and repost; removed Takes deletable (erasing the fraud
  record); the stored weight let anyone work out a person's trust score; the staff member who judged
  an appeal visible to the author; console decisions' appeals not reaching their report; the booking
  badge too easy (maybe members, late joiners, future slots, no seat cap); staff seeing friends-only
  Takes on app routes. Each has a test.
- Review round 2 (Opus): 1 blocker, 4 majors, 10 minors. Blocker: a restore or an overturned appeal
  could publish a phone number nobody had ruled on. Majors: the booking badge for people who said "in"
  only after the night; dismissing a deleted item closed legal and safety reports; a hide closed the
  case (nothing left in the queue, and the author could delete the Take to escape); suspended people
  can appeal only while their last access token lasts (needs B09, request 11). Minors fixed: event
  location checks only inside the event's window, no visit date in the evidence, staff past privacy in
  the Friends row, a misleading notice, console appeals settling the wrong notice, the rating stored
  at one decimal, masked phone numbers (spaced digits, o/l/I), a clear 400 for replies on event Takes,
  moderators deciding their own reports, the 7-day retention test. All with tests.
- Review round 3 (Opus, the cap): no blocker, 2 majors, 9 minors. Majors: dismissing the report behind
  a moderator's hide left the Take hidden for good; removed comments and venue replies dropped out of
  the trust record once deleted (decisions now keep the author). Minors fixed: a removal supersedes an
  earlier hide's appeal; a restore that cannot publish tells the author; reporters cannot judge the
  appeal; a hide counts as the first look; lifting a suspension restores trust at once; no hide on a
  removed Take; item-gone dismissals no longer count against reporters; the test name. One minor is
  for B21 (request 13). The reviewer briefly pointed B09's own test run at `tonightly_api_test` (B09's
  rebuilt-per-run test database, not the shared one) and stopped it.
- Verification pass on the round-3 fixes (Opus): 4 majors, 3 minors, all fixed with tests. A console
  hide no longer comes undone when another report is dismissed or a number is edited out (one shared
  "held by a moderator" rule, `private.b30_held`); a removal also closes the superseded hide's appeal on
  its reports; decisions (staff ID, internal reason) no longer reach the person's data export, and
  notices no longer store who judged; an upheld automatic hide gets no second appeal; a comment cannot
  be deleted while a removed reply hangs under it; a flaky custom-tag test fixed.
- Second verification pass (Opus): 2 majors, fixed with tests: the hold rule read `reports.updated_at`,
  so any later write to an old report (a reporter deleting their account) turned a hold back on; it
  now reads `reports.decided_at`, set only when the decision changes, and a restore also clears the
  pending appeals on its reports. Deleting a comment follows the Take rule again (blocked only when
  removed or under review), so a commenter can delete a comment whose automatic hide was upheld.
- Final check (Opus): no blocker, no major; one minor (a restore blocked by a phone number left the old
  hide's appeal open), fixed with a test. The review loop ends clean.
- Last full run: 59 rule tests, 83 module tests, B09's 104 API tests and 1,909 pgTAP checks pass;
  lint and types clean. No server was started. The database `tonightly_b30` is kept for the merge
  check; drop it after the merge. Review databases were dropped by the reviewers.
- Done criteria: a test for every limit and weight; owners and staff cannot review their own venue
  (and competitors within 1 km); fewer than 5 Takes show "New on Plansy" (API and `place_stats`).

### Running

- Nothing.

### Requests to other workstreams (one line each)

1. **B09, route table:** add `mountTakes(app, deps)` from `./modules/takes` in `buildApp` (or move
   `contract.ts` into `packages/contracts` and spread the routes and handlers; steps in the module README).
2. **B09, `apps/api/package.json`:** add `"@tonightly/trust": "workspace:*"` (imports are by path until then).
3. **B09, worker:** schedule `runTakesNightly(deps)` nightly after the retention sweep.
4. **B09, tests:** include `src/modules/*/test/**/*.test.ts` in the API's vitest run (or run the module's config).
5. **Integrator:** add `services/trust` to the workspace checks (it is already under `services/*`);
   regenerate the lock file.
6. **B21 (admin console):** its `admin_report_decide` and this module's `staffDecideReport` both decide
   reports. Either works with this migration (notices, stats and trust follow); pick one for the console.
   Venue replies can now be reported (`reports.target_table` allows `venue_replies`).
9. **B08 (and B21):** a reporter can read `reports.decided_by` (the moderator's user ID) through
   PostgREST under `reports_read`, and their data export (`export_user_data`) carries it too. The admin console reads that column as staff, so a column revoke
   would break it; a staff-only view or column for decisions would close it.
10. **B25 (ranking):** `takes.weight` no longer carries trust (it is level × new-account share).
   Ranking already drops authors under 0.2; to match the place stats, multiply by
   `private.b30_trust_share(trust, min_trust)` (or read `place_stats.tonightly_rating`).
11. **B09 (sessions):** a suspended account cannot refresh or sign in (`sessions.ts`, `otp.ts`), so it
   can read and appeal its notice only until its access token expires (15 minutes). Let a suspended
   account get a session limited to routes marked `allowSuspended` (contract flag in the Takes module).
12. **B08:** `takes.weight` and `takes.verification_evidence` are readable by anyone through
   PostgREST (table-wide grant). The weight shows an account is under 30 days old; the evidence holds a
   booking ID. Suggest column grants on `takes` without those two (the API does not need them public).
13. **B21 (admin console):** `admin_report_decide` sets a hide to `actioned` (B30 keeps it `reviewing`
   until a final decision, and blocks the author's delete meanwhile), and its restore, dismiss and
   appeal overturn set items live without the phone-number check. Either call `staffDecideReport` /
   `staffDecideAppeal`, or the same rules in SQL: refuse `live` while an automatic phone-number report
   is open, and keep hidden items' reports in `reviewing`.
7. **B17 (mobile Takes):** compose against `GET /criteria` and `GET /tags`; upload photos to
   `takes/<user id>/<file>` and strip location data before upload; send `x-device-id`.
8. **B24 (notifications):** this module queues `notifications` rows of type `moderation_notice`,
   `moderation_appeal`, `take_comment`, `take_comment_reply` and `take_reply` (channel `in_app`, IDs only).

### What is left (status: done, with these open)

1. Merge: B09's one-line mount (request 1), the `@tonightly/trust` dependency (2), the nightly
   schedule (3) and the test include (4); the integrator regenerates the lock file (5). Until request 1
   lands, the Takes routes are mounted only in this module's tests.
2. Founder: is "1 Take per venue per 30 days" per place and per event separately (as built), or should
   a Take on an event at a venue count against that venue? (`docs/product/06` says venue; `plan/02`
   says target.)
3. Founder: once an appeal on an automatic phone-number hide is upheld, editing the number out does
   not bring the Take back (a person ruled it hidden). Keep, or let a clean edit release it?
4. Other owners: suspended people's sessions (B09, request 11); column grants on `takes` and the
   reporter's view of `reports.decided_by` (B08, requests 9 and 12); B25 trust share (10); B21 using the
   same rules for hides, restores and appeals (13).
5. Known limits, by design for v0: no check for "no location history near the venue" (we keep none);
   V3 receipt verification and badges are V1 scope; the Take helper (voice drafts) is B28's; photos are
   not re-encoded server-side (the app strips location data before upload, request 7).

### Founder said

- 30 Nov: carry out B30 fully in its own folders; new migrations only; ask for changes elsewhere in
  STATUS.md; use `packages/contracts` shapes and `packages/fixtures`; own test database; review with
  Opus until clean; no mention of the AI vendor anywhere.

## 30 Nov 2026: B12 mobile shell, sign-in and onboarding (on `oracle/tonightly-mobile-shell`)

### Status

**Done on the branch, pending the Mac device check and merge.** Three Opus review rounds (the cap) plus
a verification pass: round 1 found 7 majors, round 2 found 5, round 3 found 1; all are fixed, and the
verification pass found every round-3 item fixed with no new blocker or major (its 4 small minors are
fixed too). Not yet run on a simulator or phone: that needs the Mac (see "What is left").

### Done

- **The app opens, signs in and onboards in under 60 seconds.** First open to Tonight, signed up by phone
  code with every step answered: **38.5 s** at a person's pace (1.5 s per decision, typing at phone speed),
  15 s at machine speed. Measured in a 393 × 852 browser against the real API.
- **Shell:** five tabs (Tonight, Explore, Plan, Activity, Me) drawn by the UI kit's `TabBar`; route files in
  `apps/mobile/app/` are one-line re-exports; a stub screen per later flow in `src/features/<flow>/`
  (tonight, explore, place, event for B13; plan for B14; ask for B15; night for B16; takes, seen, me,
  activity, settings for B17), each naming its workstream.
- **Sign-in through the B09 phone-code API** with `packages/contracts`' typed client: single-flight refresh
  before expiry, one retry after a 401, generation counter so a sign-out is never undone by a refresh in
  flight, 409 grace kept, refresh token only in the keychain, sign-out always reaches the API and wipes
  what the phone kept for that account.
- **Onboarding from the prototype (flow 1):** first-open moment, Welcome, phone, code, persona, diet and
  faith and allergies (with the separate unticked C-SEN box), budget and areas and taste picks, then
  location (C-LOC), contacts (C-CON) and personalisation (C-PER) asks with the Kenya DPA rights line.
  Consent words are exactly `docs/legal/07` v1, stored with ID and version; a test compares them with the
  document. Yes and No look the same; No never blocks or triggers the phone's pop-up.
- **Also:** `track()` wired (packages/analytics), deep-link allow-list for every link B24 sends (B24's
  request), Android channels `plans` and `ideas`, notification taps, offline banner, error boundary,
  privacy notice and 18+ line at sign-up, resume after a restart at the first unfinished step.
- **Tests:** 72 unit and screen tests (`pnpm --filter @tonightly/mobile test`), 3 integration tests
  against the real API in-process on its own database `tonightly_mobile_it` (`test:api`), lint and
  typecheck clean. iOS and Android bundles build (`expo export --no-bytecode`).
- **Screenshots** of every screen, light and dark, phone size: `apps/mobile/src/shell/dev/shots/`. Checked
  against `design/prototype` flow 1.
- **Measured:** web cold start to first screen 1.4 s (3.8 s at 4× CPU slowdown); JS bundle 8.4 MB, of which
  5.9 MB of source is Phosphor icons (request to B10 below).
- The shared Supabase stack was never reset. Own databases: `tonightly_mobile_test` (preview) and
  `tonightly_mobile_it` (integration tests), built with `apps/api/scripts/test-db.sh`. Preview server on
  127.0.0.1:5181 only (PID noted in the session; stopped at the end).

### Working defaults from DECISIONS-WAITING.md (until Nilay decides)

- #2 Start B12: yes (this run). #5 Phone sign-in runs in our API: used as built by B09.
- #12 Consent v2 wordings: not needed here; the app uses the v1 words that exist. Push consent (C-NOT) is
  B14's, when someone creates or joins a Plan.

### Choices made without asking (please check)

1. **Tabs follow the build plan and docs/product/11** (Tonight, Explore, Plan, Activity, Me), not the
   prototype and UI kit (Tonight, Explore, Plans, Seen, Me). Seen moves under Me (B17).
2. **Location and contacts are asked in onboarding**, as the brief and prototype screen 6 ask, although
   `docs/legal/07` says C-LOC and C-CON are asked at first use and C-PER on "its own screen". To keep the
   spirit: the phone's contacts pop-up is not shown until someone first invites from contacts (nothing
   reads contacts yet); C-PER is its own card with its own buttons. Question for Nilay and the advocate below.
3. **Consent buttons are equal** (both the kit's secondary style), unlike the prototype's filled Yes and
   outlined No: `docs/legal/07` rule 3 says Yes and No look equal.
4. **Budget is one-tap bands** (Under KSh 1,000 / 1,000–2,500 / 2,500–5,000 / 5,000+), not the
   prototype's slider: the kit's slider announces its handles as "Earliest start" and "Latest start", wrong
   for money (request to B10), and bands are faster. Nothing is pre-selected.
5. **Budget, areas and taste picks stay on the phone** under the account for now: no consent wording
   covers the budget (C-SEN v1 names allergies, diet and faith), there is no route to turn area slugs into
   area IDs (`listAreas`), and none for onboarding taste picks.
6. **Personas:** the prototype's four (Student, Professional = `young_professional`, Family, Visiting
   Nairobi = `visitor`); `founder_exec` is not offered at onboarding.
7. **Missing kit icons** (graduation cap, briefcase, allergen icons, lock, Apple and Google logos) are
   replaced by the nearest kit icons; allergen tiles show a word ("Allergic") as well as colour.
8. **Google and Apple buttons** say "not switched on yet" (they need the founder's developer accounts);
   `SessionStore.signInWithIdToken` is ready for the token.
9. **B01 files removed:** `apps/mobile/lib/`, `components/`, `test/` (the old Tonight screen read Supabase
   directly, outside `packages/contracts`). B13 builds Tonight on the contracts.
10. **Files touched outside B12's owner folders, because the task needs them:** `apps/mobile/package.json`
    (dependencies, scripts), `tsconfig.json`, `tsconfig.node.json`, `vitest.config.ts`,
    `vitest.integration.config.ts`, `README.md`, `pnpm-lock.yaml` (integrator regenerates at merge), and
    the first stub in each `src/features/<flow>/` folder (plan/05: "each flow has a stub from day one").

### Requests to other workstreams (one line each)

- B09: add `listAreas` (GET /areas, id, slug, name) so the app can send onboarding start areas as area IDs (B18 asked too).
- B09: a route for onboarding taste picks into `taste_profiles` (`top_tags`, source `onboarding`), honouring C-PER.
- B09: move `usual_spend_minor` out of the C-SEN gate, or B37 adds the budget to C-SEN v2, so the budget can leave the phone.
- B09: spread `notifyRoutes` into `routes` (B24's request); the app already calls `markNotificationOpened` when it exists.
- B09: add the app version to `RecordConsentBody` (docs/legal/07 rule 8 wants it with each consent) and a field for the accepted terms version.
- B09: make `/auth/refresh` idempotent inside the 10-second grace (the old token returns the same new pair), so a refresh answer lost on a bad network does not end the session. **Done in pxrefresh (23 Dec 2026), after the 10 seconds too.**
- B09: `POST /v1/events` (B32's request); until then the app's `track()` batches fail quietly and retry.
- B10: import Phosphor icons by path (e.g. `phosphor-react-native/lib/module/icons/Bell`) instead of the package root; the whole set ships today (5.9 MB of an 8.4 MB bundle).
- B10: let `TimeRangeSlider` take handle labels (today "Earliest start"/"Latest start"), and add the prototype's icons (graduation-cap, briefcase, baby-carriage, airplane-tilt, lock-simple, shield-check, address-book, apple-logo, google-logo, allergen icons) and a `Checkbox`.
- B10: on web, `TextField` shows the browser's focus outline inside the field (a dark box in dark mode); add `outlineStyle: "none"` to the inner `TextInput`.
- B36: in `app.json`, configure the `expo-location` plugin (while-in-use only, no "Always" keys, purpose text from C-LOC) and `expo-contacts` (read only, no WRITE_CONTACTS, purpose text from C-CON); set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_PRIVACY_URL` per build profile.
- B33: update `tests/e2e/mobile/flows/f01-onboarding.yaml` to the real screens: testIDs `continue-phone`, `phone-input`, `send-code`, `code-input`, `persona-<key>`, `next`, `allergen-<Label>`, `sen-consent`, `sen-save`, `sen-skip`, `consent-<type>-yes|no`, `finish`; budget chips read "KSh 1,000 – 2,500"; the code comes from the API's mock SMS (the preview server has `GET /__dev/last-code`).
- B37: publish the terms of use page; confirm the sign-up line ("Plansy is for people 18 and over" + privacy notice link) is enough at collection (s.29), or give the words.
- B13: ask C-LOC in context with `src/shell/ConsentCard.tsx` + `answerConsent()`; B14: ask the phone for contacts (after the C-CON yes already recorded) on the first "Invite from contacts", and ask C-NOT when someone creates or joins a Plan.
- B13 or B17: the O19 "Notify me" button on Opening soon must create a save (B24's request; not in B12's folders).

### What is left

- **Mac device check (B12 "done" line):** run on the iOS simulator and an Android emulator; Maestro flow F-1
  (after B33 updates it); measure cold start and app size on devices; confirm VoiceOver and TalkBack, text
  size, the keyboard on the phone and code screens, and that an edge swipe on step 1 after signing in from
  Me does not leave onboarding (round-3 minor, unconfirmed on the web).
- **Open minors (not blocking):** deep links and notification taps skip the first-open moment and an
  unfinished onboarding, and a plan invite opened while signed out does not return to the plan after
  sign-in (needs a shared "needs an account" guard with a return path, with B14); on iOS the keychain keeps
  the session after an uninstall (clear secure keys on first launch with a non-keychain flag).
- Merge: the integrator regenerates `pnpm-lock.yaml`; `turbo` needs `^build` for `@tonightly/analytics` and
  `@tonightly/fixtures` before the mobile typecheck and tests (already the case).

### Questions for Nilay

1. Ask location and contacts during onboarding (as the prototype does), or only at first use (as the
   legal pack's register says)? The app does the first today, without the contacts pop-up.
2. Budget: keep it on the phone, or add it to the C-SEN words (v2) so plans can use it from day one?

### Founder said

- 30 Nov (B12 session): carry out B12 fully on `oracle/tonightly-mobile-shell`: Expo app in apps/mobile on
  the UI kit; onboarding from the prototype (persona, diet and allergies, budget and areas, location and
  contacts consent with Kenya DPA wording); sign-in through the B09 phone-code API; open, sign in and
  onboard in under 60 seconds; Expo web on 5181 for screenshots; own folders only, requests in STATUS.md;
  UI kit for every component, contracts for every call, fixtures for data; never reset the shared stack;
  port 5181 only, stop only own PIDs; no real keys, sign up for nothing; screenshots light and dark against
  the prototype; Opus reviews until clean; commit and push after every step, never main; no mention of the
  AI vendor. Nothing else from Nilay in this run.

## 30 Nov 2026: B18 consumer web app (on `oracle/tonightly-web`)

### Status

**Done on the branch, pending merge.** Three review rounds (the cap for this size): round 3 found no
blocker; its majors (all small) are fixed and checked. Not yet seen by the founder on a staging link,
so not "ready" in the plan/06 sense. Remaining minors are listed below.

### Done

- **Pages** (`apps/web/app/(consumer)/`, code in `apps/web/src/consumer/`), every component from
  `@tonightly/ui-web`, every API call through `@tonightly/contracts`:
  - Home (Ask bar, events tonight, collections, your plans), Ask results (our own listings, Tilly's
    pick first, Plan this / How to book / Save / Directions on every card, "Wrong or missing?"),
    Explore (search, kind and area chips, list or map), Events (tonight, weekend, week).
  - Place and event pages, server-rendered for search engines: canonical links, JSON-LD, share cards
    (`/cards/...`), hours and open now, trust labels and freshness, closed notices; sitemap and robots.
  - Sign-in with phone and code; Plans list and join by code; new plan with defaults; the plan home
    (time answers, private needs, pitch and vote by list or swipe with one Love, approve joiners, lock,
    Deciding, It's on, re-plan, the plan card, chat, leave, call off); Square up calculator (the
    payments package's maths, on the server; no money moves); Me (name, handle, 18+, theme, devices,
    sign out); privacy settings (audiences, consents, rights); a public "Privacy at a glance" page.
- **Tests**: 24 unit tests (74 in apps/web with B01's and B19's); 26 Playwright tests (`pnpm --filter @tonightly/web e2e`): F-2, F-3 and
  F-4 on desktop, F-2 and F-3 on a low-end Android profile (Galaxy S5 size, 4x slower CPU, 1.6 Mbit/s),
  no sideways scroll on a 360px phone on any public page, and page weight on a production build.
  F-4 plays three made-up people through a whole plan to It's on and Square up.
- **Page weight** (production, first load, compressed): JavaScript 241-256 KB, total 371-432 KB.
  Budget set at 270 KB / 450 KB. About 117 KB is React and Next.
- **Own test database**: `pnpm --filter @tonightly/web e2e:db` builds `tonightly_web_test` with
  `apps/api/scripts/test-db.sh` and maps the fixture places and events onto the real tables. The
  shared `postgres` database was not touched. API on 5187 and its worker against it; preview on 5180.
- Lint, types, unit tests and the production build are clean.
- The preview (5180), the API (5187) and its worker that this session started are stopped. The
  `tonightly_web_test` database stays on the shared server; `e2e:db` rebuilds it.

### Changed outside the two B18 folders (B18 owns the apps/web skeleton, plan/05 section 3)

`apps/web/package.json` (new deps: contracts, ui-web, geo, payments; dev: Playwright 1.65.1 to match
the installed browsers, fixtures, tsx), `pnpm-lock.yaml`, `apps/web/next.config.ts` (transpile list,
security headers and CSP), `app/layout.tsx` (kit styles, fonts, theme script, default share card),
`app/globals.css`, `app/not-found.tsx`, `vitest.config.ts`, `.gitignore`, `README.md`. B01's
`app/page.tsx` moved into `(consumer)`; B01's `PlacesExplorer` and `/api/places` are left, unused.

### Requests for other workstreams (one line each)

1. **Merge blocker, `services/payments` (B23):** `tsconfig.build.json` needs `"types": ["node"]`
   (Buffer); its build fails in a clean checkout, so turbo's `^build` for `@tonightly/web` fails. Same
   fix as `packages/geo` had.
2. **B09 route:** `GET /areas` (ids and names), and `areaName` on place cards. The web names areas from
   B11's shapes today, and can't offer a plan area or a private start area (screens 21 and 25) without ids.
3. **B09 route:** add `placeName` to event cards; the web looks each venue up.
4. **B09 route:** add `lastChecked` to place cards, so cards can show "Checked 2 days ago".
5. **B09 routes:** a place's ratings by source, Takes list and menu with allergens (F-3 tabs show
   honest empty states until then).
6. **B09 route:** `POST /reports` for "Report a problem" (C11); the web sheet says reports open soon.
7. **B37 routes:** download my data and delete my account, for the privacy page.
8. **B09:** hide 18+ listings from callers who have not said they are 18+ (F-2 step 6); the web can't.
9. **B09, before launch:** set the refresh token as an httpOnly cookie on the API host (path
   `/auth/refresh`, credentials CORS) so web sessions no longer keep it in localStorage.
10. **B09, before launch:** a server-to-server key or trusted forwarded IP for the web server's reads;
    today all server-rendered pages share one per-IP read limit (600 a minute). Reads are cached
    5 minutes and time ranges rounded to soften this.
11. **B10 (ui-web):** the `Icon` map ships all six Phosphor weights of every icon (~38 KB of web JS);
    import only regular, fill and bold. Plain chips (30px) and segmented options (34px) are under the
    40px tap target. The kit's tokens.css has no `--shadow-*` (the web loads `@tonightly/tokens` first).
    Swipe up means Maybe in the kit; docs/product/04 says Love.
12. **B09 (contracts):** a client path that doesn't bundle zod schemas (~41 KB of web JS).
13. **Done in this branch:** `origin/main` (with B19 and B25) is merged in; the plan link `/p/<code>`
    opens B19's guest page, checked in the browser. B19's request 5 (no framing of `/p/` and
    `/party/`) is met by the shared CSP `frame-ancestors 'none'` and `X-Frame-Options: DENY`. One API
    setting serves both groups: `NEXT_PUBLIC_API_URL` (B19's name) or `NEXT_PUBLIC_TONIGHTLY_API_URL`.
14. **B08/B26 (data):** places closed for good are `listing_status = hidden`, so their pages 404; F-3
    says a closed venue keeps its page. Decide which; the web shows a "Closed for good" notice if served.
15. **B09 route:** a paged list of every live place id and name for the sitemap; today it is built
    from one search per kind and area (50 each), so busy areas are cut short.
16. **B09:** when the organiser sets a deadline, reset `extended` (today a change during the 30-minute
    extension adds 30 minutes; the web hides the control then); and when the time is confirmed, move a
    custom deadline that falls after the agreed start.
17. **B28:** Ask level 2 (live web search, "Searching the web..." row) and Tilly's picks in plans; the
    web hides the Tilly picks switch until then.

### Assumptions (made without asking)

1. Browser calls the API directly; session in localStorage with a cross-tab lock (request 9 replaces it).
2. Live vote totals by polling every 15 seconds while the page is open, not Realtime (lighter page).
3. Ask is level 1 only: our listings, parsed for kind, area, party size, day and budget.
4. Place photos are brand illustrations, labelled as stand-ins.
5. The CSP allows inline scripts (Next streams page data inline; nonces would make every page dynamic).
6. Booking: the web shows the venue's own WhatsApp or phone; nothing says Tilly books until B29.
7. Plan windows run 6am to 2am, at most 18 hours; an event before 6am belongs to the night before.

### Open minors (left after the last round, none blocks use)

- Prices can wrap between "KSh" and the amount on narrow cards (needs a non-breaking space in the
  shared money format).
- `?invite=1` and `?pitch=failed` stay in the plan URL after the notice has shown.
- Pitching from inside a plan searches places only; events are pitched from their own pages.
- A 15-second refresh that started before a vote can show the old vote for a moment, until the queued
  reload lands.
- Explore lists the nearest 48 places per filter with no "more" (the sitemap covers crawling).
- Plan page title says "Plan" on a not-found plan; share-card headlines use a system font, not
  Bricolage Grotesque; the map view loads about 550 KB of script when opened (MapLibre).
- Playwright does not yet cover: asking to join and being approved, keeping an unsaved time answer,
  re-opening a plan after a lock with no winner.

### Founder decisions waiting (new)

- **Vote totals in very small plans.** Members see live totals per pitch ("1 in · 1 pass"). In a plan
  of two, your own vote plus the total shows the other person's vote. Options: show totals only from
  three voters or after the lock (recommended), or keep them live and say so. Today they are live, and
  the privacy page says "vote totals, with no names next to votes".

### Founder said

- Nothing new from Nilay in this session (the work order came as written instructions).

### Review rounds

- **Round 1** (three Opus reviewers: security and privacy, flow correctness, design/accessibility/search):
  no blocker, 15 majors, all fixed: open redirect after sign-in (tab characters), no CSP, joiners stuck
  when approval was on, promises of unbuilt Tilly picks and booking, stale time answers and chat,
  events after midnight, sign-in dropping `?placeId`, reloads dropped after an action, one shared
  read limit for server pages (softened: cached, rounded ranges), F-4 not proving the lock, collection
  labels unreadable, focus ring invisible on night bands, phone tabs as buttons, privacy notice behind
  sign-in, no sitemap. Most minors fixed too.
- **Round 2** (three new Opus reviewers): security found no blocker or major (round 1 fixes held under
  20 redirect payloads and 13 malformed queries). Flows and design found 11 majors, all fixed:
  robots.txt not served from a route group (moved to `app/robots.ts`, share cards left open), an
  unsaved "different time" answer wiped by the refresh, the lock panel stuck on "Deciding" after
  re-opening, no deadline control (now on new plan and the plan home), the map credit under the phone
  tab bar, sideways scroll at 900-959px, hero text over the moon at mid widths, an event caption
  contradicting its freshness line, the privacy page promising a request route that doesn't exist yet,
  cropped event art. Minors fixed: closed-for-now places take no plans and publish no hours, event
  JSON-LD claims no stock and carries an image, no tab marked on other pages, named Love buttons,
  answered counts without pending joiners, chat closed on ended plans, a notice when the first pitch
  fails, the removed member sees "can't find that plan", events after midnight say Tonight, sign-out
  reloads so the device id renews, CSP follows the map style env.
- **Round 3** (two new Opus reviewers, the last round under the cap): flows and security found no
  blocker or major. Design found 3 majors, fixed and checked by hand: focus lost when the pitch sheet
  closed (now returns to "Pitch a spot"), "Suggest to plan" on closed places (one "takes plans" rule
  for every action), the hero moon touching the text at 1100-1140px (now from 1240px, measured clear).
  Minors fixed: Love buttons keep their visible words in their names, deadline choices name the day
  and are kept by label, the control hides during the extension, "Usual hours" for closed places,
  no "answered" count once the time is agreed, named search landmarks, no Sign in button on the sign-in
  page, shorter phone placeholder, map credit starts closed, nights run to 5am in every label, more
  precise specs (event freshness and tickets, kind and area, closed places, the deadline control).

## 30 Nov 2026: B24 notifications (done, on `oracle/tonightly-notify`)

### Done

- `services/notify/` (`@tonightly/notify`): one `send()` for push, WhatsApp and SMS. Consent checks,
  per-type switches, quiet hours 23:00–09:00 (except around tonight's Plan), 1 alert a day and 5 a
  week, at most 3 Plan messages a day unless the person's own Plan is today, brand-voice templates for 25 types,
  Expo push with receipts (removes phones the push service no longer knows), WhatsApp on the day for
  people who opted in (behind an interface for B22), SMS only for sign-in codes, and every held-back
  message logged with its reason and kept in Activity. Hand-over and how to run it:
  `services/notify/README.md`.
- The schedule: reminders (the day before at 18:00, 2 hours before, leave now; parties the day before
  and 3 hours before), the morning-after review nudge, Thursday 16:00 weekend ideas (from B25's
  "This weekend" feed), favourite-place events, opening tomorrow, new near you (from B25's "New this
  week"). B09's 50%/85% nudges are delivered as they are.
- Migration `20261202120000_b24_01_notify.sql` (after every migration on `main`): new columns on
  `notifications` and `notification_prefs`, limit settings in `app_config`, six worker schedules, a
  trigger that wakes delivery when anything is queued.
- Contract shapes for five routes in `packages/contracts/src/notify.ts` (new file; not in `routes`
  until B09 mounts them, see requests).
- The dry-run tool: `pnpm --filter @tonightly/notify dry-run -- --user <id>` plays a person's week
  through the real producers and policy and rolls everything back; the demo week shows 6 messages.
- Tests: 123 unit (75 for the policy, with property tests), 55 on the own database `tonightly_b24`,
  27 pgTAP checks for the migration. With the B24 migration, B08's and B09's pgTAP suites pass (1,817
  checks, one known check, see requests) and B09's 104 API tests pass on a copy (`tonightly_b24_api`,
  dropped after). The shared database was not touched.

### Running

- Nothing. No server was started; no port used. The database `tonightly_b24` is kept for the merge
  check; drop it after the merge. Reviewers' databases were dropped.

### Requests to other workstreams (one line each)

- B09: in `apps/api/src/worker/handlers.ts` add `...createNotifyJobs({ db: deps.db, notifier })` (six `notify.*` kinds; schedules and the wake trigger are already in the migration).
- B09: in `packages/contracts/src/routes.ts` spread `...notifyRoutes` and in `src/index.ts` add `export * from "./notify"`; mount the five handlers in `apps/api/src/app.ts` calling `getSettings`, `updateSetting` (`SettingError` → 400), `listActivity`, `markOpened`, `dryRunWeek` from `@tonightly/notify`.
- B09 or integrator: `supabase/tests/015_b09_api_test.sql` line 45 counts all `job_schedules` rows (5); add `where name not like 'notify\_%'` (B24 adds six). Until then that one check fails in CI.
- B09: build the `Notifier` with `new ExpoPush({ fetch, accessToken: process.env.EXPO_ACCESS_TOKEN })` in the worker; add `@tonightly/notify` to `apps/api` dependencies.
- B34: a CI job for `services/notify` database tests (`db:create`, `test:db`, `test:sql`), like the ranking job; the JS job already runs its unit tests.
- B22: implement `WhatsAppChannel` (`services/notify/src/channels/types.ts`) on `services/whatsapp`: user to number, type to utility template, the idempotency key, STOP, the 24-hour window, the web link `/p/<code>` for guests, and the budget breaker (never cut: `class` "tonight", booking answers, sign-in codes; plan/03 section 7).
- B22 or B19: when a web guest ticks C-WAR, create or link their `whatsapp_contacts` row from the verified phone; today a guest who never writes to our number gets nothing (`no_channel`).
- B37: C-NOT v2 that names ideas and new places ("…and ideas for the weekend and places you might like") and the booking carve-out ("…unless your plan is tonight or a venue needs your answer"), recorded as `c-not-2`; until then no alert goes out.
- B37 and B19: C-WAR v2 for "your plans" (v1 says "this plan"), recorded as `c-war-2`; until then no WhatsApp goes out.
- B12: accept the deep links `tonightly://plan/<id>` (and `/vote`, `/pitch`, `/members`, `/result`, `/directions`, `/booking`, `/square-up`, `/home-safe`, `/take`), `crew/<id>/new-plan`, `place/<id>`, `event/<id>`, `explore`, `tonight`; create Android channels `plans` (high) and `ideas` (default), and call `markNotificationOpened` with `data.notificationId` on tap.
- B17: build Settings › Notifications on `getNotificationSettings` / `updateNotificationSetting` and Activity on `listActivity` (opaque `nextBefore` cursor); a switch off means off on every channel; if writing `notification_prefs` directly, always set `whatsapp`.
- B21: a page for the staff dry run (`notifyDryRun`, asks for a reason; bodies hidden until clicked) and a count of suppression reasons.
- B09: the `notifyDryRun` handler writes `audit_log` with the staff ID, the person's ID and the reason.
- B12 or B17: the O19 "Notify me" button on Opening soon must create a save; the opening alert goes to people who saved the place.
- B23, B28, B29: send `squareup_*`, `home_safe` and `booking_*` with `queueNotification(tx, …)` inside the same transaction as the change.
- B37: the privacy notice and record of processing (P17) should say notifications keep the words sent and push ticket IDs for 90 days.

### What is left (status: done, with these open)

- Not mounted: nothing runs `drain()` until B09's one-line requests land.
- Never talked to the real Expo service (no Expo project or test build; free, founder's account).
- WhatsApp is a mock until B22.
- Daily producers run on Nairobi time; per-city clocks when a second city launches.

### Questions for Nilay

1. **Limits.** I read "1 push a day, 5 a week" as the budget for alerts and ideas, counting every
   message, while Plan updates (invites, nudges, "It's on", reminders) keep the consent wording's
   "no more than 3 a day unless your plan is tonight". So on a busy day an "It's on" for next week's
   Plan can wait in Activity instead of the lock screen. Recommended: keep it so; a strict 1 a day
   would hide vote nudges and "It's on". If you want "It's on" always to buzz, B37 changes the C-NOT
   wording first.
2. **Alerts and WhatsApp are off until the consent names them.** C-NOT v1 asks only about plan
   updates and C-WAR v1 about "this plan", so ideas, new-place alerts and WhatsApp wait for B37's v2
   wordings. Recommended: approve the new wordings.
3. **Booking answers always buzz.** A venue's reply to your own booking that needs your answer
   (declined, another time) skips the 3-a-day cap and quiet hours, since a counter-offer lapses in
   15 minutes. A plain confirmation follows the normal rules.
   Recommended: yes, with the C-NOT v2 carve-out.
4. **Thursday ideas on WhatsApp.** docs/product/18 allows it for people who opted in. Recommended:
   push only, since Meta would likely class it as marketing and a suspended number breaks bookings (R8).
5. **Times I picked:** the day-before reminder at 18:00, "leave now" 45 minutes before, the review
   nudge at 10:00, alerts at 11:00. All in `app_config`, changeable without a release.
6. **Deals** need the separate marketing consent (C-MKT); other alerts only the notification consent.

### Reviews (repo rule 7)

- Round 1 (two Opus reviewers: logic and concurrency; spec, privacy and consent): 1 blocker, 9
  majors. Blocker: the wake trigger's unique-key insert made every transaction that queues a
  notification wait for any other open one (fixed: no lock, a guarded insert). Majors fixed: a
  50 ms clock skew let two workers use the last slot; a dry run held real sends (now its own lock
  and only its own rows); alerts on a consent that names only plan updates; the "3 a day" promise
  broken by "essential" types and by invites counting as tonight; turning push off moved messages
  to WhatsApp. Majors that need others: B09's schedule count, C-WAR's "this plan" wording, guests'
  WhatsApp link (requests above). Minors fixed: age checks as B25's, favourite places need
  personalisation, failed messages in Activity, offers without consent not kept, sign-in codes
  refused, "a date" on lock screens, Saturday check includes parties, vote count only of people in,
  Square up reminders per Plan, lease give-up, thrown channel errors retried, device removal after
  the send is recorded, a stable Activity cursor, 26-hour alert look-back, receipts newest first.
  Minor left: party titles are free text on lock screens (host-written, seen by invitees anyway).
- Round 2 (two fresh Opus reviewers): no blocker, 3 majors, all fixed: an already-queued event or
  place won the daily pick again and blocked newer ones; WhatsApp went out on C-WAR v1 ("this
  plan"); booking answers could be held by the cap or quiet hours. Minors fixed: the Activity
  cursor lost microseconds (now exact), the dry run's dedupe keys could make real inserts wait (now
  prefixed `dry:`), a failing decide step retried for ever (now counted), WhatsApp came back on with
  push, visit-based place names on lock screens, `class` for B22. Left: "never asked" counts as yes
  for personalisation (B08's default; for B37 and B08); daily producers on Nairobi time.
- Round 3 (one fresh Opus reviewer, verifying round 2; past B24's cap of 2 in plan/06, run because
  the brief asks for a clean round): all 8 fixes hold, **no blocker, no major**. Its 5 minors are
  fixed too: the decide-failure update could undo another worker's claim; the dry run re-picked
  `dry:` keys; `booking_confirmed` no longer skips the cap; visit-based alerts hide the event title
  as well; the Activity cursor is base64url.

### Founder said

- Nothing new in this session.

## 30 Nov 2026: B31 parties and event submission (on `oracle/tonightly-parties`)

### Done

- **Parties** (`apps/api/src/modules/parties/`, hand-over in its README): 12 routes. A host makes a
  private party in the app (type, name, date and time, a venue we list or a private address, cover,
  plus-ones, guest limit, RSVP deadline, up to 5 questions, 18+, approval, guest-list setting) and
  shares the link. Guests answer going, maybe or can't go on the web without the app. The address and
  the venue stay hidden until the host accepts them. Host's guest list with answers, accept or
  decline, host messages, changes that tell guests, calling it off, reports, reminders the day before
  and 3 hours before. B19's three routes are in: `partyPreview`, `getMyParty`, `rsvpParty`.
- **Submissions** (`apps/api/src/modules/submissions/`, hand-over in its README): 7 routes (one for
  staff: a 10-minute poster link). Send an
  event or a missing place by form, link, pasted text or poster (one-time upload link to a private
  bucket). Plansy reads what it can, the person checks the fields, and it goes to the verification
  queue as a candidate with its reason codes; a person checks every one. The decision comes back with
  a notification. Drafts go after 7 days, unsent posters the next day.
- **Migrations** `20261201130000_b31_01_parties.sql` and `20261201130100_b31_02_submissions.sql`: the
  address sealed and readable only through `private.party_address_for`; private parties left out of
  B32's warehouse export views; `place_submissions`; the queue decision copied back; the `posters`
  bucket.
- **Private parties never appear in search, feeds, Ask or the warehouse:** tested
  (`apps/api/test/parties/privacy.test.ts`). Ask's own-data step is B25's search, which is covered.
- **Flow F-8** end to end through the API (`apps/api/test/parties/f8-flow.test.ts`), checked against
  B19's own page types and its `rsvpProblem` check, so B19's swap from its mock is a drop-in change.
- **Tests** on an own database (`tonightly_b31`; the shared one was not touched): API 148 (B09's 104
  plus 44 new), pgTAP 1,871 (46 new, every earlier check still passes). Types and lint clean.
  Checked over the wire on port 5187 (sign-in with the mock SMS code, party, preview, RSVP, guest
  list, submission, poster upload without Storage); the server was stopped after.

### Changed outside the owner folders (one line each, for the integrator)

1. `packages/contracts/src/routes.ts`: imports and spreads `partyRoutes` and `submissionRoutes` (the
   routes live in `parties.ts` and `submissions.ts`, as B09 documented). `index.ts`: two exports.
2. `apps/api/src/app.ts`: `...partyHandlers`, `...submissionHandlers`.
3. `apps/api/src/worker/handlers.ts`: `...partyJobHandlers`, `...submissionJobHandlers`.
4. New test folders `apps/api/test/parties/` and `apps/api/test/submissions/` (B09's coverage check
   reads only `apps/api/test`), and `supabase/tests/b31_parties_submissions_test.sql`. Both run in the
   existing CI jobs.
5. `packages/contracts/README.md` still says 76 routes; it is 95 now.

### Requests to other workstreams (one line each)

1. **B19:** swap `_lib/party-client.ts` for the contracts client (it works by plan ID, so take
   `planId` from the preview) (`partyPreview`; `getMyParty` with
   `?linkCode=` before the first answer; `rsvpParty` with `linkCode` in the first answer), load the page
   and link card from `partyPreview`, and delete the mock. The body field is `confirmed18Plus`, as in
   `_lib/party.ts` (STATUS said `declared18Plus`). Show `rsvp.declined` ("The host couldn't fit you
   in"), which the mock never sets.
2. **B09, before the app ships party screens:** refuse `kind = 'party'` in every Plan route but
   `getPlan`/`listPlans` (`updatePlan`, `cancelPlan`, `addPlanMembers`, `lockPlan`, pitches, votes,
   chat), and filter `kind = 'plan'` in `listPlans`. Only the host reaches a party there, but
   `updatePlan` changes the time without the party checks and cancels the reminders, `cancelPlan`
   tells no guest, and members added by `addPlanMembers` could read the host's messages in Plan chat.
3. **B09, before launch:** count party answers in `sessionEnd` (`modules/auth/sessions.ts`): add
   `party_rsvps` that are not declined, with `upper(proposed_window) + 7 days`. Today a web guest who
   answers weeks ahead is signed out 7 days after their last visit and needs a new SMS code on the
   night.
4. **B24:** send the new notification types: `party_rsvp`, `party_join_request`, `party_accepted`,
   `party_declined`, `party_message`, `party_updated`, `party_cancelled`, `party_reminder`,
   `submission_decided` (payloads hold IDs only).
5. **B28:** plug the real reader in with `setSubmissionReader()` (tool-less poster and page
   extraction), at API and worker start-up; and keep the finder away from `plans` of kind `party`.
6. **B21:** for queue items from the `submissions` source, open the poster through
   `GET /staff/submissions/:id/poster` with `evidence.poster_submission_id` (a 10-minute link); add
   `lat`/`lng` to the editable place fields; keep filing a published event's source row with URL
   `candidate:<id>` or the ticket link and merges in `candidates.match_id` (B31's triggers link the
   submission from those).
7. **B30:** reports with `target_table = 'party_details'` belong in moderation (X5, "parties reported").
8. **B33:** the fixture party `party-kevin-birthday` makes its guests Plan members; in the API, party
   guests are `party_rsvps` only. The F-8 stub can call these routes.
9. **B32:** migration `b31_01` re-makes `wh_export.plans`, `plan_members`, `pitches`, `votes`,
   `plan_results`, `notifications` and `events_raw` with the same columns, leaving party Plans and
   `party_*` notifications out; keep the filter if the views are made again.
10. **B28, B29, B30 (and B32):** the export views `bookings`, `booking_events`, `payment_intents`,
    `agent_runs`, `takes` and `visits` carry a Plan ID with no party filter. Nothing writes a party's
    Plan ID there yet; when a booking, an Ask run or a Take can belong to a party, leave party Plans out
    of those views the same way.

### Decisions made here (for review)

1. Party guests are never Plan members, so no Plan route can show one guest to another.
2. Every party is invite-only at MVP; a public party goes through "Submit an event" and a person.
3. "Accepted" is the host's decision and stays when a guest changes their answer; a declined guest
   cannot answer again.
4. The venue is hidden until acceptance, like the address.
5. The address is sealed with the existing Vault contact key; a separate key is a small change later.
6. No model key exists, so submissions read nothing until B28 plugs a reader in; people fill the form.

### Reviews

- Round 1 (two Opus reviewers: parties; submissions and migrations): 0 blockers, 11 majors, 16
  minors. All majors fixed except two that need B09's code (requests 2 and 3, now marked before the
  app ships and before launch). Fixed: blocks after an answer, a stranger using up the host's message
  limit, edits after the RSVP deadline, approval switched off, a hold that never closed, places
  the console could not publish (pin and `locality`), posters curators could not open (staff link
  route), submissions never linked to their event, phone numbers and account IDs in evidence. Minors
  fixed: plus-ones trimmed, change notices, messages after a call-off, a host who deletes their
  account, the status comment, F-8 hand-over wording, withdraw/decide lock order, one poster per
  submission, draft expiry, due times in working hours, the children pattern, own-key checks on
  reader output, city-scoped matching, the reader's no-fetch rule.

- Round 2 (two fresh Opus reviewers, also checking each round 1 fix): 0 blockers, 3 majors, 13
  minors. All majors fixed: a host deleting their account after a party no longer "calls it off"; an
  unchanged RSVP deadline is no longer checked again; a merge of a user's place can no longer
  overwrite a listing's fields (the `submissions` source ranks below open data and partners, and
  candidates carry no status). Minors fixed: a blocked guest frees their seat and leaves "who's
  going"; trimmed plus-ones are told; the export also leaves out party pitches, votes, results and
  `party_*` notifications, with tests; phone numbers removed from every evidence quote, with dates and
  prices kept; ticket-link matching only for submissions in review; a confirm racing a withdraw; the
  person's city on the candidate; a rejected poster loses its reuse consent; staff poster link for
  curators, ops and the founder only.
- Verification pass on the round 2 fixes (the cap of 2 rounds was reached): 0 blockers, 0 majors,
  5 minors; every fix confirmed. Fixed: the host's counts leave blocked guests out; one change notice
  per guest per edit; the phone pattern also catches bracketed, spaced and landline numbers; a
  rejected submission is linked to no event.
- Open minors (none blocks the merge):
  1. A published place is not linked back to its submission (a merged one is).
  2. Decided submissions keep the pasted text with no end date: a sweep rule is needed (B08's
     function).
  3. Two submissions of the same event with the same ticket link can both link to whichever is
     published first; a rejected one is unlinked.
  4. When a host deletes their account, a guest they had blocked can still get "called off": the
     block rows are deleted before the trigger runs.
  5. B08's non-unique `event_submissions_poster_path_idx` sits beside B31's unique one (drop it later).
  6. The party reason code `mid_confidence` is the default label for user submissions; a dedicated
     "user submission" code needs B08's queue check widened.

### Running

- Nothing. No server is running; port 5187 is free.

### What is left (status: done, with these open)

B31 is built, tested and reviewed: two Opus rounds plus a verification pass, no blocker or major left
in B31's own folders. Pushed on `oracle/tonightly-parties`, ready for the integrator.

1. **B09 (requests 2 and 3), before the app ships party screens and before launch:** Plan routes
   refuse party Plans; party answers count in a web guest's session length.
2. **B19 (request 1):** swap the party page from its mock to these routes. Flow F-8 passes through
   the API and against B19's own types; the browser run of B19's page waits for that swap.
3. Notifications sent by B24 (request 4); the real submission reader from B28 (request 5); the
   console's poster link and lat/lng editing from B21 (request 6).
4. Integrator: the one-line changes listed above; regenerate the lock file if needed.
5. Drop the database `tonightly_b31` after the merge.

### Founder said

- 30 Nov: carry out B31 fully in its own folders; build B19's `partyPreview`, `getMyParty` and
  `rsvpParty`; routes in the contract inside the module files; an own test database, never reset the
  shared one; port 5187 only; Opus reviews until a round finds no blocker or major; commit and push
  after every step; no mention of the assistant anywhere.

## 30 Nov 2026: B22 WhatsApp go-live (built; live step waits for the founder; on `oracle/tonightly-whatsapp-live`)

### Done

- **The gateway runs inside the API** (`apps/api/src/modules/whatsapp/`, README there). The Meta webhook
  checks the signature on the raw body, stores each event once, sealed, in `whatsapp_inbound` and
  queues a job; repeats and events older than 7 days do nothing. A WhatsApp worker (its own process,
  `worker-main.ts`) holds the gateway under a lease, loads its rows, runs each event, command or
  timer tick, and writes only the rows that changed, with the lease checked. Send keys are claimed in
  the database before each call to Meta: a restart or a second worker never sends twice.
- **Stored in the schema** (migration `20261202140000_b22_01_whatsapp.sql`, renamed at merge to sort after B24 and B31): contacts (sealed numbers,
  windows), opt-outs, the consent log (append-only), venue opt-ins in `venue_messaging_optins`,
  message status and cost in `whatsapp_messages`, plan threads, booking threads, the inbox, send keys,
  the lease, an agent-event outbox, claim codes. STOP and START on WhatsApp also land in the
  account's `consents`. The day's spend goes to `budget_days` (service `whatsapp`).
- **Wired to B09:** WhatsApp joins, votes and "can't make it" go through B09's own Plan and vote
  handlers (a WhatsApp person gets a web-guest account, or their own if the number has one); booking
  requests go only through the approval gate with exactly the details the organiser saw.
- **Endpoints B20 needs:** venue claims (`CLAIM <code>` from the listed WhatsApp, or site link and
  documents checked by staff), the venue's WhatsApp booking opt-in (a new number is pending until the
  venue sends the code from it), plus a person's WhatsApp updates on/off and staff tools (templates,
  pause, record a phone or email yes, status). 17 routes in contract form (`contract.ts`).
- **Gateway changes** (`services/whatsapp`): state as rows, two numbers (people and venue, each its own
  24-hour window), claim by WhatsApp, only approved templates in staging and production, new template
  `venue_booking_closed` (plan/03 8.3), join codes keep their case.
- **Template pack for Meta:** `services/whatsapp/meta/TEMPLATES.md` and `templates.json` (12: 11 utility,
  1 marketing; wording, samples, category and why). Drafts are synced into `message_templates`;
  the founder marks each approved in the staff tools after Meta approves it.
- **Scope suite** (plan/03 section 6): 188 messages in English, Swahili and Sheng plus 18 venue
  replies; all routed as expected (pass mark 98%), no off-topic message in it reaches a flow that
  acts, every STOP in it is caught, and no everyday venue reply in it is taken as STOP. No model is called on WhatsApp; unclear messages get the app pointer, which says how to STOP.
- **Go-live checklist for Nilay:** `services/whatsapp/GO-LIVE.md` (business verification, test number
  set-up notes, the live test run, the two numbers, template approval, the written use-case
  confirmation with a draft request and a checklist, costs).
- **Tests:** gateway 349; API module 47 on its own database `tonightly_b22` (a whole Plan through the
  API, webhook security, routes, lease and persistence, the review fixes; they pass on a fresh build
  and on a re-run); pgTAP 2,016 on a fresh build (B08, B09, B32 and the new `b22_whatsapp_test.sql`; pgTAP expects an empty database, so run
  it before the module tests or on a rebuilt one). Lint and types clean for both folders. The shared `postgres` database
  was not touched; no server was started.

### Review round 1 (three Opus reviewers: security and Meta rules; runtime and persistence; scope, tests and docs)

2 blockers and 16 majors, all fixed, each with a test that fails without the fix:

- Blockers: a failed load could leave a half-loaded gateway in use and its next save delete every
  opt-out and consent row (now only a gateway that loaded completely is used or saved); a booking
  approval was spent before the send, so a hand-over lost the organiser's booking (now spent inside
  the unit, and a retry of the same request goes on and still sends once).
- Majors: an ops pause or resume could undo a venue's STOP; the venue's START lifted an ops pause;
  WhatsApp keycode guesses had no limit; a former owner kept venue-staff rights; a code claim could
  take over an already-claimed venue (now staff check it); a standby worker burned job tries and
  could drop a STOP (now only the lease holder takes jobs, and a job that finds the lease gone goes
  back without spending a try; the lease is renewed during long work); the fence did not lock the
  lease row; a retried unit turned an already-sent message into a failure (now treated as sent);
  account deletion could bring a number back (now triggers queue a forget); STOPs like "I said stop"
  were missed; off-topic messages ("I'm out of ideas for my essay") reached flows that act; the
  letter to Meta said "people always message us first" (untrue for app opt-ins); the live test was
  listed before the template step it needs; the lease test did not prove "cannot send"; booking
  messages were cut at the hard stop (plan/03 says never).
- Minors fixed too: approval time passed to the gateway's 15-minute tap rule, audit row for every
  booking request, claim code from the listed WhatsApp only (not a landline), document paths only
  under the claimant's folder, sealed text of never-handled events cleared after 2 days, unique lease
  holder ids, consent order kept on reload, idempotency keys on poster and counter replies, the
  `plan_invite` template only to plan members, softer "It's on" wording, budget and template tests
  that can fail, README counts.
- Minors left open: inbound events from one person can be handled out of order when a job is retried;
  agent events can be written twice when a unit fails after writing them (consumers should de-duplicate
  by booking and type); the daily cap comes from an environment variable, not `app_config`; the
  status and cost rows of messages sent in a unit whose save failed are lost (spend under-counted).

### Review round 2 (three fresh Opus reviewers, same three concerns)

1 blocker and 12 majors, all fixed, with tests (gateway, module or pgTAP):

- Blocker: the round-1 STOP rule read a venue's everyday "acha niangalie" (let me check) or "we stop
  serving at 10" as STOP, which closed its bookings. Now a message is a STOP when it starts or ends
  with stop (not a place or a time), and "acha" only alone or with a messaging word.
- Majors: people unsubscribed by plan chat ("meet at the matatu stop"); STOPs still missed ("opt-out",
  "don't message", "I don't want these messages", "sitaki messages zenu", "STOP!!! who gave you my
  number..."); real plan replies refused ("can't make it to dinner", "siwezi kuja", "running 10 mins
  late"); an old venue number kept answering for a venue that moved; a former owner's booking number
  stayed on after the venue changed hands, and START undid a venue-page "off"; STOP on the venue
  number from a non-venue was ignored; B08's 12-month sweep could delete active people and opted-in
  venues (last-seen time was cleared after a day); shutdown did not wait for work in flight; untested
  round-1 fixes (half-load, renew, fence lock) now tested; GO-LIVE step 2 had the webhook before the
  API and missed two settings; B20's document upload needs a Storage policy (request 13).
- Minors fixed: the off-topic reply says how to STOP; JOIN takes only things that look like codes
  ("join dinner" no longer spends a guess) and "join: ABCDEF"; hand-back keeps the job's place; the
  table owns the ops pause and page opt-outs; renew never wipes a newer epoch; a late forget does not
  wipe a person who wrote again; approval reuse is recorded per approval (with its booking) and re-checks the organiser, ages
  on the database clock, no false refusal log; a send claimed but never confirmed goes to a person
  instead of failing; budget alerts swept; captions redacted before they wait; a profile name with a
  link is not used; tests no longer depend on earlier runs; the B06 set-up steps replaced by a link.
- Minor left open: each unit exports and diffs the whole state (fine at MVP size; mark changed stores
  later); staff can still verify a code claim with no review flag (the claims list shows all pending).

### Review round 3 (three fresh Opus reviewers; the last round allowed for B22)

No blocker; 7 majors, all fixed, with tests:

- A confirmed new booking number left the old number in the row, so a later pause switched requests
  back to the old (maybe the former owner's) number. The number now follows the confirmed hash.
- After a venue's STOP, a page "off" or a change of owner did not stick: START switched requests
  back on. Why requests are off is now kept (`off_reason`); START undoes only the venue's own STOP.
- STOP wordings still missed ("I want to opt out of these messages", "Sitaki tena", "Mniondoe",
  "Delete my number", "Not interested thanks", "stopp"); everyday messages still taken as STOP, worst
  from venues ("Stop, we only have space at 9", "the kitchen will stop"). From a venue in a booking
  only a clear STOP word or opt-out phrase counts now; people's "Sitaki hii" (a vote) and "Take me off
  the plan" (can't make it) are read right. 30 new cases and 18 venue cases.
- The 12-month sweep test passed with the old code after 10:00 UTC (it now uses the gateway's clock).
- Staging and production could send links to the example domain; they now refuse to start.
- B24 (merged on main meanwhile) expects a different WhatsApp interface: request 7 below.
- Minors fixed: command results keep who was not reached; a change of owner removes every other
  staff row; GO-LIVE says which server to start, that the venue test phone must be a test recipient
  and the listed number, and where delivery ticks show; weak sweep and moved-number tests made strict;
  README counts.
- Minors left open: a worker that dies mid-job leaves that job "running" for 10 minutes (B09's stale
  lock) before another takes it; hand-back copies a job in one transaction and finishes the original
  in another (a crash between runs it twice; sends stay at most once); a gateway save in the short
  gap between a number change on the page and its command can write the old number's hash back; a
  venue's claim code also lifts that number's own STOP of plan messages; each unit diffs the whole
  state; the daily cap is an environment variable, not `app_config`; a recycled SIM inherits the
  old owner's account (as with SMS sign-in).

**The review cap is reached (3 rounds).** Round 3's fixes are proven by tests (two clean runs, fresh
and re-used database) but were not reviewed again. A fourth round would be the integrator's or
Nilay's call.

### Founder questions (new)

1. **First claim by the listed WhatsApp is automatic.** A venue nobody has claimed is verified when
   `CLAIM <code>` comes from the WhatsApp number on its listing. That number can come from open map
   data. OK, or should every first claim also get a person's check (slower for venues)?
2. **"Can't make it" on WhatsApp acts at once** for a short message (with an "I'm back in" button), as
   B06 built it. OK, or ask for a tap first?

### Requests to other workstreams (one line each)

1. **B09, `apps/api/package.json`:** add `"@tonightly/whatsapp-gateway": "workspace:*"`; then `src/modules/whatsapp/lib.ts` becomes one re-export line.
2. **B09, `apps/api/src/app.ts`:** `mountWhatsapp(app, deps, loadWhatsappConfig(deps.config))` before `app.notFound` (until then `server-main.ts` does it).
3. **B09, `packages/contracts`:** move `src/modules/whatsapp/contract.ts` in as `whatsapp.ts`, spread `whatsappRoutes` into `routes`, and let `mountRoutes` take a table; then `mount.ts` can go.
4. **B09, `apps/api/package.json` scripts:** `dev:whatsapp` (`tsx watch src/modules/whatsapp/worker-main.ts`) and `test:whatsapp` (`vitest run --config src/modules/whatsapp/vitest.config.ts`); point `.env.example` to the module's one.
5. **B34 (CI):** run `test:whatsapp` in the API database job (it builds `tonightly_b22`; `TEST_DB_FROM_TEMPLATE` works too).
6. **B29:** read `whatsapp_agent_events` (stream `booking`) to move `bookings`; queue `booking_request` with the approval ID (details: placeId, requestedSlot, windowStart, windowEnd, partySize, tableName, notes); write `agent_actions` for venue sends.
7. **Integrator and B24 (now on main):** B24's `WhatsAppChannel.send(message)` expects a reply per person at once, but the gateway runs only in the WhatsApp worker. Proposal: B24 queues `enqueueWhatsapp(tx, { name: "its_on" | "vote_reminders" | "plan_reminder", planId })` and reads the job result (`memberRef`, `ok`, `reason` per person) for its push fallback; or B22 adds a `notify` command that maps B24's types to templates. Needs one decision before merge, or "It's on" goes out twice or not at all on WhatsApp.
8. **B28:** read `whatsapp_agent_events` stream `member` (running late, can't make it, back in).
9. **B37 (account deletion):** nothing needed now: triggers in `b22_01` queue the WhatsApp worker's forget when B08 deletes an account or a contact.
10. **Storage set-up (B09 open item 6):** buckets `posters` (WhatsApp posters, 30 days) and `venue-claims` (claim documents).
11. **B20:** the claim and opt-in routes are in `contract.ts`; show the `wa.me` link from `whatsappCode.link`.
12. **B21:** staff pages for `/staff/venue-claims` and `/staff/whatsapp/*`.
13. **Storage set-up (B09) for B20:** an insert policy on bucket `venue-claims` that lets a signed-in user upload only under `<their user id>/` (claim documents); `POST /venue-claims` accepts only such paths.
14. **Integrator (merge order):** main now has `20261202120000_b24_01_notify.sql` and B31's `20261202130000/130100`, later than B22's `20261201130000_b22_01_whatsapp.sql`. B22 builds on none of them; rename its timestamp at merge if the order matters (plan/05 rule 3).
15. **B09 or B08 (retention):** `jobs` rows are never deleted beyond B09's 7/30-day queue clean-up of finished jobs; check it covers `whatsapp.*` (about 1,440 tick jobs a day).
16. **B37 (privacy notice):** a WhatsApp number that writes to us is linked to the account that holds that number (as SMS sign-in is); a recycled SIM inherits it. Worth one line in `docs/product/12`.

### Founder said

- 30 Nov (B22 session): carry out B22 fully except the live step: the API module, wiring
  `services/whatsapp` to B09 (jobs, approvals, opt-in and claim endpoints B20 needs), templates
  ready for Meta approval, and a go-live checklist for the founder (Meta business verification,
  numbers, template approval). Stay within Meta's rule against general-purpose AI bots. Own only
  B22's folders; new migrations only; requests in STATUS.md; contracts and fixtures as documented;
  own test database; port 5182 only; nothing signed up for or bought; Opus reviews until clean;
  commit and push each step; never push main; no mention of the AI vendor anywhere.

### Status

**Done, except the live step.** Everything B22 can build without a Meta account is built, tested and
reviewed (three rounds, the cap; round 3's fixes tested, not re-reviewed). Left:

1. The live step, the founder's: Meta business verification, the test number, templates approved,
   the two numbers, the written use-case check, then the live test run on the test number
   (`services/whatsapp/GO-LIVE.md`, sections 1 to 6).
2. Merge: requests 1 to 5 and 14 (one-line changes in B09's files and CI, migration order), and the
   decision in request 7 (B24's interface).
3. Founder questions 1 and 2 above.
4. Drop the database `tonightly_b22` on the server after the merge.

## 30 Nov 2026: B19 guest vote page and party RSVP (done, on `oracle/tonightly-guest`)

### Done

- `apps/web/app/(guest)/`: W1 to W4 on `/p/<code>` (invite, phone and one-time code, approval wait,
  light plan home with time answer, Huddle vote as list or swipe, private needs, pitches, It's on with
  the plan card, one "get the app" prompt after the lock) and the party invite on `/party/<code>`
  (details, RSVP with questions and plus-ones, 18+ confirmation, address only after acceptance).
  WhatsApp link card image for both. Hand-over, design and how to run it:
  `apps/web/app/(guest)/README.md`. Screenshots for the taste review: `apps/web/app/(guest)/_e2e/shots/`.
- Done criteria, measured in a real browser against the real API on an own database
  (`tonightly_b19`, API on 5188, web on 5189; the shared database was not touched): first load
  272 KB on the wire (budget 300 KB); link to "all voted" in about 14 s on a throttled 3G profile
  (budget 60 s); closed and switched-off links show one "expired" page while members still get in;
  "approval needed" shows the wait and lets the guest in when approved; the link card is a 1200 × 630
  PNG of about 84 KB with only public fields. Not checked on a real phone in WhatsApp: that needs
  the production domain (founder).
- Every screen checked with Playwright at phone and desktop width, light and dark, against the
  prototype; off-brand items fixed (dark-mode wordmark, one gradient per screen, kit components only,
  token colours).
- 55 unit tests; lint and types clean for `apps/web`.
- Reviews (repo rule 7): round 1, 7 majors; round 2, 5 majors; round 3 (the cap for a large
  workstream), 3 majors; a verification pass on round 3's fixes, 2 majors. All fixed; no blocker in
  any round. Minors left: hard-coded `disc` colour on the moon mark (the kit's own documented value),
  KSh-only budget chips, 30 s preview cache staleness for member counts.
- Servers stopped; ports 5188 and 5189 free. The database `tonightly_b19` is kept for the merge
  check; drop it after the merge.

### Running

- Nothing.

### Requests to other workstreams (one line each)

1. **B31 (parties API), new routes in `packages/contracts` and `apps/api/src/modules/parties`:**
   `partyPreview` GET `/parties/link/:linkCode` (public, no address), `getMyParty` GET
   `/parties/:planId` (user; the address only with an accepted RSVP), `rsvpParty` PUT
   `/parties/:planId/rsvp` (user; joins by link code if new; answer, answers, plus-ones; 18+ parties
   need `declared18Plus`). Shapes: `apps/web/app/(guest)/_lib/party.ts`. Until then the party page runs
   only on a local mock.
2. **B09:** a `listAreas` route (a city's areas with IDs and names), so a guest can set a start area
   in private needs; and the area name on `PlanPreview` and pitch targets, so cards can say "Westlands".
3. **Integrator:** the three one-line changes outside the owner folder listed in the guest README
   (`apps/web/package.json`, `next.config.ts`, `vitest.config.ts`) and the lock file.
4. **B09, preview allowance:** every share-link preview leaves the web server signed out, so the API
   counts all of them against the web server's one IP (60 a minute). The page keeps each answer for
   30 s, which helps, but production needs a server-to-server allowance: a secret header from the web
   server, and the visitor's IP forwarded under it. Also `deadline` on `PlanPreview`, so W1 can show
   "Votes close 6pm" as the prototype does.
5. **Integrator or B18, one block in `apps/web/next.config.ts`:** send `Content-Security-Policy:
   frame-ancestors 'none'` (or `X-Frame-Options: DENY`) on `/p/*` and `/party/*`, so the vote and
   "I can't make it" buttons cannot be framed by another site. A route group cannot set headers itself.
6. **Session owner (B09):** a refresh whose answer is lost on the network signs the guest out at the
   next refresh, because the API never re-sends a session inside its 10 s grace. **Done in pxrefresh (23 Dec 2026).**
7. **B37 or B05:** a public "Terms of use" page beside `/privacy` on the landing site, so the guest
   sign-in can link it (it links the privacy notice now).
8. **B33:** the guest Playwright stubs in `tests/e2e/web/specs/guest/` can call
   `apps/web/app/(guest)/_e2e/flow.mjs` and `party.mjs`, or take their steps.

### What is left (status: done, with these open)

1. Party routes from B31; until then the party page runs only on the local mock (request 1).
2. Production: the preview allowance (request 4) and framing headers (request 5) before launch.
3. Founder: the domain for link cards, store links for "Get the app", and a look at the screenshots.
4. Merge: the integrator applies the three one-line changes and regenerates the lock file.

### Founder said

- 30 Nov: carry out B19 fully in its own folder; use `packages/ui-web` and `packages/contracts`; ask
  for new API routes in STATUS.md rather than editing the API; check every screen at phone and desktop
  width, light and dark, against the prototype; review with Opus until clean.

## 30 Nov 2026: B09 API, worker and sign-in (on `oracle/tonightly-api`)

### Done

- `apps/api`: one module folder per domain, 73 routes in a typed contract (`packages/contracts`),
  served on 127.0.0.1:5185 (76 routes after the review rounds). Auth (phone code through a mock SMS provider, Google and Apple ID tokens,
  web guests, staff roles), you and your profile, sensitive profile (needs consent), consents, devices,
  Crews, Plans (create, share link, preview, join, invites, approvals, leave and hand-over, in/maybe/out,
  cancel), availability, private needs, pitches, votes, totals, lock with `@tonightly/huddle-engine`,
  results, plan chat, saves, follows, places and events reads, approvals (the tap) and the tool gate
  helper for B28/B29, health and version.
- The worker (second entry point): Postgres job queue, the `job_timers` sweep (deadlines, nudges,
  auto-lock), schedules for B08's nightly retention sweep (03:00 Nairobi), overdue promises (07:00),
  the file-deletion queue (every 15 min) and clean-ups. Heartbeats show in `/health`.
- Migration `20261130110000_b09_01_api.sql`: sign-in codes, sessions, identities, rate limits, jobs,
  schedules, worker heartbeats, `plans.state_version`, and live Plan totals on a private Realtime
  topic per Plan (members only; counts only).
- Module folders left empty with a README for B22 (whatsapp), B28 (ask), B29 (bookings), B30 (takes),
  B31 (parties, submissions) and B37 (privacy).
- Tests, all on the real local database (an isolated copy, see below): 104 API tests (whole Plan with a
  web guest to a deadline lock, plus all-voted, extension and early lock; sign-in with the mock SMS
  provider and every limit in plan/01 6.1; no endpoint returns another member's private needs or vote;
  every endpoint through the contract-checking client; the worker), 8 contract-package tests, and
  1,674 pgTAP checks (B08's plus 35 new in `015_b09_api_test.sql`). Lint and types clean.
- Checked over the wire on port 5185: sign-in with the mock SMS code, `/me`, `/health`; PostgREST
  accepts the API's access tokens and refuses a tampered one. Server and worker stopped after.

### How the tests run

Three other sessions (admin, ranking, warehouse) share the local stack and can reset it at any time,
so the API tests build their own database, `tonightly_api_test`, on the same Postgres server
(`apps/api/scripts/test-db.sh`, about 10 s): Supabase's managed schemas are copied from `postgres`,
then every migration is applied. pgTAP runs against it with
`supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_api_test`.
The shared `postgres` database was not touched.

### Open, for other workstreams

1. **Merge blocker, one line, `packages/geo` (B11's folder):** its build fails in a clean checkout
   (`tsconfig.build.json` has no Node types: `AbortSignal`, `setTimeout`). It still writes `dist/`, so
   the API runs, but Turborepo's `^build` for `@tonightly/api` fails. Fix: add `"types": ["node"]` to
   `packages/geo/tsconfig.build.json` (or `"lib": ["ES2022", "DOM"]`).
2. **Root `.env.example` (integrator):** point to `apps/api/.env.example` for the API's settings.
3. **B08 follow-up:** a signed-in user can still write `user_sensitive` straight through PostgREST
   without the `sensitive_profile` consent (the API checks it and the engine ignores a profile without
   a yes, but the table policy allows the write). A policy check needing the latest consent would close
   it; B08's tests 002 and 008 write the table as a user and would need the consent row first. Also:
   `plan_vote_totals` should leave out members who said "can't make it", as the API's totals now do.
4. **B12, B18, B19 (apps):** use `@tonightly/contracts` `createClient`; send `x-device-id`; refresh before
   `expiresAt`; use the same access token for PostgREST and Realtime (`supabase-js` `accessToken`
   option). Live totals: private channel `plan:<id>`, events `totals` and `status`.
5. **B28/B29:** create Tilly picks and booking sends through the API; the gate is
   `apps/api/src/modules/approvals/gate.ts`. Add booking timer kinds to `TIMER_JOBS` with handlers.
6. **Storage buckets** do not exist yet; the file-deletion job maps tables to `avatars`, `takes`,
   `voice-notes`, `place-photos` and `posters` and records "not_found" until they are made.
7. **Before staging:** check which JWT signing the managed project uses. The API signs with the
   project's JWT secret (legacy HS256); a project on asymmetric keys needs the API registered as a
   third-party issuer.
8. **Product, small:** the 2-hour auto-confirm of the time is applied at the nudge and at the lock, not
   on its own timer (job_timers has no kind for it).

### Assumptions (made without asking)

1. New Plans start with "show who pitched" off: docs/product/04 (D13) says suggestions are anonymous
   by default, although B08's column default is on.
2. Flags the whole Plan can read never name a personal need (diet, faith, allergy, age, "not
   tonight", budget): they say "doesn't fit everyone's needs". The pitcher's private warning keeps the
   detail; when nothing can win, the help line names the blocking limit in general terms, as the spec says.
3. Open voting cannot be turned on after anyone has voted (B08 open item 12), and is off for groups over 12.
4. Google and Apple accounts are not linked to an existing account by email.
5. Sessions: access tokens 15 minutes, members 60 days from the last refresh, guests their latest
   Plan's date plus 7 days. Refresh tokens are single-use; reuse after 10 seconds ends the session, unless the same device
   asks again and nobody has used the new token yet (pxrefresh).
6. Money goes to the engine in major units (minor / 100), the same for prices and budgets.
7. Opening hours are read as `{"0": ["HH:MM-HH:MM"], ...}` with 0 = Monday in the city's time zone;
   anything else counts as unknown. An event that overlaps the Plan's window counts as open for it.
8. You can invite someone only if they follow you or are in a Crew with you; a start
   point needs the location consent; someone the organiser removed can't rejoin by the link.

### Founder decisions waiting (new)

- **How phone sign-in works (a change from plan/01 6.1, please confirm).** The plan says Supabase Auth
  sends codes through an SMS hook. B09 runs the code sign-in in the API instead and signs sessions
  with the project's JWT secret, so the limits per device and IP and the 5 tries are ours, phone
  numbers never sit in `auth.users`, and the shared stack's Auth settings did not change. The cost:
  sessions are the API's, not Supabase Auth's (the apps pass the API's token to `supabase-js`), and a
  managed project on the new signing keys needs the API set up as a token issuer. Options: keep this
  (recommended), or move to the Auth SMS hook (the limits per device would then need Auth's own).
- SMS provider and sender name (plan/00 accounts #12) and Google/Apple sign-in credentials (#15). Until
  then sign-in works with the mock provider only (fake numbers +254 000 ...).

### Review round 1 (three Opus reviewers: security and privacy, Plan and worker logic, scope and tests)

1 blocker and 10 majors, all fixed with a test that fails without the fix:

- Blocker: a crashed or failed job could collide with its waiting twin on the dedupe key, after which
  every worker pass failed and no deadline would fire. A twin now supersedes it.
- Majors: pitches withdrawn when their pitcher left after the lock (the winner vanished); a Plan where
  nothing could win was a dead end (now `reopenPlan`); events could never win (their time was checked
  against the whole window); no endpoint to confirm a lock without quorum or pick the other after a
  coin flip (now `confirmResult`, `pickOtherWinner`, and the tie message is in the result); anyone
  could pull a person into a Crew or Plan by following them; start points saved without the location
  consent; the per-IP sign-in limit could be skipped by signing in, and the proxy address could be
  faked; removed members could rejoin by the link; chat paging skipped messages written at the same
  moment (now pages by message ID); the budget flag showed the group that someone's cap was low; the
  privacy test never triggered a needs flag (now it does, and checks the warning and the group view).
- Minors also fixed: hand-over skips people who are out, a stale pitch by someone who is out gives way,
  withdrawing a pitch can complete the vote, a new deadline must be before the time and does not reset
  the extension, the time-zone offset is taken at local midnight, one set of vote words in results,
  pitch cards carry the place or event name and price, camelCase privacy settings, the Realtime status
  event has a schema, the client keeps unknown error messages, the gate re-checks the organiser or
  payer, the share-link preview says nothing when the link is off, the test log is no longer tracked,
  a real-shaped phone number in a test replaced.
- Minors left open: refresh-token reuse is caught one rotation back only; a push token moves to the
  account that registers it; the staff gateway header is required in production only; tokens keep
  working for direct database reads up to 15 minutes after sign-out; a number's limits can be spent by
  someone else (an hour's lock-out); the 2-hour auto-confirm of the time runs at the nudge and at the
  lock, not on its own timer.

### Review round 2 (two fresh Opus reviewers: security and privacy; logic, scope and tests)

1 blocker and 7 majors, all fixed with a test that fails without the fix:

- Blocker: the decision showed every pitch's travel times and member-score averages. In a two-person
  Plan one member could work out the other's start point (to about 500 m) and budget. The result now
  holds only place facts (quality, freshness, bookability), vote counts, rank and flags; the summary
  names a travel time only for groups of 4 or more.
- Majors: a shared Plan still counted as knowing someone, so an unanswered invite or a link joiner
  could pull people into Crews and Plans (now only "follows you" or a shared Crew); no cap on SMS cost
  (now a country allow-list, IPv6 counted per /64, company-wide hourly and daily caps that fail
  closed); a sensitive profile written straight through PostgREST without consent was used for
  matching (now ignored without a yes; the table policy itself is B08's, see open item 3); a re-opened
  Plan locked again at once on the old votes (re-open now clears votes, and `getResult` says "no
  decision yet" while open); pick-other left the old winner's words (now rebuilt with the engine's
  `pickOther`); fairness credits counted twice (not moved at all now: V1 in plan/02); totals, Realtime
  and the pitch list counted people who said "can't make it".
- Minors fixed: the 6-letter keycode join (docs/product/04 step 2, with its own guess limit),
  pick-other only for a two-way tie.
- Minors left open: the private pitch warning can be probed by withdrawing and re-pitching (60 an
  hour); consent and the write are in separate transactions for the sensitive profile and start point
  (a withdrawal landing in between can still save once); a deadline job that fails 5 times leaves the
  Plan open with no alarm; no nudges after a re-open; the "two workers" test would pass without
  SKIP LOCKED; B08's `plan_vote_totals` view still counts members who are out.

### Review round 3 (two fresh Opus reviewers; the last round allowed for a large workstream)

No blocker; 5 majors, all fixed with a test that fails without the fix:

- Live totals dropped a member's votes the moment they said "can't make it" (a round-2 change), which
  showed the group exactly how they had voted, and hid their pitch (so the winner could vanish after
  the lock). Totals now count every vote cast and every active pitch stays listed; the engine still
  leaves out-members out when it decides.
- The "nothing fits" line named the private limit ("budget", "allergies"). It now says "everyone's
  needs", naming only place facts (opening hours, group size).
- Anyone could fill the company-wide SMS cap and lock every member out of phone sign-in. The cap now
  applies only to numbers with no account; a whole IPv6 /48 gets a cap of its own.
- Pick-other ran the engine again on changed data and could move the win to a place that was never
  in the tie. It now swaps the two tied pitches in the stored result.
- Minors fixed: IPv4 addresses seen through an IPv6 socket count as themselves; "show who pitched"
  can't be turned on once anyone has pitched; a guest session lasts at most 60 days; the README's
  fairness line; a flaky sign-in test (test phone numbers could collide; now a run-wide counter).
- Minors left open: a member who leaves or is removed takes their votes with them (B08's foreign key
  cascades), so totals change at that moment; a pitch whose pitcher was removed after the lock stays
  listed after a re-open, and votes on it don't count.

**The review cap is reached (3 rounds).** Round 3's fixes are proven by tests (104 API tests, two
clean full runs) but were not re-reviewed. A fourth round would be the founder's call.

### Founder questions from the reviews (small, product)

1. **Votes of people who said "can't make it".** The live totals keep them (privacy: dropping them would
   show how that person voted), but the decision does not count them. So the group can see a vote that
   will not count. Fine as is, or show a neutral "some votes won't count" note?
2. **"Everyone can get there in under N minutes"** is shown only for groups of 4 or more (in smaller
   groups it tells everyone where someone starts). OK?

### Next

- Merge on the Mac after the one-line `packages/geo` build fix (open item 1).
- B12, B14, B18, B19 can build on `packages/contracts`; B28 and B29 on the approval gate and the
  worker's timer kinds.

### Founder said

- 30 Nov (B09 session): carry out B09 fully on `oracle/tonightly-api`; local stack on 54421-54424,
  API on 5185 only; contract tests, a whole-Plan integration test, mock SMS sign-in with limits, and
  tests that no endpoint leaks private needs or votes; Opus reviews until clean; commit and push after
  every step; never push `main`; stop only my own PIDs. Nothing else from Nilay in this run.

## 30 Nov 2026: B32 warehouse and analytics (done, ready to merge, on `oracle/tonightly-warehouse`)

The warehouse keeps our own history and builds the Monday numbers. Every night it copies what changed in the
database into Parquet files (people as pseudonymous IDs only), builds the facts, dimensions and marts in plan/02
section 13, checks them, sends six marts back to the database for the admin dashboards, and writes the scorecard
page from docs/product/13. Apps record events with one typed `track()`.

### What was built

| Part | Where | What it does |
| --- | --- | --- |
| Typed `track()` | `packages/analytics/` | 77 events: every one in the docs/product/18 tracking plan, plus `app_opened` and `onboarding_completed` (added for the retention and onboarding metrics), each with the only properties it may carry; batching, offline retry, a queue cap; the wire contract for `POST /v1/events`. 39 tests. |
| Event intake | migration `20261130120000_b32_warehouse.sql` | `private.track_events(account, events, 'client' or 'server')`: refuses anything off the plan, any screen off a fixed list, server-only events from a phone; swaps the account for its pseudonymous ID; area only, never a point. A trigger applies the same rules to direct inserts. |
| Export window | same migration | `wh_export`: 54 pseudonymous views (security barriers) read only by the role `tonightly_warehouse`, which can read nothing else. No names, contacts, free text, links, points or sensitive fields; field values as keyed fingerprints. |
| Deletion | same migration and the worker | Any account deletion (`delete_account`, Auth admin API, Studio) writes the warehouse tombstone and clears raw events at once; the worker removes the person from every lake file before the database marks it done. Purges by source and undo deletes (unsave, unfollow, leave a Plan, personalisation off) reach the lake too. |
| Marts | same migration | `mart_quality_by_area`, `mart_cost_daily`, `mart_source_reliability`, `mart_venue_reply_time`, `mart_place_momentum`, `mart_funnel_weekly` (43 scorecard metrics) and `warehouse_runs`: staff-only (ops and founder; curators read quality, reliability, momentum). |
| Weekly source reliability | same migration | Sets `sources.reliability` from the warehouse's proposal: at least 20 finished decisions, at most 0.15 per move, 0.05–0.98, once in 6 days per source under a lock, logged. |
| Warehouse worker | `services/warehouse/` | Python 3.12 and DuckDB in Docker. Nightly: audit-head copy and check (B08's open item), export, deletions, retention (events 24 months then daily totals), monthly compaction, build (14 dimensions, 20 facts and aggregates, 6 marts plus the scorecard mart), checks, privacy scan, publish, scorecard page. |
| Test world | `services/warehouse/fixtures/` | Loads the `@tonightly/fixtures` world onto B08's real tables and adds six weeks of activity with planted personal-looking text, in the private database `tonightly_b32` only. |

### Verified

- **Rebuild from zero on fixture data:** `bin/rebuild-fixtures.sh` then `bin/run.sh nightly` passes: 130 checks
  (row counts by key and version against the database, fact counts, grains, references, undo checks), privacy
  scan clean, marts published. `build --from-zero` gives the same rows (test).
- **No name, number or exact coordinate in any Parquet file:** the scan walks every value in every file; a test
  plants each kind of leak and proves the scan catches it; an integration test proves none of the planted names,
  phone numbers, Ask text, chat or booking notes reach any file.
- **Marts feed the admin dashboards:** the six marts are in Postgres after a run, readable by staff roles only
  (pgTAP).
- **Drills:** account deletion (the pseudonymous ID is in no file except the deletion ledger), vendor purge (no
  row from the source left, every place still has a current version), a long transaction open during the export,
  a write and an unsave during the run, personalisation turned off, reliability once a week.
- **Tests:** `bash services/warehouse/bin/test.sh` (about 75 s): 52 Python tests, and all database tests in
  `tonightly_b32`: B08's 14 files still pass (the coverage test now also covers the 7 new tables, 1,066
  checks) plus 96 new checks. `packages/analytics`: 39 tests, types and lint clean. Ruff clean.
- **Scorecard page:** served on 127.0.0.1:5188 and checked in a browser at desktop width (light) and phone
  width (dark); no sideways scroll. Preview stopped.

### Reviews

Three Opus rounds, two reviewers each (database and privacy; worker logic). The cap for this size is 3.

| Round | Blockers | Majors | Result |
| --- | --- | --- | --- |
| 1 | 0 | 15 | All fixed: free-text screen and occasion, guessable venue-phone fingerprints, reliability rule not enforced in the database, undo deletes never reaching the lake, check failing under live traffic, long transactions missed, retention dropping rows the database holds, daily totals double-counted, privacy-scan blind spots and false alarms, model files outliving a deletion, reliability counting undecided items, audit check cost growing nightly, six metric definitions, momentum baseline. |
| 2 | 0 | 3 | All fixed: views not security barriers (a planted function could read hidden rows), cut-off check under concurrent writes, compaction rewriting whole tables. |
| 3 | 0 | 2 (worker only; database clean) | Both fixed with tests that fail without the fix: cut-off off by one when a long transaction sets it; a withdrawn taste profile kept inside its gone marker. No fourth round (cap reached); a short verification round is cheap if the integrator wants one. |

### Open items (not blocking)

- **For B09 (API):** add `POST /v1/events` → `select private.track_events(<session user or null>, <body.events>, 'client')`,
  rate-limited by account and IP; re-export `packages/analytics/src/contract.ts` from `packages/contracts`; record
  server events (Plan locked, booking confirmed, Take posted…) with `'server'`. Schedule `bin/run.sh nightly` on the
  worker host, 00:00–06:00, after the retention sweep.
- **For B34 (environments):** the warehouse login (`create role warehouse_job login … in role tonightly_warehouse`,
  founder's yes), the lake on object storage, `WAREHOUSE_DATABASE_URL` and `WAREHOUSE_LAKE`; set
  `idle_in_transaction_session_timeout` for app and dashboard roles; consider revoking TEMP from PUBLIC (B39);
  the run lock uses `flock`, which may not hold on a network mount; the turbo test task for `@tonightly/warehouse`
  should not be cached.
- **For B35 (monitoring):** alert on a failed `warehouse_runs` row, a broken audit chain, and an old
  `oldest_open_transaction` in the run report.
- **For the integrator:** `pnpm-lock.yaml` gains two importer entries (the two new packages); the migration
  timestamp may need moving after B09's; `services/warehouse/bin/test-db.sh` builds a private database by copying
  the auth schema, Vault and default grants from the shared one (read-only), which other workstreams could reuse.
  `tonightly_b32` stays in the shared stack until merge; drop it then with `bin/test-db.sh drop`.
- **Small known gaps:** the privacy scan does not check map keys or international phone numbers stored as whole
  numbers; a long build number in `app_version` would be flagged (fails closed); a user's `_changed_at` could move
  back after the 7-year consent sweep (from about 2033); a re-created row inside a few milliseconds of a gone
  marker is caught by a check but needs a manual re-export. Scorecard metrics not computable yet: coverage against
  the curator's true list, crash-free sessions and app size (B35), live finds verified (B28), no-shows and false
  confirmations (B20), menus with allergens (B21).
- **Assumptions [A]:** Eid dates for 2026–2028 and Kenyan school terms in `calendar_ke.py` until gazetted; weeks
  start Monday, Nairobi time.

### Questions for Nilay

1. **Take authors in the warehouse.** Public Takes carry the author's pseudonymous ID, so someone with warehouse
   access who also opens a Take in the app could link that ID to a public profile and read that person's
   pseudonymous history. Keep it (author-level review metrics), or give authorship its own separate pseudonym?
2. **Personalisation turned off.** The warehouse now removes that person's whole taste history, including the
   12-month daily snapshots. Is that what you want, or should snapshots from before the withdrawal stay?
3. **Raw events and consent.** Events are recorded on legitimate interest (docs/legal/08, P27) whether or not
   personalisation is on. Confirm with the advocate.

### Founder said

- Nothing new from Nilay in this session.

## 30 Nov 2026: B25 search, feeds and ranking v1

Branch `oracle/tonightly-ranking`, server session. **Done, reviewed in 3 rounds, ready for the
integrator's review.** Not merged. Details in `packages/ranking/README.md`.

### What was built

- **Search** for places and events, in Postgres: full text (English stems and whole words,
  accent-blind), typo-tolerant names, tags, venue types, opening hours, prices, areas, every chip
  in docs/product/03 B1 to B4, and meaning search through an embeddings provider interface. A light
  parser reads "rooftop in Westlands under 2k", "open now", "tonight".
- **All 12 MVP feeds** from docs/product/05 with their formulas, mix rules and cold start. Weights
  are in `app_config` and change without a release.
- **Hard limits always apply** (allergies, diet and faith, age, "not tonight", budget cap, group
  size), from the person's profile or every member of a Plan who is in. A request can add limits,
  never remove them.
- **Taste from onboarding** (persona and taste tiles), the **embeddings job** (free local embedder
  now; the real model after the bake-off), the **Trending job**.
- Four migrations, all named `b25`: `supabase/migrations/20261201120000` to `...120300`. Schema
  `ranking` is for the service key only. One index each was added on `places` and `events`.

### Done criteria

| Criterion | Result |
| --- | --- |
| p95 under 300 ms on 10,000 places and 5,000 events, on the server | One call at a time: 214 and 217 ms. Four at once: 280 ms (server load 6) and 414 ms (load 9.9 from other sessions). **To re-check on staging.** |
| Hard limits always filter | Every fixture person and Plan, search and all 12 feeds, checked by an oracle that reads the raw tables. No breaks. |
| Relevance on 50 Nairobi queries | 50 of 50, plus 10 trap queries (60 of 60), with and without the embedder. |
| Cold start as specified | Tested: new person, follows nobody, new place, personalisation off. |

Tests: 45 unit, 37 database, 61 SQL checks. B08's 1,575 checks still pass with these migrations.

### Reviews (Opus, two reviewers: safety and spec)

| Round | Blockers | Majors | Result |
| --- | ---: | ---: | --- |
| 1 | 5 | about 25 | All fixed, each with a test |
| 2 | 0 | 1 | Fixed |
| 3 | 0 | 1 | Fixed |

Round 1, in short. A minor could make themselves older by sending a future date. Events at 18+
venues reached minors. Friends applied no hard limits. "Not tonight" was ignored for events.
Members who had said they were out could use a Plan. This weekend dropped Saturday and Sunday
daytime. Browsing by area chip only looked near you. Paging repeated cards. Prices were misread
("up to 100 guests" became KES 100). A purge took twice as long. Pausing a source left stale text
searchable until the worker ran.

Round 2: one bad team collection could break For You for the whole city. Round 3: a purge could
deadlock with the worker. All fixed.

Minors left open, for later workstreams:
- Page views are not trust-filtered for Trending.
- Allergen facts follow the latest venue-confirmed menu even when a newer, unconfirmed menu exists.
- `is_bulk` can go stale after a venue claim adds data without changing a place column.
- Two embedding jobs can run at once (no lock), and taste vectors are made only once.
- `tonightEnd` in TypeScript assumes UTC+3.
- Some secondary scores are fixed numbers, not settings: the This weekend deal score and the
  collections listing.
- The benchmark's "far-away area chip" job sends no area.

### Running

Nothing. My databases in the shared stack are `tonightly_b25` and `tonightly_b25_scale` (made by
`packages/ranking/scripts/db-create.sh`). Drop them when B25 is merged. The shared `postgres`
database was only read: the load test copied open-data places from it, read-only. Nothing was reset.
No preview server was started.

### Next

1. Integrator: review and merge. The lockfile changed: `@tonightly/ranking` with `pg`, `tsx` and
   `fast-check`.
2. B09: copy the shapes in `packages/ranking/src/types.ts` into `packages/contracts`. Add the routes
   `GET /search`, `GET /feeds/:feed` and `POST /me/taste/onboarding`. Schedule the worker jobs:
   `ranking.refresh_dirty()` every minute, `ranking.refresh_momentum()` hourly, the embeddings job.
   Connect as `service_role`.
3. Re-run `bench/bench.ts` on staging once B34 sets it up.
4. B08/B11: add the area aliases the parser misses: Upper Hill, "Westy", Eastleigh.

### Questions for Nilay

1. **Signed-out visitors and 18+ places:** shown with an "18+" flag (now), or hidden until sign-in?
2. **All-ages events at 18+ venues:** the venue's limit wins now, so an all-ages matinee at a bar is
   hidden from under-18s. Keep that, the safe choice?
3. **Right Now with unknown hours:** shown after the places we know are open, flagged (now), or left
   out? Open data has no hours yet, so leaving them out would empty Right Now until discovery fills
   hours in.
4. **The embedding model:** pick one at the bake-off. The free local embedder works but finds shared
   words, not meaning. A paid provider is roughly one call per thin search plus a nightly job (cost to
   be priced at the bake-off; nothing bought).

### Founder said

Nothing new from Nilay in this session.

## 30 Nov 2026: B21 admin console and verification queue (done, on `oracle/tonightly-admin`)

Full hand-over: `apps/admin/README.md`.

### Done

- `apps/admin`: Next.js 16 on port 5186. Screens X1–X11 (verification queue with daily spot checks,
  places with field sources, merge and split, events and the recurring table, claims, moderation and
  appeals, takedowns with the 24-hour clock, agents and pause switches, bookings desk, data quality,
  cost and breakers, sources with risk, opt-outs, the review-text and vendor switches and the kill
  switch), plus the activity log and staff roles.
- Staff sign-in: work email, then a one-time link or code. Every page and action checks the staff
  role. A member, or a suspended staff account, is refused. A second factor (TOTP) is required in
  production. In production the console accepts only requests carrying the access gateway's verified
  token.
- One new migration, `supabase/migrations/20261202170000_b21_01_admin_actions.sql` (renamed on merge from 20261130230000 so it sorts after B24, B31, B22 and B30). It adds 25 staff
  actions as database functions, callable by the service key only. Each one checks the role, locks
  the row, checks its state and writes one audit row in the same transaction. It also adds four
  staff-only read views.
- The console has no service key and writes no table itself. The contract is
  `apps/admin/src/contract/admin.ts`, for `packages/contracts`. A local stand-in plays B09's
  `/admin/actions` endpoint and is refused in production.
- Done line, verified:
  - **F-11 passes in Chromium:** all six steps in `tests/e2e/flows.ts`, every role's screens, and the
    member refused.
  - **60 fixture items cleared from the keyboard** in 35 s of console time: median 0.5 s per item,
    worst 1.5 s.
  - **Every admin action is logged:** a database test counts one audit row per action, and the audit
    chain stays whole.
  - **No sensitive data on any screen:** no person's phone, email, date of birth or allergies (browser
    test), and reads never name a sealed column (unit test).
- Tests: 21 unit, 99 database (each test file rolled back), 13 browser.
- B08's own pgTAP suite with and without this migration: 1,024 coverage checks with it, 1,008
  without, and every other file identical (`apps/admin/scripts/b08-suite.sh`).
- Reviews (Opus), three rounds, the cap for a large workstream:

  | Round | Blockers | Majors |
  | --- | --- | --- |
  | 1 | 1 | 8 |
  | 2 | 0 | 6 |
  | 3 | 0 | 4 |
  | Check of the round 3 fixes | 0 | 2 |

  All are fixed, each with a test.

### Changes outside the console, for the integrator to review at merge

- The migration redefines B08's `private.is_staff` (same name, arguments and grants). Every staff
  policy now also needs:
  - an active account;
  - for any sign-in token, the second factor (`aal2`).

  Local stacks switch the second-factor part off with app_config `admin.require_aal2 = false`
  (`pnpm --filter @tonightly/admin db:apply` sets it). Never set that row in staging or production.
- It adds guard triggers on `places`, `events` and their source tables. A listing removed by a
  takedown stays removed, and gains no new outside content from loaders or jobs.
- Asks, one line each, are in the README:
  - The local email template shows a link, not a code, so locally staff sign in through
    `/sign-in/link`. The template change, and adding 5186 to the redirect list, is a config line.
  - Turn TOTP on in staging and production.
  - The gateway settings.
  - B09: `/admin/actions`, and `iss` in `Db.asUser`.
  - B26: write the queue that the console works (`verification_queue` + `candidates`).

### Shared local database

- It was not reset. I applied this branch's migration and demo rows (`pnpm seed`) while working. At
  the end I took both back off (`db:unapply`, `seed --remove`), so other sessions see plain B08.
- What stays, because those tables are append-only by design:
  - the audit rows from the preview;
  - two demo places set to `removed`.
- B08's suite on the shared database still fails 002 (2 checks) and 014 (1 check), with or without
  B21. These come from the Nairobi places; B08's tests expect an empty database.

### Running now

Nothing. The preview on port 5186 is stopped.

### Open

- Splitting an automatic merge restores only the hidden record.
- Social-handle opt-outs do not reach B02's list.
- Platform requests have no marker in `takedown_requests`, so staff escalate them.
- Two-factor enrolment is a founder step with the auth provider.

### Next

- Merge on the Mac after the integrator reviews the two B08 touches above.
- B09's admin endpoint replaces the local stand-in.
- B26 feeds the queue.

### Founder said

- Nothing from Nilay directly in this run.

## 30 Nov 2026: Fable review of B08 (schema v1, row-level security, audit)

**Ready to merge: yes.** The review found 1 blocker and 9 major issues. All ten are fixed, each with
a test that failed first. `supabase db reset` builds from zero and **1,575 checks pass** in 14 pgTAP
files (was 1,403 in 7). Not merged into `main`.

| Severity | Found | Fixed | Open |
|---|---:|---:|---:|
| Blocker | 1 | 1 | 0 |
| Major | 9 | 9 | 0 |
| Minor | 37 | 12 | 25 (handovers and one founder decision, listed below) |

### What was wrong, and the fix

Each fix is a new migration (`…b08_15` to `…b08_21`). No migration from before the review was edited.
Four older tests were adjusted where they relied on the old behaviour (refunds adding up to 150% of a
payment, the account ID in the warehouse tombstone, a purged source writing again, table-level read rights).

| # | Severity | What a person would have seen | Fix |
|---|---|---|---|
| 1 | Blocker | Any signed-in user could break the profile list and people search for everyone, signed in or not, with one write: a privacy setting that was text instead of yes or no. | Privacy settings have a fixed shape. The profile view no longer fails on a bad value. |
| 2 | Major | A user could point their profile photo at any file. Account deletion tells the API to delete that path, and a signed link is built from it, so a user could have aimed it at another person's file. | A profile photo must be a file in the user's own folder (`<user id>/…`). |
| 3 | Major | The whole Plan can read `plan_results` and a pitch's hard-limit flags. The Huddle engine's full result holds each member's vote, budget fit and travel time, and who failed a limit. Stored as it comes, it would show the group every vote (even with anonymous voting) and private needs. | Those columns refuse per-member keys and any member's ID. The worker stores group-level parts only. |
| 4 | Major | A purged vendor could come back. A load still running during the purge, or the vendor's next run if its adapter did not check the flag, put its places back on the public map after the purge report said they were gone. | A paused, opted-out or purged source cannot write a new row anywhere. A purge waits for a running load, then removes what it wrote. |
| 5 | Major | A venue's own answer was lost on the next bulk reload: the page showed the bulk value again. | Only the columns a statement changes count as that writer's. Winners are put back after every direct write. |
| 6 | Major | A routine update (for example `last_seen`) copied a venue's or vendor's value and stored it as Overture's. A purge or takedown of the real source then left the value behind under another name. | Same fix as 5. A purge now leaves no copy. |
| 7 | Major | Account deletion through the nightly sweep (the normal way) threw away the list of files. Profile photos, voice drafts and Take photos stayed in Storage for good. The 7-day draft rule, hard-deleted Takes, the poster rule and a purge lost their files the same way. | Triggers queue every dropped file in `storage_deletions`. No job can forget. |
| 8 | Major | The warehouse was told to remove a deleted user by account ID. It only knows pseudonymous IDs, and the key is deleted with the account, so it could never find the rows. | The tombstone carries the pseudonymous ID. |
| 9 | Major | If one account failed to delete, every other deletion stopped too, that night and every night after, with no alarm, and the 14 days would be missed for everyone. No such account exists today; one later table that points at `users` with no delete rule would create it. | Each account is deleted on its own. Failures are logged and counted in the sweep report. |
| 10 | Major | Refunds on one payment could add up to more than was paid when two requests arrived together. | The database locks the payment and refuses a refund that passes the amount paid. |

### Smaller things fixed (12)

- A payment intent can now be prepared before the tap, as B23's flow needs (the approval was required
  at creation, which forced a made-up ID). It cannot pass the tap without an approval.
- A payment claim that loses to an open prompt returns no row, as the README says, not an error.
- One open prompt per payer also holds for a payment with no target row.
- A deletion date can be at most 13 days ahead and cannot be pushed back.
- `private.overdue_promises()` lists late deletions, data requests, file deletions and takedowns.
- The takedown clock cannot start in the future or be moved later.
- Who claimed a place, who uploaded a place photo and which staff member checked a venue change are
  no longer readable by the apps. `places.is_claimed` shows the badge.
- Length limits on text a user writes straight into the database.
- Plan settings that decide who sees what must be real yes/no values.
- Deletion also clears booking notes and the contact on kept event submissions, ends open venue
  claims, and removes Plans and Crews with nobody left.
- Analytics rows dated far ahead (a wrong phone clock) now expire after 30 days.
- The service key can read the ranked waitlist view.

### Checked and found sound

- **Grants.** The app roles can call only the two map reads and the yes/no policy helpers. Every
  security-definer function pins its search path. The service key can call only the listed jobs.
- **Row-level security.** Private needs, votes, the pitcher, sensitive profile, party address and phone
  numbers do not leak across Crews or Plans through the tables, the views or filters.
- **Audit chain.** The service key cannot edit, delete, truncate, reorder or add a trigger. Edits,
  gaps and a missing tail are detected. 20 sessions writing at once leave no gap. The database owner
  can still rewrite a chain; only the outside checkpoint catches that (known, B32/B35).
- **Payment claims.** With 20 real sessions at once, exactly one claims the intent and spends one
  tap, and exactly one claims a refund for sending (`supabase/scripts/concurrency-check.sh`).
- **Review-text switch, retention steps, takedown deadline, site forms.** Work as described.

### Measured

- Nairobi import on the fixed schema: 57,837 places, 533,007 field values. First load 1 min 43 s
  (1 min 35 s before the review). Re-import 42 s (65 s before), with no duplicate values.
- The second pass on the fixes found four things, all corrected: a slow per-row check on bulk loads,
  Plan settings that could be misread as text, an unclear error for a non-object privacy value, and
  a party being removed with its host although guests had answered.

### Open, for other workstreams (not blockers for the merge)

1. **Nothing schedules the nightly sweep yet.** Account deletion within 14 days depends on it. The
   worker (or pg_cron, free) must run `private.retention_sweep()` nightly, check
   `private.overdue_promises()` daily and drain `storage_deletions`.
2. **B09:** the service key skips row-level security, so it must apply the review-text switch itself
   (`private.review_text_on`). Keep transactions that write audit rows short and in a fixed order.
3. **B09 and apps:** name columns when reading `places`, `place_photos` and `venue_changes`. User
   files live under `<user id>/`.
4. **Worker (Huddle):** store group-level score parts only. The database refuses the rest.
5. **Loaders (B26, B27):** a stopped source gets error `55000`. Treat it as "stop".
6. **B32:** a `user` tombstone carries the pseudonymous ID.
7. Takes still show `plan_id`, verification evidence and weight to everyone. B09 should decide
   which columns the apps need.
8. A claim that returns no row does not say why (lost the race or tap refused).
9. Events have no per-field provenance: after a purge an event that another source also saw keeps
   its merged text until B26 re-publishes it. A hidden vendor-only place keeps its name and location
   in the hidden row.
10. `places_history` gains one row per place on every re-import. Watch its size.
11. A place with bookings or venue changes cannot be hard-deleted; merges must hide, not delete.
12. Smaller, access: a soft-deleted Crew's member list is still visible to its members for 14 days;
    Takes on a hidden place stay readable; venue staff also see bookings the user made themselves
    (call or walk-in routes); a co-host counts as host before their join is approved; turning open
    voting on later shows votes cast while it was off; a suspended user can still edit their profile.
    These are API rules for B09.
13. Smaller, data: the opt-out check treats `_` and `%` in a pattern as wildcards (false alarms only);
    a user can add any number of notification settings rows; the site forms' overall limit (60 a
    minute) lets a flood block the takedown form (B05 accepted this); the waitlist rule deletes the
    whole list 90 days after the first city launches (fine while Nairobi is the only city); review
    excerpts' planned end of life (12 months after launch) is not a sweep step yet; a column added
    to an audit table later is not covered by its hash; never store a shared file (a default
    avatar) in a file-path column, or it is deleted when its last user changes photo.
14. Smaller, set-up: the service key can read the contact key from Vault directly (Supabase grants
    this), so the key is not hidden from a leaked service key; the v0 to v1 migrations assume no v0
    Plans or votes exist (true everywhere today).

### Founder decisions (unchanged, plus one)

- Still waiting: vendor review text in Kenya, waitlist retention, takedown record retention, M-Pesa
  transaction codes, launch areas (see the B08 section below).
- New, small: a site claim keeps the claimant's name after the contact is deleted at 12 months.
  Say whether the name should go too.

### Founder said

- 30 Nov: review B08 independently and hard; a failing test first for every blocker or major; fix
  in new migrations; run reset and tests until clean; second pass on the fixes; commit and push
  after each fix; write this section; do not merge into `main`.

## 30 Nov 2026: B08 schema v1, row-level security, audit (done, on `oracle/tonightly-schema`)

Fable review done (section above): ready to merge. Details for developers: `supabase/README.md`.

### Done

- **Schema v1 = `plan/02` as 14 new migrations** on top of B01's v0 (v0 extended in place, so the
  Overture import and the web map keep working). 124 tables in `public` (plus daily analytics partitions) and `pseudo.pseudonym_keys`.
  `supabase db reset` builds from zero.
- **Safe by default.** Row-level security on every table; the app roles get no table or function
  rights unless granted on purpose (Supabase's automatic grants are off for migrations). Signed-in
  users write only their own profile, sensitive profile, saves and notification settings; the public
  site key only inserts into its four forms. Everything else goes through the API.
- **Who sees what** follows `plan/01` 6.2: members-only Plans, owner-only private needs and sensitive
  profile (no staff access), own vote plus totals (`plan_vote_totals`), hidden pitcher
  (`plan_pitches`), venue view of bookings (`venue_bookings`), payer and organiser for payments,
  host and accepted guests for parties (never the address), staff roles for queues and logs.
  Public profiles hide people who chose "hide from search" and web guests, except from people
  they share a Plan or Crew with.
- **History** twins for the eight **H** tables. **Audit tables** (`agent_actions`, `booking_events`,
  `payment_events`, `audit_log`) are append-only and hash-chained; positions are handed out under a
  lock; `private.verify_chain` finds gaps and edits; daily checkpoints for a copy outside the database.
- **Data jobs:** purge by source (with per-field provenance and winning values, also reaching B02's
  discovery store), review-text switch (read time, at once), retention sweep (every "kept for" rule,
  each step isolated), account deletion (**within 14 days**, reg. 12 of the Data Protection (General)
  Regulations 2021, per the legal review), data export, opt-out check.
- **Payments (B23):** tables match `services/payments`; the two conditional claims it asked for:
  `private.claim_payment_intent` (created → prompt_sent with the tap spent in one step) and
  `private.claim_refund_send` (only one worker can claim a refund for sending). Plus payer pauses and
  the transaction-reference vault.
- **Folded in:** B05's site forms (waitlist and site claims, events and takedowns; contacts encrypted
  on arrival with a Supabase Vault key; B05's spam limit), B02's discovery queue and history (same
  names), B11's 88 area shapes (nine launch areas as drafts, 79 wards, CC BY 4.0 with attribution).
- **Seeds and settings:** Nairobi, areas, 44 categories (the 10 plus Everyday, with subcategories),
  53 tags (Respia 2020 vocabulary plus the research's cross-cutting tags), 39 `app_config` launch
  values from `plan/03` (caps, booking timers, deposit limits, verification thresholds for Nairobi,
  takedown clock, feature flags).
- **Tests:** 14 pgTAP files, **1,575 checks, all pass** (`supabase test db`; 7 files and 1,403 checks before the Fable review). The coverage test tries
  every table and view as a signed-out visitor and as a signed-in stranger (insert, update, delete,
  read) and pins the grant matrix; the rest test members, organisers, hosts, venue staff and each
  staff role row by row. **Purge drill passes** on fixture data: the vendor's rows are gone
  everywhere, shared places keep their other values, vendor-only listings are hidden, the map and
  pages still load.
- **Real data check:** `pnpm import:nairobi` loads 57,837 places on schema v1 (same counts as B01) in
  about 1 min 43 s, re-run 42 s (B01: 25 s; the extra time is per-field provenance, 533,007 field values).
- **Review:** Opus, three rounds. Round 1: 10 majors, 12 minors. Round 2: 4 majors. All fixed.
  **Round 3 clean** (no blocker or major).

### Running now

- Local Supabase stack on `jenga-cloud` (127.0.0.1:54421 to 54424), on schema v1 with the Nairobi
  places loaded. No preview servers.

### For other workstreams (outside `supabase/`, so not changed here)

1. **Ingest (`services/ingest`):** delete `tests/test_rls.py` (v0 rules; its own docstring says B08
   replaces it): its 4 tests error on v1, the other 27 pass. In `load.py`, add
   `set_config('tonightly.source', 'overture', true)` to the load transaction; without it, a place that
   later gets a second outside ID (for example a Google place ID) refuses Overture updates.
2. **`packages/core` types** still describe v0. Renames are listed in `supabase/README.md`
   (for example `display_name` → `first_name`, votes `love`/`in`/`maybe`/`pass`).
3. **B09 API:** use `private.use_approval` with the exact details to send, the payment claims, and
   `tonightly.actor` when acting for a user. Account deletion: set `users.deleted_at` (at most 13 days
   ahead); the nightly sweep completes it and queues the files in `storage_deletions` for the worker.
4. **B26 discovery go-live:** set `discovery_sources.source_ref` for every source; publish into
   places, events and venue changes; re-merge items a purge sends back to `pending`.
5. **B32/B35:** a daily job that copies `private.audit_checkpoint()` and `audit_anchors` outside the
   database from go-live, keeping every copy. Until then the audit chain does not protect against
   the database owner.
6. **B25:** vector indexes on `places.embedding` and `events.embedding` once the embedding size is
   chosen.

### Assumptions (made without asking)

1. Rows in `places` are publications, so new places default to `live` (raw finds wait in
   `candidates`); events and deals default to `candidate`.
2. A row's `id` in `users` is the auth ID. Phone numbers are encrypted by the API (`phone_enc`) with a
   salted hash; the sensitive profile is protected by owner-only access and disk encryption, not
   column encryption (the owner must be able to write it directly).
3. Proof records outlive the account with a bare ID that links to nothing: consents, approvals,
   payments, venue claims, data requests, agent actions and staff decisions.
4. Data requests are due in 7 days by default; a deletion can never be due later than 14.
5. Soft-deleted Takes and Crews are hard-deleted after 14 days. A purge removes every old version of
   each touched listing, not only the purged source's values (simpler and safe for takedowns).
6. Pausing a source clears its values from places at once but does not hide places (unpausing
   restores them); a purge hides.
7. Site contact details are encrypted with a key held in Supabase Vault and created by the first
   migration in each environment.

### Founder decisions waiting

- **Vendor review text in Kenya** (`vendor_review_text`, `country:KE`): set **off** until you decide
  (the data plan recommends on in closed beta, off at public launch).
- **Waitlist retention:** plan/02 says 90 days after launch unless they joined (built); B05's privacy
  page says 12 months. The page should match before launch.
- **Takedown records:** plan/02 keeps them 7 years as proof (built); B05's page says 12 months. Built
  as: the record stays 7 years, the requester's contact is deleted 12 months after closing.
- **M-Pesa transaction codes for reversals** (B23 question 1): built as an encrypted vault kept 30
  days; drop it if refunds go through the partner's own reference.
- **Launch areas:** the nine shapes are B11's drafts; they need your check on the map (decision 17).

### Next

- Merge on the Mac (the Fable review is done and clean).
- The handovers above and the open list in the Fable review section.

### Founder said

- Nothing from Nilay directly in this run. Orchestrator notes during the run: account deletion within
  14 days (legal review, reg. 12); payment intent and refund-send claims must be conditional updates.
  Both are built and tested.

## 30 Nov 2026: B01 code skeleton and Nairobi places import (done, on `oracle/tonightly-skeleton`)

### Done

- **Monorepo:** pnpm workspaces + Turborepo. `pnpm install && pnpm dev` starts the web app
  (http://127.0.0.1:5180) and Expo web (http://127.0.0.1:5181) together.
- **Database:** local Supabase (Postgres 17, PostGIS, pgvector, Auth, Storage, Realtime, Studio).
  Schema v0: `places`, `place_sources` (licence and attribution per row), `events`, `users`,
  `crews`, `crew_members`, `plans`, `pitches`, `votes`, `takes`, `saves`, with row level security
  and `first_seen` / `last_seen`. Every port is bound to 127.0.0.1 (checked by `pnpm db:start`).
- **Nairobi import:** `pnpm import:nairobi` loads every Overture place in the Nairobi box
  (release 2026-11-18.0) in about 25 seconds. Reruns update in place and keep `first_seen`.
- **Web:** Nairobi places on a MapLibre map (OpenFreeMap tiles, free, no key), clustered and
  coloured by category, list of places in view, search by name, filter by category with counts.
- **Mobile:** Expo SDK 58 + expo-router. Boots to the "Tonight" home screen in brand colours and
  fonts, light and dark, with live place counts. iOS, Android and web bundles build.
- **Packages:** `@tonightly/tokens` (from `brand/tokens.json`, for React Native and CSS variables),
  `@tonightly/core` (shared types Place, Event, Crew, Plan, Pitch, Vote, Take, and the API client).
- **Checks:** `pnpm check` runs lint, type-check and tests in every package: 14 of 14 pass
  (tokens 4, core 4, web 5, mobile 3, ingest 31: category rules, a transform and load test on a
  small fake fixture, and row level security tests as signed-in users).
- **Review:** one Opus review round found 2 majors (category mapping against the research
  taxonomy; security rules let a user put a plan in someone else's crew and vote on pitches they
  can't see) and 7 minors. Both majors and 6 minors are fixed; the pin payload size is a known limit
  (item 8 below). Round 2 was **clean** (no blocker or major); its small points are fixed too
  (sports fields and bridges to Everyday, flea markets to Family, events can't be Everyday).
- **Merged `main` into the branch** (product docs, data plan, build plan, B03 Huddle engine) so the
  mapping could follow the research. `packages/huddle-engine` is left out of the pnpm workspace;
  merge train 1 (B07) adds it.
- READMEs in each app, package and service, and in `supabase/`.

### Nairobi place counts (Overture 2026-11-18.0)

| Category | Places |
|---|---:|
| food | 3,040 |
| hospitality (shown as "Stays") | 1,367 |
| wellness | 1,345 |
| culture | 1,220 |
| drinks | 817 |
| nightlife | 573 |
| events | 323 |
| family | 313 |
| getaways | 163 |
| business | 10 |
| other (shown as "Everyday": shops, services, offices, salons, sports fields) | 48,666 |
| **total** | **57,837** |

Business is small on purpose: in the research it means expos, conferences and meetups, so from
Overture it only gets the venues (10 coworking spaces). Business events come from discovery (B02).

Licences: 57,251 places CDLA-Permissive-2.0 only; 366 also CC0-1.0 (AllThePlaces); 220 also
Apache-2.0 (Foursquare, attribution kept).

### Run it

```bash
pnpm install
pnpm db:start          # local database, 127.0.0.1 only
pnpm env:local         # writes .env.local files with the local URL and keys
pnpm import:nairobi    # load Nairobi places
pnpm dev               # web on :5180, Expo web on :5181
pnpm check             # lint, type-check, tests
```

### Running now

- The local Supabase stack is still up on `jenga-cloud` (ports 54421 to 54424, 127.0.0.1 only)
  with the Nairobi places loaded, so the next workstream can use it. Stop it with `pnpm db:stop`.
- No preview servers are running.

### Assumptions and choices (made without asking, as the brief said)

1. **Categories.** The 10 follow the research taxonomy (merged from `main` mid-run). Places that fit
   none of them go to an 11th value, `other` (84% of places), shown as "Everyday" and switched off
   on the map by default. Salons, barbers and tattoo parlours are `other`, not wellness. Tour-operator
   offices are `other`, not getaways. Markets are family. Party and event vendors are `other`.
   Getaways by drive time cannot come from a place's type; that is later work. The Overture
   category is kept as `subcategory`, so a remap loses nothing.
2. **Field names.** Schema v0 keeps the brief's names (plus `locality`, `country`, and on
   `place_sources` `attribution` and `release`). `plan/02-data-model.md` says schema v1 (B08)
   extends v0 with per-field provenance, `place_external_ids` and `last_verified`, so I did not
   build v1 here. `users.home_city` was dropped: location needs consent and a private table (B08).
3. **Ingest runs in Docker.** The server has no pip. Installing `uv` or pip on the host was blocked
   by the permission check, so the Python 3.12 + DuckDB worker runs in a `python:3.12-slim`
   container (`services/ingest/bin/run.sh`). Only Docker is needed on any machine.
4. **Host changes.** pnpm 12 is enabled through corepack (`~/.local/bin/pnpm`). Playwright uses the
   Chromium already in `~/.cache/ms-playwright` for page checks (`scripts/page-check.mjs`).
5. **Supabase ports.** The Supabase CLI publishes on 0.0.0.0 by default. `pnpm db:start` creates
   the Docker network with a 127.0.0.1 bind first and stops the stack if anything is exposed.
   Ports moved to 54421–54424 so they do not clash with other projects. Edge functions and the
   analytics container are off.
6. **Open or closed.** Overture gives an operating status for only 407 places; the rest are stored
   as `unverified`. Permanently closed places are kept but not shown.
7. **Versions.** TypeScript 6.0 (typescript-eslint does not support 7 yet), ESLint 9, React 19.3.0
   pinned for web and mobile (what Expo SDK 58 expects), Next.js 16, MapLibre GL 6.
8. **Map payload.** The web app loads all 57,837 pins at once (3.4 MB gzipped). Fine for Nairobi;
   move to vector tiles before adding more cities.
9. **Expo on the server** binds to 127.0.0.1 (`--localhost`). On the Mac, `pnpm --filter @tonightly/mobile start`
   serves phones on the same network. The Hermes compiler has no ARM Linux build, so a native bundle
   check here needs `--no-bytecode`; a Mac does not.
10. No keys were used or needed. `.env.example` has empty slots for Google Places, the AI model,
    booking and ticket partners and a maps vendor.

### Next

- Spot-check about 100 Nairobi places against reality, as the research asked. Signals to watch:
  2,889 places have no Overture category, and 960 "historic sites" look noisy.
- Merge OpenStreetMap for Kenya (ODbL share-alike needs its own table; see the data plan).
- Mark places that drop out of a new Overture release; schedule a quarterly re-sync.
- Build plan (Fable) may change the stack; the code is split so apps, packages and services move
  separately.
- Sign-in and the first group flow (crews, plans, pitches, votes) on top of schema v0. For the
  crews brief: schema v0 lets a crew owner add any user directly; members should accept an invite
  first (consent).
- Google Places live look-up by place ID (needs a key; Google bills per call, so the cost needs a
  decision by Nilay).
- CI for `pnpm check` (GitHub Actions minutes on a private repo are limited on the free plan).

### Founder said

- 29 Nov: "Carry out B01 fully. Commit and push the branch after every finished step. Record
  anything Nilay says in a Founder said section of STATUS.md."

## B02 discovery pipeline (branch `oracle/tonightly-discovery`, 30 Nov 2026)

### Done and working

- `services/discovery/`: Python 3.12 package (uv, pytest). 71 tests pass offline in about 2 seconds.
- Six adapters behind one interface (`fetch() -> list[RawItem]`), each recording source, URL, licence and fetched_at:
  - Luma city and calendar iCal feeds. **Live:** the public Nairobi city feed returned 9 real events.
  - Generic iCal and RSS/Atom feeds. **Live:** one public Luma organiser calendar read through it.
  - schema.org Event and LocalBusiness JSON-LD from a seed list. **Live:** two public Luma event pages read.
  - Vendor import in Apify Google Maps format, from a JSON file.
  - Poster to event: interface, stub reader, output checks, second pass.
  - User, venue and promoter submissions.
- Normaliser to the Event and Place shapes in docs 16 and 08 (KES, 10-category taxonomy, age limit, area, source links, our own one-line description).
- De-duplication with merge records that keep every source link and can be undone. On fixtures, one party seen on Luma, the venue's calendar and a ticket page becomes one event with 3 sources.
- Confidence score exactly as in doc 16, plus recency, and the publish / human check / reject rules, including every "always human" case in doc 16.
- Freshness re-check job (cancelled, sold out, moved, removed, closed), the doc 16 schedule, the stale rule, and `last_checked` on every item.
- Takedown (item, domain, URL, venue, organiser) that hides the item and its sources at once and adds the target to the opt-out list; vendor kill switch (`purge-source`).
- SQL for the sources, items, item sources, merges, queue, history, opt-outs, takedowns and re-checks tables in `services/discovery/sql/`. Applied twice without errors on Postgres 17 with PostGIS (the Supabase image already on the server, in a throwaway container).
- CLI: `discovery run --source luma --city nairobi --dry-run` prints what would be published, queued or rejected. Also `recheck`, `queue`, `resolve` (including merging a duplicate), `undo-merge`, `takedown`, `purge-source`, `sources`.
- `services/discovery/README.md`: adapters, scoring, freshness, takedown, how to add a source.

### Results

- Offline, all adapters (`--fixtures tests/fixtures --now 2026-12-03T09:00+03:00`): 27 raw items, 24 records, 2 merges. 2 published (0.97 each: a party seen on 3 sources, a restaurant whose own page agrees with the vendor), 17 to a person, 5 rejected or held. robots.txt block, bot-check page and opt-out all honoured.
- Live, Luma Nairobi (30 Nov): 9 events, all to a person, because a new source's first 20 items always go to a person. Score 0.68 to 0.72. Hosts who may be private people are withheld.

### Reviews (repo rule 7: repeat until clean)

- Round 1 (Opus): 2 blockers, 5 major, 7 minor. Blockers: a purged source came back on the next run; the next run could undo a re-check (a "moved" event could go live without a person). All fixed.
- Round 2 (Opus): 3 major, 3 minor, all from round-1 fixes (reinstated events stuck as cancelled, the "merged" resolution, one bad form field stopping a run). All fixed.
- Round 3 (Opus): clean, no blocker or major. Its 3 minor points are fixed too.
- Every finding has a regression test in `services/discovery/tests/test_review_regressions.py`.

### Stubbed

- **AI poster reader:** no AI key. `StubPosterReader` reads saved readings. Plug in a real model via `PosterReader.read()`.
- **Vendor data:** no vendor key or account. The adapter reads an Apify export file from `var/vendor/`.
- **Known venues:** only published places in the store plus a state file. B01's verified places should feed it.

### Assumptions (no questions asked mid-run)

- uv was not installed on the server and the system Python has no pip. uv was installed with pip into a scratch virtual environment outside the repo; nothing system-wide changed. Install uv properly on the server (free) before the next workstream.
- Starting reliability for types doc 16 does not name: organiser calendar 0.8, vendor 0.8, venue form 0.75, promoter form 0.7, forwarded poster 0.4.
- Organiser names are kept only when they look like a business or group, or come from the venue or promoter. Names that may be a person are withheld. Business events with no named organiser then go to a person.
- Vendor places are not forced to a person as "new venues" (it is a bulk base load), but they usually score 0.6 to 0.9 until a second source agrees. Agreement with B01's Overture places should lift most to publish.
- Online-only events are rejected (Plansy lists places to go).
- "Busy venue" (weekly re-check) means 200 or more reviews until we have our own usage data.
- Fixtures are synthetic: fictional venues and organisers in the same formats as the real feeds, no personal data.

### Next

1. Merge: move `sql/001_discovery_queue_and_history.sql` into `supabase/migrations` after B01, and switch the store to Postgres.
2. Feed B01's verified Overture places into the venue registry, and match vendor places to them.
3. Ops: check the first 20 Luma items so `luma:nairobi` can be onboarded; build the seed list of venue, organiser and ticketing pages (robots.txt checked).
4. Plug in a real poster reader (vision model) and the vendor key when the founder decides.
5. Two doc 16 always-human rules are not built: "brand-new domain" for business events (needs a WHOIS or domain-age check) and "18+ with explicit imagery" (we never download images, so it needs the poster reader).
6. Schedule `run` and `recheck` (cron on jenga-cloud) once the database is shared.

## Founder said

- 29 Nov 2026: carry out brief B02 fully in this worktree on `oracle/tonightly-discovery`; commit and push the branch after every finished step; record anything the founder says here.

## 29 Nov 2026

- Done: repo, knowledge base (old Respia record + 2026 research), working name.
- Running: product docs, business plan, brand.
- Next: visual presentation, build plan (Fable), build workstreams.

## B05 landing site (branch `oracle/tonightly-site`)

- Done: step 1, Astro project in `apps/site/` (stand-alone `package.json`), brand tokens copied in as CSS variables, share card, favicon and app icons built from `brand/logo/`.
- Done: step 2, form rules and stores. Local JSON store for dev; Supabase store for later (insert-only, row-level security, rate-limit trigger, ops ranking view) in `apps/site/supabase/migrations/0001_site_forms.sql`, tested on a throwaway Postgres 16. Spam guard: honeypot, minimum fill time, rate limit. 11 unit tests (`npm test`).
- Done: step 3, the landing page: hero ("Tonight, sorted."), the problem, the two promises, fair by design, how a plan works (Crew, Pitch, Huddle, It's on, Tilly books, Square up), categories, venues and organisers, FAQ (privacy, Kenya Data Protection Act, how listings are checked, sources, takedowns), waitlist, footer. Inline SVG illustrations; made-up venues only.
- Done: step 4, pages for venue claims (`/venues/`), event submissions (`/organisers/`), removal and correction requests (`/takedown/`), privacy (`/privacy/`), plus thank-you and 404 pages, sitemap and robots. 9 end-to-end checks against the dev store pass (`npm run e2e`).
- Done: step 5, accessibility and speed. Lighthouse on phones: 99-100 in every category on every page; pages weigh 80-103 KB. axe finds no WCAG A/AA problems on any page, light or dark, phone or desktop.
- Done: step 6, screenshots in `apps/site/shots/` (phone and desktop, light and dark, every page), checked for polish; `apps/site/README.md` with run, check and deploy steps (Cloudflare Pages or Netlify; nothing signed up or deployed).
- Done: review round 1 (Opus, independent). 3 major issues and 13 minor ones, all fixed except one minor that is accepted:
  - Major fixes: the event date check moved from a CHECK to an insert trigger, so staff can still update old rows. The privacy wording on spam hashing now matches the code: the salt changes daily and a pg_cron job deletes the counters. The headline copy no longer makes absolute promises ("Ask for what you want", "Just ask. Tilly goes looking", "What's on tonight in one app").
  - Minor fixes: focus and announcements after sending; an up-front notice and a disabled button when no store is set; nothing posts when JavaScript is off on the live site; the share text is accurate; `.env` is read for `SITE_URL`; clearer error messages, including a separate "busy" message; the consent wording now lists every purpose and asks for 18 or over; retention notes agree; the rate limit can't be dodged by faking a header; WhatsApp opt-in needs a phone number; a neutral honeypot field name.
  - Accepted (minor): a refused insert rolls back its rate-limit count, so someone could test many contacts to see who is on the waitlist. Fix later with a database function, if the founder wants it.
- Done: review round 2 (Opus): no blocker or major issues left, so reviews stop (rule 7). Its minors are fixed too: the status message region is announced by screen readers, the rate limit reads only Cloudflare's visitor header (without it, only the overall limit applies), and the clean-up job step warns instead of failing where pg_cron is missing.
- B05 is finished and pushed. Waiting for review and merge on the Mac (merge order: after B01).
- Next (founder's decisions): pick the domain and the free host (Cloudflare Pages or Netlify); create a Supabase project and run `apps/site/supabase/migrations/0001_site_forms.sql`; a data-protection lawyer reads the privacy page; add the company's legal name and a privacy contact email. Steps are in `apps/site/README.md`.
- Next (at merge): move the SQL into `supabase/migrations/`, and switch the CSS tokens to B01's shared tokens package.

### Assumptions (B05)

- **Astro, not Next.js.** The site is mostly reading. Astro ships plain HTML and CSS with no JavaScript framework, so it reads without JavaScript and scores well on phones. Next.js static export ships React to every page for no gain here.
- Fonts are self-hosted from the free Fontsource packages (same OFL fonts as Google Fonts), so the site makes no third-party requests.
- The share card is drawn at build time with Satori and Sharp (both free, MIT/Apache).
- The Supabase SQL lives in `apps/site/supabase/` because B01 owns the root `supabase/` folder; move it at merge.
- The browser inserts straight into Supabase with the public key (no server needed on a static host). The key can only insert; nobody can read the list from the browser. So the page cannot show a live waitlist place; it shows the person's referral code and how referrals move them up. The dev store does show a place.
- Saying "you're already on the list" to a repeat sign-up reveals that a number is on the waitlist. Low risk; accepted.
- The rate limit reads the visitor's address from the request headers (Cloudflare's header first). Check which header Supabase passes once the project exists.
- Added a fourth form for removal and correction requests (`takedown_requests`, 24-hour deadline column), because the site promises takedowns within 24 hours and there is no contact email yet. Optional `PUBLIC_CONTACT_EMAIL` shows an email on the privacy page once one exists.
- Copy avoids absolute claims ("every event", "finds anything"), as `docs/product/12` section 10 asks. The promises read "What's on tonight, checked today" and "Ask for anything. Tilly goes and finds it."
- The privacy page and FAQ need a Kenyan data-protection lawyer's check before the site goes live, and the company's legal name and contact should be added then.
- Without JavaScript, every page reads fine; sending a form needs JavaScript on the live site (static hosts have no server). The dev server also accepts plain form posts.
- Placeholder site address `https://tonightly.example` until the founder picks a domain (`SITE_URL`).

### Founder said (B05 session)

- 29 Nov: carry out B05 fully; commit and push the branch after every finished step; record anything I say here.
