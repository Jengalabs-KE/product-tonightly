# pxU2: the phone app, pages of a place, an event, a plan, the vote and the night

Status: finished

Model and effort: the one the brief sets, no helpers. The name is left out because this repository does not name tools.
Base: `oracle/pxsize-land` at `1b59547b0`, joined with `origin/main`. Report: `.review/dsPlansy1-r1.md`, copied in.
Next: a check by a session that did not write this. `STATUS.md` is left to the orchestrator.

## Founder said

Nothing typed in this session.

## What a person sees now

- **A place that takes no bookings offers no "Book" (F4).** Its page, its booking sheet, a plan, the runner-up after a no, the night, and a link straight to the form all say "Walk-ins only: just turn up." An unknown way of booking says so and has no form. Entry by ticket says so. A place that books on its own site gets a link to that site, not our form. A table someone already holds can still be saved.
- **The booking switch is off and stays off.** Nothing here touches it.
- **Home safe.** Once the night has started, "Call 999" and "Call 112" stand above everything, 52 high. "I'm home" is the one filled button. Before the night they are at the end, as they were. The sentences on the next ask and the alert logic are not touched.
- **Event (F13).** One filled button, "Plan this" or "Pitch", with "Get tickets" next to it. "Unconfirmed" once, then what to do.
- **The vote (F25).** In is green, Maybe light purple, Pass grey.
- **Plan (F23).** One step is "now", done steps have a tick, and the filled button is what the plan needs: "Pitch" with no places, else "Vote".
- **Plans list (F14, F24).** Two lines and one tag for each plan. "Start a plan" once.
- **Place (F8, F10).** Save once, the heart. "Write a Take" once, in the Takes tab. What is not known is left out. When it was checked and by which source is one line at the end of the Overview.
- **Errors (F19)** say what happened, then "Your votes and plans are safe.", then "Try again". One at a time.
- **Loading (F20)** has the shape of each page.
- **Letters (F21, F22).** No small capitals and no letter spacing on these pages; 12 the smallest; 44 to tap. Exceptions are rows 1 and 2 below.
- **Narrow phones and large letters.** Two buttons side by side go under each other instead of breaking their words. So do the plan's steps, the tag on a plan and the night's four buttons.

No fault of the brief was closed already when this began.

## Marks

The marks are the report's. A new mark is for the next check to give, not for the session that did the work.

| Screen | Mark | Reason in the report | Done |
|---|---|---|---|
| Place | Action 2 | Main button wrong for a walk-in place (F4) | "Book" only where bookings are taken; "Plan this" or "Pitch" is the one filled button |
| Place | Calm 3 | Save twice (F10) | One heart |
| Place | Words 2 | "Not claimed by the venue", "Source not recorded", "—" (F8) | All three gone |
| Place | States 3 | A grey box with no place name (F19) | "We couldn't load this place", what is safe, "Try again". The name itself is not known when the read fails |
| Event | Action 2 | Only plain text to tap (F13) | A bar with one filled button |
| Event | Words 3 | "Unconfirmed" said twice (F13) | Once, then "Check the organiser's page before you go." |
| Plan and votes | Type 3 | Small capitals (F21) | Sentence case, 13, half bold |
| Plan and votes | Colour 2 | A chosen In has Maybe's purple (F25) | Green, light purple, grey |
| Plan and votes | Words 3 | "Closes Tomorrow, 12pm", "or at Tomorrow, 12pm" (F23) | "Closes tomorrow at 12pm", "or tomorrow at 12pm" |
| Plans list | Calm 3 | Two tags on a card (F14) | One |
| Plans list | Action 3 | "Start a plan" twice when empty (F24) | Once |
| Plans list | Type 3 | Small capitals (F21) | Sentence case |
| Plans list | Words 3 | "Nothing on tonight. Yet." (F24) | "Nothing planned. Yet." |
| Plans list | States 3 | A red box with no title (F19) | Title, what is safe, "Try again" |
| Home safe | Calm 3, Action 3, Type 3, Colour 3 | Told to the owner | Place, size, colour and the filled button changed as the brief says. The sentences belong to another piece (`.review/pxwalk11-r2.md`, 1 to 6) |

## Changed words, for the owner

| Where | Was | Is |
|---|---|---|
| Place | "Walk-in only" | "Walk-ins only: just turn up." |
| Place, way not known | (nothing) | "We don't know yet how this place takes bookings." |
| Place, tickets | (nothing) | "Entry by ticket"; in a plan "Entry to X is by ticket, so there's no table to ask for." |
| Place, own site | (our form) | "X takes bookings on their own site." |
| Place | "Not claimed by the venue", "Source not recorded", "Opening hours not checked yet" | left out |
| Place | "Is this your venue? Claim this page" | "Run this place? Claim it" |
| Place, event | "Sources: X" | "Source: X" for one |
| Event | "Not confirmed yet. Check the organiser's link before you go." | "Check the organiser's page before you go.", after the tag "Unconfirmed" |
| Event | "Source: organiser not named", "Source: not confirmed yet" | left out |
| Place, event, plan, plans, crews: load failed | general error text | "We couldn't load this place" (event, plan, your plans, your crews) + "Your votes and plans are safe." |
| Plans, old list still shown | general error text | "We couldn't refresh your plans. Your votes and plans are safe." |
| Plans, empty | "Nothing on tonight. Yet." / "Start a plan and pitch a spot to your crew." | "Nothing planned. Yet." / "Start one and send the link to your crew." |
| Plans, a row | "You organise", "You can't make this one" | left out; "You can't make it" |
| Vote | "Closes Tomorrow, 12pm" | "Closes tomorrow at 12pm"; after it, "The time to vote is up" |
| Vote, waiting | "It decides when everyone has voted or at Tomorrow, 12pm." | "It decides when everyone has voted, or tomorrow at 12pm." |
| Result | "Go to the Huddle" | "Vote" |
| Result, booking page | (Book) | "Booked it? Save it here" where there is no form; "See how to book" when the place could not be read |
| Runner-up | (Book at once) | "We couldn't check how they take bookings." with "Try again" when it could not be read |

## Tests

Full runs at the end, one after the other, nothing beside them. The kit ran first; nothing in it changed after. The 2 skipped tests were skipped before this piece too.

```
apps/mobile
 Test Files  208 passed (208)
      Tests  3523 passed | 2 skipped (3525)
packages/ui-native
 Test Files  34 passed (34)
      Tests  1436 passed (1436)
```

Types: `tsc --noEmit` clean in `apps/mobile` and `packages/ui-native`. Lint: `eslint .` clean in `apps/mobile` and in `packages/ui-native`.

An earlier full app run had 5 failures. Three asked for the old look (listed below). Two were a known race in older tests: a tap before the button listens, on a busy machine. Each passed alone, on the old code too. Both now call the repository's own `wired()` first.

New tests, also run on the old code, where they fail as they should (60 red):
- `plan/__tests__/takes.test.tsx`: every way of booking the database can hold (whatsapp, call, walk_in, partner, tickets, nothing) and an unknown word, over the rule, the result for the organiser and a friend, the link to the form, the sheet and the runner-up. 21 of 35 red. The rest are the rule itself, and the ways that did take bookings before.
- `place/__tests__/book.test.tsx`: the same ways for a visitor, a member, and a member with an open plan; place and event words, errors, one filled button. All 28 red.
- `plan/__tests__/look.test.tsx`: F14, F19, F21, F23, F24, F25. All 7 red.
- `night/__tests__/screens.test.tsx`: help first, 44 and 4.5 to 1, one filled button; booking on the night. 4 of 8 red; the other 4 guard what stays.

Older tests that asked for the old look:

| Test | Asked for | Asks for now |
|---|---|---|
| `event/sourceLine` | "Not confirmed yet. Check the organiser's link before you go." | "Check the organiser's page before you go." |
| `explore/screens` | "Sources: Made-up data (fixture)" | "· Source: Made-up data (fixture)" |
| `place/saveHeart` | The heart and a Save button agree | One Save on the page: the heart, which saves and unsaves |
| `place/walkFixes` | "Walk-in only" | "Walk-ins only: just turn up."; still none on a closed place |
| `place/writeTake`, `place/walkFixes` | "Write a Take" on the page | The same, after opening the Takes tab |
| `plan/bookingWords` | "HOW THE ASK IS SENT" | "How the ask is sent" |
| `plan/logic` | Time and Vote both "now" | Vote only; three more cases |
| `plan/screens` | "We can't reach Plansy right now.", button `plans-retry` | "We couldn't load your plans", "Your votes and plans are safe.", `try-load-again` |
| `plan/screens`, `bookingServer`, `bookingStates` | Book there at once | Waits for the place to be read |
| `plan/sheet` | A place with no way of booking | The made-up place now books by WhatsApp |
| Snapshots: place and event in `src/ui`; huddle vote, swipe, empty in the kit | Old look | New look |

`scripts/store-shots/config.mjs`: "nothing planned" joins the words that may not be on a store picture, since the empty title changed.

## Pictures

In `.handover/pxU2/`, `before-` and `after-`, by page, width and light or dark. Made-up city, the app's own web build. 320, 393 and 1440 wide, with the keyboard, and with letters at twice the size. Each under 150 KB. Links and spoken codes are covered.
- No simulator was used; none was asked for.
- Home safe: only the top of the new page is shown (`after-home-safe-top-…`). The old page and the rest are left out, since other findings on it are open.
- Fewer pages have a before picture with the keyboard, with large letters or at 1440 dark.

## Done when

- 1 (F4): closed, with the table by test.
- 2 (the night): closed.
- 3 (F13, F25, F23, F24, F14, F10): closed in the app.
- 5 (F19, F20, F21, F22): closed on these pages. What sits in the shared kit has a row.
- Pictures and counts are here: yes.
- Pushed, and no test runs any more: yes.

## Known limits

- Large letters were tried by doubling every letter in the browser. A phone does it in its own way; look once on a real one.
- "Nothing jumps" was looked at in loading and loaded pictures, not measured.
- In a browser at 393 with double letters, a long word in a plan's name can still break next to its tag. On a phone the tag goes under the name.
- `thing.test.tsx`, the snapshots in `src/ui`, one line in Explore's test and `scripts/store-shots/config.mjs` are outside this piece's folders. Each has the smallest change the new look needs.

## Left

Eight rows in `docs/OPEN-ITEMS.md`, "pxU2, 30 Dec 2026", 1 to 8. The first five are the parts missed in the shared kit, for pxU4.
