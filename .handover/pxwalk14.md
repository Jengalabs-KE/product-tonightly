# pxwalk14: small findings of the staff console walk

Status: finished

Branch: the one assigned to this session. Its name does not follow the repository's branch-name rule; it was used as assigned.
Base: origin/main 31dbdfcc9; d9959bbac was merged in at the end (it touches no console or API file). Source: `.review/pwalk14-r1.md`, its 37 minor findings (N1 to N37), and the seven minors of `.review/pxwalk15-r2.md`.
Model: the one the brief set (not named, as the repository is public). Effort: high.

## The table

| No. | Finding, short | On today's code | Now |
|---|---|---|---|
| N1 | Sign-in: no way to change the email or ask again | open | mended, in full since pxwalk14-fix1: "Send again" and "Use another email" work after a wrong code too; the newest answer is the one that shows |
| N2 | Second step: no way to sign out | open | mended: a sign-out button on the second step |
| N3 | A founder is told to ask the founder | open | mended: the sentence says who adds the app, and with what |
| N4 | Filter with no match says the queue is clear | open | mended: "Nothing matches this filter.", with a link back |
| N5 | Many presses of Tab to the start button | open | mended: "Skip to the page" link |
| N6 | Queue item does not say who has taken it | open | mended in part (row): ops and founder see the name; a curator sees "someone else" and the time |
| N7 | After `e` no box is chosen | open | mended: the first box is chosen |
| N8 | Key hints in the blue buttons cannot be read | open | mended: the key hint takes the button's own colours |
| N9 | Code words on a queue item | open | mended: words for field names, kind, risk, score parts and values |
| N10 | Listing filter with no match shows nothing | open | mended |
| N11 | Places list stops at 50 without a word | open | mended: "These are the first 50 by name. Type more of the name to find others." |
| N12 | Database words for a wrong value | open (the API already hides raw words but says only "That value is not allowed."; the local stand-in shows them raw) | mended: the console says what to fix before anything is sent |
| N13 | Wrong phone or website saves as "Done." | open | mended: phone, WhatsApp and website are checked |
| N14 | Status and booking typed as codes, hours as code, merge needs an ID | part: status and booking are lists since 31dbdfcc9 (`words.test.tsx`, `walk15-pages.test.tsx`); hours and merge open | mended: category is a list, hours are typed as lines, the duplicate is found by name |
| N15 | Saving nothing says only "Required" | open | mended: "Change something first." |
| N16 | History shows one edit twice | open | mended: one edit is one line |
| N17 | The pattern on an ID box is not valid | open | mended on every ID box |
| N18 | Console does not say when a correction goes live | no longer true since bd7c3143f: the public place and event pages ask the API each time (`apps/web/test/listing-reads.test.ts`, "one listing, read by its ID") | nothing to do |
| N19 | Calling off asks no reason and no "are you sure" | open | mended: a reason and a question |
| N20 | A free event reads "from KSh 0" | open | mended: "Free" |
| N21 | Event history does not say what changed; raw names | open | mended: "Changed: ..." with the facts in words |
| N22 | A series: only the next dates can be changed | open | mended in part (row): every part of a series can be corrected; removing needs a database step |
| N23 | An event of a series shows a raw ID, no word on which dates change | open | mended: series name and link, "Changes on this page are for this date only." |
| N24 | Claim reason lost after an error | closed already (5d8be06a2; `test/claims/claims.test.tsx`, "a refusal keeps what was typed") | nothing to do |
| N25 | An app claimant is only "Signed-in app user" | open | left (row): what a curator may see is the owner's decision, then a database step |
| N26 | Claim trail shows the action code | open (the words were keyed to a name the log does not use) | mended: "rejected", "approved" |
| N27 | Two people sort one place: the second wins silently | open | mended in part (row): the first choice is kept, and since pxwalk14-fix1 the second person can read that somebody else sorted the place, until they go on; the same instant needs a database step |
| N28 | Nothing confirms a category choice | open | mended: "Saved: NAME is sorted." |
| N29 | Editorial picks cannot be reordered | open | left (row): needs a database step |
| N30 | A closed pick in a live month is not flagged at the top | open | mended: a warning at the top of the live month |
| N31 | Public collection has no promise line or check dates, the preview does | open | mended in part (row): the preview shows what the app and website show; the public page is not in these files |
| N32 | A hidden venue still shows on the public collection at first | closed already (bd7c3143f; `apps/web/test/listing-reads.test.ts`, "a collection") | nothing to do |
| N33 | Adding without ticks is refused in raw rule text | open | mended: the missing ticks are named |
| N34 | Rule words hold code | open | mended: the rules are said in words |
| N35 | On a phone every page is wider than the screen | open | mended: every screen fits 390 wide |
| N36 | Nothing shows after a click on a slow line | open | mended: "Loading…" after a click |
| N37 | Codes "X2" to "X11" in the menu | open | mended: codes taken out of the menu |

## Counts

- Small findings looked at: 37.
- Already closed before this work: 2 (N24, N32). No longer true: 1 (N18). Closed in part before: N14.
- Of the 34 open: 28 mended, 4 mended in part with a row (N6, N22, N27, N31), 2 left with a row (N25, N29).
- The seven small findings of the last check of pxwalk15: all seven mended; their rows are gone.
- Rows removed from `docs/OPEN-ITEMS.md`: this walk's one, those seven, and the browser-spec one. Rows added: 6.

## What changed

- Search: curly and straight apostrophes and quote marks find each other; two spaces count as one; signs with only spaces between them find nothing.
- Takedown ticks: the old "Listings saved." goes on the next tick; both records of one listing show ticked.
- Code words: event facts, queue score parts and values, sources (kind, licence, market, platform). The source keys are no longer shown.
- The findings above, in `apps/admin`. The API, the database and the website are not changed.
- Browser specs: the lists of who sees which screen lacked six screens, not three (trending, editorial, categories, advisories, weekly, testers).
- Three older tests now expect the new words instead of the codes (claim trail, place history, a collection rule). One older database search test got more cases.

## Words changed, for the owner

Sign-in: "Send again", "Use another email", "Sign out, or use another account", "No authenticator app is set up for this account, and this console cannot set one up. The founder adds it with the sign-in service's own tools. If you are the founder, do that there, then sign in again."

Everywhere: "Skip to the page", "Loading…", "The page could not load. Reload it to see what was saved." The X codes are gone from the menu.

Queue: "Nothing matches this filter.", "Show everything waiting", "Taken by NAME, TIME", "Taken by someone else, TIME", "risk: low / medium / high / highest", "a person checks everything from it", "What the confidence is made of:", "the source's reliability", "facts filled in", "agreement between sources", "link check", "venue known", "name match", "nearness", "category match", "phone match", "website match", "metres apart".

Fact names: title, name, category, kind of place, starts, ends, venue, venue's place ID, organiser, price from, currency, ticket link, age limit, dress code, performers, description, status, series, last checked, address, latitude, longitude, point on the map, phone, WhatsApp, website, Instagram, opening hours, opens on, price band, price per person, how to book, kind of change, takes effect, terms, days, from, until, email, ticket prices, listing, label.

Refusals: "Change something first.", "Phone: give a phone number, such as +254 700 000000." (and "WhatsApp:"), "Website: give the whole link, starting with https://" (and "Ticket link:"), "Opens on: give a date that exists, as 2027-03-05.", "Price band: give 1, 2, 3 or 4.", "Price per head: a price cannot be below 0." (and "Price from:"), "Group capacity: give a whole number, 1 or more.", "Age limit: give a whole number from 0 to 25.", "Usual month: give a number from 1 (January) to 12 (December).", "Calling an event off needs a reason: write how you know.", "NAME: give a number.", "NAME: give an amount, such as 1500.", "NAME: give a date and a time.", "NAME: this could not be read. Choose again."

Places: "Opening hours", "One day or run of days a line, such as “Mon-Thu 09:00-17:00” or “Sun closed”.", "A day you leave out keeps its hours.", "Give every day.", "“LINE” is not a day and its hours. Write one day a line, such as “Mon-Thu 09:00-17:00” or “Sun closed”.", "“LINE”: give the times as 09:00-17:00, or “closed”.", "No hours are known yet, so give every day, Mon to Sun. Write “Sun closed” for a day it is shut.", "Find the duplicate by name", "Find", "No other place matches.", "Merge this one in", "Merge “A” into “B”? It will be hidden.", "Or give its ID:", "These are the first 50 by name. Type more of the name to find others.", "Changed: …", "Updated", "Updated; no fact listed here changed", "Added", "Record deleted". Categories: Food, Drinks, Nightlife, Events, Stays, Business, Family, Culture, Wellness, Getaways, Everyday.

Events: "Free", "Part of the series NAME. Changes on this page are for this date only.", "Call off “NAME”? The website will say it is cancelled by the organiser.", "Cancelled: hidden from feeds, page kept 7 days, and it needs a reason.", "Correct", "Correct this series", "Fill only what is wrong.", "Window starts", "Window ends".

Categories, picks, collections: "Saved: NAME is sorted.", "Someone else has sorted this place already. Reload the page to see the list as it is now.", "One pick needs a look: …", "N picks need a look: …", "Not added yet: confirm each rule you checked by hand. Still to tick: …", "What the app and the website show: the title and these venues, in this order. The line under the title above and the check dates are for the team; they are not shown there. Venue ratings never decide membership."

Collection rules as shown (the rules file is not changed): "takes groups of 6", "books by WhatsApp, by phone or through a partner", "agreed to take bookings on WhatsApp", "trading now", "on the team's list of 2027 events", "confirmed for 2027, or shown as 'Expected in <month>' when only the usual month is known", "never an unsure date without a person's check", "on the team's offer list,". Internal references in brackets are left off.

Sources: dataset, website, social account, feed, bought data, form, partner, venues, users, staff, founder's own data; open licence, our own, given by the venue, bought from a supplier, from a partner, public page, collected by the founder; "Everywhere" and country and city names; "one item", "a whole platform", "domain", "handle", "venue", "one link".

Moderation: a hidden Take reads "hidden".

## Tests run (local stack, made-up data)

```
Console, unit and database   Test Files  43 passed (43)   Tests  635 passed (635)   (before this work: 40 and 584)
Venue claims                 Test Files  2 passed (2)     Tests  58 passed (58)
Collections                  Test Files  7 passed (7)     Tests  100 passed (100)
API staff tests, new database  Test Files  8 passed (8)   Tests  170 passed (170)
Browser specs, main          20 passed (3.0m)
Browser specs, claims        4 passed (13.6s)
Browser specs, collections   5 passed (31.9s)
Production build             exit 0
Types and lint, console and API   no output
```

New tests without the changes:

```
The seven findings (walk14-last, search.test)     Test Files  2 failed (2)   Tests  13 failed | 10 passed (23)   (the 10 are older search cases)
The walk's findings (walk14-checks, walk14-pages)  Test Files  2 failed (2)   Tests  32 failed | 6 passed (38)
Phone width and slow line, on main's layout and styles   both failed; 27 pages wider than 390
```

The 6 that pass without the changes are the tests of the new helpers (opening hours, history, which click leaves a page) and one that checks a right value is still sent.

One red run: after the collections browser spec, 22 tests of the collections database file failed, because that spec leaves published collections in the same local database. On a rebuilt database they pass (the 100 above).

The browser specs ran against the development server with the local stand-in (a production build refuses the stand-in), with the browser already on the machine, through a temporary config that is not committed.

## Done when

- The table and the counts are here: yes.
- Every finding is closed or has its row: yes.
- Pushed: yes.
- No test runs any more: yes. The local console, database stack and container service started here are stopped.

## Known limits

- The new value checks are in the console. A call straight to the API is held only by the database's own limits, which do not look at a phone number or a link. A phone check looks at the shape, not at whether the number exists.
- History compares the facts the page reads. A moved map point alone reads "Updated; no fact listed here changed".
- Merging events still asks for an ID; the finding was about places.
- "Loading…" shows after a click on a link and after the queue's keys, not for the back button or a filter form (the browser shows its own sign there).
- On a phone, wide tables scroll sideways inside their own box.
- The light theme was not looked at by eye.

## What is left

The six rows in `docs/OPEN-ITEMS.md` (N6, N22, N25, N27, N29, N31).
