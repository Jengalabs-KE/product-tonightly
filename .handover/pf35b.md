# pf35b: from "It's on" to a booked table (journey faults F2, F3, F4, F5)

Status: finished

Run as: the model named on the brief's Model line, effort medium (model names are not written into repo files). No helpers or sub-sessions.

## For the orchestrator

- **Branch name.** The assigned branch does not follow the naming rule in the repository rules. I pushed only to it, as told. The commits do not carry the branch name. The latest `main` (`909259897`) is merged in, with the clash in `SelfBooking.tsx` settled. Bring over the whole branch as one change: picking the first commits alone would clash again.
- No migration, no new setting, no API change.

## Was each fault still there?

| Fault | On `main` when I started | Now |
| --- | --- | --- |
| F3, count on both pages when they open | Already fixed. Skipped. | |
| F3, someone joins after the page opened | Still there | Fixed |
| F2, two ways to book side by side | Still there | Fixed |
| F4, a booking recorded, nothing sent, nothing said | Still there | Fixed |
| F5, "1 people" | Still there | Fixed |
| F1, not in this brief | Already fixed. Its case still has "KNOWN FAULT" in its title. | |
| Booking agent, `routes.ts` | Already fixed, with a test. Not touched. | |
| Booking agent, `manager.ts` | Still there | Fixed |

## What changed

**The decided page** (`Decided.tsx`) has one button, "Book the table". It opens the booking page. Its own WhatsApp and Call buttons are gone. A place we know is shut keeps the old "Booked it? Save it here".

**The booking page** (`SelfBooking.tsx`) has two steps.

1. **Ask them yourself.** It says "Plansy has not messaged them, and won't." The message is written out on the page.
   - With a WhatsApp number: "Message them on your WhatsApp" opens the organiser's own WhatsApp with those words.
   - With none: "Copy the message".
   - "Call" shows when there is a phone.
2. **Asked them? Tell us.** "I sent the message", "I called them" or "We walked in". Nothing is saved before one of these is tapped. "They already said yes" is still there.

- After WhatsApp opens, the page asks "Did you send it?" Coming back, or reloading, saves nothing.
- Once saved, it says "You told us you asked them. Plansy has not messaged them."
- A made-up venue (its name ends "(demo)", which the database enforces) never gets a WhatsApp or phone link.
- The page reads the plan again every 15 seconds, when the organiser comes back to it, and just before saving. If the place, time or number moved, it shows the new ones, saves nothing and asks for another tap. What the organiser typed is kept.
- If the message said 3 and 4 are coming now, it says so.

**The booking agent** (`manager.ts`) takes `othersComing`: people coming who have no account. It counts them in the table size and in the message to the venue.

**Two more faults fixed in the same file:**

- After a venue said no and the group moved to another place, the form kept the first venue's id under the new venue's name. It now uses the new place.
- "Add how many" and the like showed as "That didn't work on our side". The real words show now.

`selfBookingCalls.ts` and `routes.ts` needed no change.

## Tests run

Only the changed files' tests and those beside them. The full suite was not run.

Web plan folder (`src/consumer/plan`, with a new `self-booking-taps.test.tsx`):

```
 Test Files  22 passed (22)
      Tests  656 passed (656)
```

`src/consumer/test/signed-out.test.tsx`, which names these pages:

```
 Test Files  1 passed (1)
      Tests  46 passed (46)
```

`services/agents`: plan, review-fixes, call-cap, no-personal-data:

```
 Test Files  4 passed (4)
      Tests  75 passed (75)
```

The whole journey, because the group journeys use the booking step I changed:

```
Running 17 tests using 4 workers
  17 passed (1.7m)
```

That run was before the latest `main` was merged in. After the merge, the F3, F4 and F5 cases and both groups of 3 again, on the final code:

```
  8 passed (43.0s)
```

First-screen size: budget kept. On the final code the booking page is 243.1 KB of 300 KB and the plan page 296.6 KB of 300 KB. Type check is clean for web, agents and tests. Lint is clean on the changed folders.

Not run: the API's database tests, as no API file changed.

## Done when

- **An organiser with two browser guests goes from "It's on" to a recorded booking for 3 without typing an address:** yes, journey case F4 (`handed_off,3` in the database).
- **No sentence claims a message was sent by Plansy:** yes, on these two pages.
- **A person who opens WhatsApp and comes back without sending is not shown as having asked:** yes, journey case F4 (also after a reload) and `self-booking-taps.test.tsx`.
- **Web views at phone and laptop size, light and dark:** yes. I looked at the decided page and the booking page at 390 and 1440 wide in both. To make them again: `node apps/web/src/consumer/plan/dev/shots-plwplan.mjs --all <folder>`.

## Known limits

- We cannot know whether a message was really sent. We take the organiser's word.
- The late joiner in the journey test is added straight to the test database, not through the link.
- A number saved without its country code (07...) gets "Copy the message", not WhatsApp.
- Nothing in the apps calls the plan manager's `lock` yet. Whoever connects it must pass `othersComing` and keep it up to date.
- Not tried on a real phone.

## What is left

- **Same fault on another page, not in this brief:** the "I decide" plan (`IDecideHome.tsx:310`) has its own "Ask for a table on WhatsApp", which records nothing and does not check for a made-up venue.
- The place page also has a WhatsApp link to the venue (`places/[placeId]`). It is outside a plan. I did not check it for made-up venues.

## Shared lines

- `tests/journey/faults.journey.ts`: the F4 and F5 `test.fail` lines are gone, and one F3 case is new.
- `tests/journey/groups.journey.ts`: the booking step, with the F4 workaround gone. One line gone from its `README.md`. `support/db.ts` has a new `addGuest`.

## STATUS.md line

```
## 23 Dec 2026: from "It's on" to a booked table (pf35b, on its branch, not landed)

The decided page leads to one booking page. "Message them on your WhatsApp" opens the organiser's own WhatsApp with the words written, and nothing is saved until they say they sent it. Plansy sends nothing and says so. The number of people follows late joiners. Journey faults F2, F3, F4 and F5 are closed. Next: the "I decide" page has its own WhatsApp link that records nothing.
```
