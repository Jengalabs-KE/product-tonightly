# pxU4-fix1

Status: finished

Kind fix, model model, effort medium (one session, no helpers). Start: 6acc68816, which already holds `origin/main` at c4c1100f9. The report is copied in: `.review/pxU4-r1.md`. This is the one repair of round 1.

## What changed

| Point | What was done |
| --- | --- |
| 1, Ask, before the first question | The whole agreed title and text stand open, word for word as on main. Nothing of our own stands there, and nothing waits behind a tap. The new card and its two equal buttons stay. |
| 2, Ask, the answers | A find on the web says "Found on the ticket page, just now", and the line opens the page. It never says "checked". With no source: "Found on the web, just now". Our own record keeps "Checked 10 days ago · their website", also with the mark "found". |
| 3, "Your votes and plans are safe." | It is said only to somebody signed in whose account does not wait to be deleted, and never on the delete page. See the list below. |
| Minor 1 | Closed with point 3. |
| Minor 2, Explore | When no row loads there is one error, "We couldn't load Explore", and its "Try again" asks for every row that failed. When some rows load, the first that failed has the error, and the others say "This didn't load either." |
| Minor 3, web privacy page | The error for the answers stands once, with its button. The second group says "These didn't load either." |
| Minor 5, search hint | With large letters on a small phone the hint is "Search". A screen reader still hears the long one. |
| Minor 6, Contacts | "You said yes. Finding friends from contacts opens soon." |
| Minor 7, "What else you allow" | The switch moves at the tap. Its words change only when the answer is on record. |
| Minor 8, the weekend | Friday to the Sunday of this week, as the shared rules have it. The report's "at most six days ahead" would still let the next Friday in on a Saturday, so the rule is the coming Sunday. |
| Minor 4, the map with large letters | Not done: it needs a measured strip for the credit line and a look on a phone. A row in `docs/OPEN-ITEMS.md`. |
| Minor 9 | Gone with point 1. |

## Every page that shows the shared error

One place now knows whether the line is so: `useSafeLine` in `apps/mobile/src/shell/Shell.tsx`. The kit no longer says it by itself. Five parts draw the error, and a test holds that no other file does:

- `explore/components/Parts.tsx`: Today, Explore, the map, search, lists, tomorrow, place, menu, event, things to do.
- `me/ui.tsx`: My account, people, crews, Takes, friends' visits, invite, activity, every settings page, the permissions, Plansy Plus. The delete page leaves the line out whoever is there.
- `plan/ui/parts.tsx` (`PageError`, new): plan pages, the night, square up, party, parties.
- `shell/ErrorBoundary.tsx`: a page that broke while it was drawn, and an app that could not start. To anybody else it says "Try again, or go back to Today."
- The web app has its own error parts. This piece did not change them.

## Tests

Phone app, whole, once:

```
 Test Files  209 passed (209)
      Tests  3475 passed | 2 skipped (3477)
```

Phone kit, whole:

```
 Test Files  35 passed (35)
      Tests  1442 passed (1442)
```

Web, the pages touched (My account, its privacy page) and the kit rule of the plan pages:

```
 Test Files  15 passed (15)
      Tests  174 passed (174)
```

Size of the first screens:

```
First screens: 67 measured, 0 over 300.0 KB; biggest /takes at 293.7 KB.
```

Types: clean in the phone app, the kit and the web app. Lint: clean in the phone app and the kit, and in the web folders touched. The whole web app was not run again. Database tests: none, nothing there changed. Nothing was started on GitHub.

### New tests, red without the change

The new tests were run on the sources as they were at the start:

```
phone: Test Files  8 failed | 1 passed (9)    Tests  38 failed | 146 passed (184)
web:   Tests  3 failed | 2 passed (5)
```

- The one phone file that passes there is `shell/reskin`, an older test that now names who is signed in.
- New cases that also pass there, because they hold what was right already: the line is said to somebody signed in (four of five parts), the weekend seen from a Monday, and the long hint where it fits.
- The three cases for `PageError` with nobody signed in are red there because the part did not exist.

### Older tests changed

- `ask/aiAsk`: the cases about the two short lines and "Read more" went with them. In their place: the card holds the agreed text and nothing else, compared with `docs/legal/07-consent-wording.md` under the same version.
- `explore/loadError`, `tonight/todayRows`, `shell/reskin`: they now say that somebody is signed in. The first also has the case of nobody.
- Web `privacy-unknown`: "Try again" is tapped in the first group, because the second has none now; Contacts says "You said yes.".
- Kit pictures in text form: two sentences in two files, the line that left the kit.

## Done when

- 1, Ask before the first question: done. Tests: `ask/aiAsk` (the text in view is the text of the version), `me/tillyServerNo` (on the page and on Tilly's sheet, nothing is sent or kept before the yes, and the yes is kept with that version).
- 2, the answers: done. Test with both side by side, on the large card and the small one: `ask/aiAsk`.
- 3, the safe line: done. Tests: `shell/safeLine`, `me/deleteWords`.
- 4, the minors: 2, 3, 5, 6, 7 and 8 closed; 4 has a true row. `docs/OPEN-ITEMS.md`, `.handover/pxU4.md` and `STATUS.md` are so.
- No change to sign-in, the server, the shared contract or the database. No new package.
- Pushed, and no test runs any more: yes.

## Known limits, and what is left

- Not looked at in a running build in this session: the changes are held by tests only. Round 1 tried the open text at 393 by 852 and saw both buttons on the first screen.
- The pictures in `.handover/pxU4/` of the permission and of the answers show the state before this repair.
- Explore loads its rows as they come near the screen. A row further down that fails later joins the one error then.
- Not seen on a real phone, and not with a screen reader.
- Round 2 of the check.
