# Walk 7 of 16: parties, web and phone

- Commit walked: `7debf0ce3f` (branch `oracle/stack-1224d`), to the end.
- **Blockers: 1, Majors: 6, Minors: 13**
- **Rows walked: 5 of 5**
- **To walk again: 4** (all of table B, because tasks still in motion change those pages)

A real browser with made-up people, one browser each. Web at 393 px, then 1440 px. The phone app as its web build, 393 x 852 with touch. Dark theme once per page. The invite and web `/party/new` also on a slow connection.

pfw5m, pxanyage and pxrep2 are not in this commit. I read their branches. **None of them fixes the blocker or a major below.** pfw5m changes nothing on the party pages, pxanyage changes the 18+ wording and check, and pxrep2 changes party reports.

## Rows

| Table | Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- | --- |
| A | phone `parties` | host, invited person | major | M4, m10 | |
| B | web `/party/new` | host, not signed in | AGAIN after pfw5m, pxanyage (major) | M4, m1, m2, m12 | |
| B | web `/party/[code]` | invited person | AGAIN after pfw5m, pxanyage (major) | M1, M5, m1, m4, m5, m8, m11 | `pwalk7/m5-no-address.jpg` |
| B | phone `party/new` | host | AGAIN after pxanyage (major) | M5, M6, m1, m2, m3, m12, m13 | `pwalk7/m6-six-days.jpg` |
| B | phone `party/[planId]` | host, accepted guest | AGAIN after pxanyage, pxrep2 (**blocker**) | B1, M1, M2, M3, M5, m4, m6, m7, m9 | `pwalk7/b1-host-cannot-let-in.jpg` |

## Blocker

### B1. A host cannot let a guest in or refuse one, so no guest ever gets the address

1. A host makes a party. "I let each guest in" is on from the start.
2. A guest opens the link, signs in and answers Going.
3. The host opens the party on the phone, or the guest page on the web.

- **Sees:** phone: "0 going · 1 waiting for you" and a "1" over "Waiting". Neither can be tapped. The only controls on the page are Back, Share on WhatsApp and Share another way. No name, no answers to the host's questions. Web: "Let guests in and message them from Plansy", with no button.
- The guest waits for ever: "Amina lets each guest in. The address shows here as soon as they do."
- **Should see:** the guest list with each name, answer and plus-ones, and "Let in" and "Not this time" on each.
- **Tried:** two parties, two hosts. The server part works: I accepted and refused guests by calling it directly, and the guest's page then showed the right thing.
- **Way round today:** turn "I let each guest in" off before making the party. Then anyone with the link who says Going gets the address at once. That choice cannot be changed later.
- **Where:** `apps/mobile/src/features/party/screens/Party.tsx:99-107` shows counts only. Nothing in `apps/mobile` or `apps/web` calls `listPartyGuests` or `decidePartyGuest` (`packages/contracts/src/parties.ts:255-258`).
- **Picture:** `pwalk7/b1-host-cannot-let-in.jpg`

## Majors

### M1. No notice about a party is ever sent, except the reminder

1. A guest answers. The host accepts them, changes the address, and sends a message (the last three by direct call, because no page can).

- **Sees:** nothing, on either side. In the database each notice is marked failed, "unknown type": someone wants to come, accepted, changed, message.
- **Should see:** the host hears that someone answered. The guest hears that they are in, that the address changed, and what the host wrote.
- **Tried:** the "wants to come" notice failed for three parties. The other three failed once each. None of these types is in the sender's list, so it cannot go another way. By reading, "refused", "answered" and "called off" are missing from it too.
- **Where:** `services/notify/src/catalogue.ts` lists only `party_reminder`. `services/notify/src/service.ts:222` fails the rest.

### M2. "Everyone in it was told" when the host calls a party off, but no guest is told

1. A guest is going and has the address.
2. The host looks for a way to call the party off. The party page has none. The plan page (see M3) has "Call the plan off".
3. The host taps it, then "Call it off".

- **Sees:** before: "Everyone in the plan is told." After: "You called the plan off. Everyone in it was told." No notice is written for any guest. An accepted guest's open page still showed Going and the address 11 seconds later. A guest who does not open the link again will travel to a party that is off.
- **Undo does not work:** "You can undo it for a few seconds, or bring it back later." Undo says "A party is brought back from its own page." That page has no such button. The party stays off.
- **Should see:** every guest who said Going or Maybe is told. Undo works, or is not offered.
- **Tried:** calling it off on three parties, twice on the phone and once on the web. Undo on two of them, once on the phone and once on the web.
- **Where:** `apps/api/src/modules/plans/close.ts:74-79` tells `plan_members`, and party guests are never in that table. `close.ts:268` refuses the undo. The party's own `cancelParty` does pick the right guests, but no page calls it, and M1 would stop its notice.
- **Picture:** `pwalk7/m2-everyone-was-told.jpg`

### M3. Today and Plans open a party as an ordinary plan, and that page shares a dead link

1. A host with a party opens Today or Plans, on the phone or the web, and taps it.

- **Sees:** a plan page: "Pitch spots and answer the time", "It's just you so far", "Closes in 2h 58m", a chat "to the crew". The guest who answered is not there. "Share on WhatsApp" sends "Kip started a plan: Party, Friday 7 – 11pm. Say if you're in and vote" with a `/p/` link.
- A friend who opens that link sees "This link has expired. Ask whoever sent it for a new one."
- **Should see:** the party's own page, with the party link.
- **Tried:** two parties for the link. The wrong page on the phone from Today, and on the web from Plans.
- **Where:** `apps/api/src/modules/plans/routes.ts:215-226` (`listPlans`) does not leave parties out.
- **Pictures:** `pwalk7/m3-party-opens-as-plan.jpg`, `pwalk7/m3-shared-link-dead.jpg`

### M4. Nothing leads to parties

1. Phone: look for "Host a party" or "Your parties" on Today, Plans, Activity and Me.
2. Web: make a party, then reload the page, or come back the next day.

- **Sees:** phone: no way in. `/parties` and `/party/new` open only by typing a link. A note in the Plans tab says the buttons were taken out and would return later. Web: the reload shows an empty form. The party link is gone, and the web has no list of parties. Today, Plans, Me, Activity and New plan have no link to `/party`. The one link is at the foot of a guest's page, after sign-in.
- **Should see:** "Host a party" and "Your parties" in Plans, on both.
- **Tried:** each page above once, then checked in the code.
- **Where:** `apps/mobile/app/(tabs)/plans.tsx:3-6`, `apps/web/app/(guest)/party/_components/NewParty.tsx:54` (the link is kept only on that screen).

### M5. "You can add it later", but nothing about a party can be changed

1. A host leaves the address empty. The phone says "You can add it later." The web marks it optional, and says "leave it empty for now" when the address is too short.
2. They open the party to add it, move the time or write to the guests.

- **Sees:** "No address yet", and no way to add one. No change and no message either. An accepted guest reads "Hana has you on the list" and, above it, "The street address shows here once Hana accepts you." They never learn where to go.
- A host's message (sent by direct call) shows on no guest page, web or phone.
- **Should see:** change the address, day and time; write to guests; guests can read it. Until there is an address, the guest reads "Hana hasn't added the address yet."
- **Tried:** the host page of three parties on the phone. The guest page without an address once.
- **Where:** `apps/mobile/src/features/party/screens/NewParty.tsx:85` makes the promise. No page calls `updateParty`, `postPartyMessage` or `listPartyMessages`. Guest words: `GuestParty.tsx:93` and `:116`.
- **Picture:** `pwalk7/m5-no-address.jpg`

### M6. On the phone a party can be at most five days away

1. A host opens `party/new` on the phone on 24 December to plan a party on 2 January.

- **Sees:** Tonight, Tomorrow, Sat 26, Sun 27, Mon 28, Tue 29. No calendar. The web form takes any day up to a year ahead.
- **Should see:** the same rule as the web. Most parties are planned more than five days ahead.
- **Tried:** the form opened twice.
- **Where:** `apps/mobile/src/features/party/logic/party.ts:60` uses the plan's six days (`plan/logic/time.ts:125`).
- **Picture:** `pwalk7/m6-six-days.jpg`

## Minors

| # | Page | A person sees | They should see | Where |
| --- | --- | --- | --- | --- |
| m1 | both forms, web invite | No field for the area. The invite says only "Location", so a guest cannot tell which part of town before answering | "Kilimani", chosen by the host | `NewParty.tsx` (both), `GuestParty.tsx:116` |
| m2 | both forms | A question typed but not added with "Add" is dropped with no word when the party is made | It is added, or the host is asked | web `NewParty.tsx:91`, phone `NewParty.tsx:46` |
| m3 | phone `party/new` | Closing half-way drops everything with no question | "Leave without saving?", or the words kept | phone `NewParty.tsx` |
| m4 | web `/party/[code]`, phone `party/[planId]` | An accepted guest's open web page keeps the old address after a change. The phone page never refreshes itself, also not when the guest is let in | The new address without a reload | `GuestParty.tsx:67`, `Party.tsx:46` |
| m5 | web `/party/[code]` | "Open the guest page" asks the host to RSVP to their own party, with a new code by SMS | The host is known: "You're the host" | `GuestParty.tsx:60` |
| m6 | phone `party/[planId]` | A refused guest sees "Maybe" in bold, then "The host said no this time." The web is kinder | "Dora couldn't fit you in for this one." | `Party.tsx:119-123` |
| m7 | phone `party/[planId]` | A guest cannot change their answer, and is not told the web link can | "Change my answer", as on the web | `Party.tsx:113-125` |
| m8 | web `/party/[code]` | "Plus-one welcome" when two are allowed | "Bring up to 2" | `GuestParty.tsx:108` |
| m9 | phone `party/[planId]` | The WhatsApp text says "Friday 7 – 11pm" with no date. The web's text has the date | "Fri 25 Dec" | `party.ts:109` |
| m10 | phone `parties` | Signed out: "Something went wrong. That didn't work on our side." Try again cannot help | "Sign in to see your parties" | `Parties.tsx:43` |
| m11 | web `/party/[code]` | Not signed in, a party that is off or over says "This link has expired. Ask whoever sent it for a new one." | "This party was called off" or "is over" | `apps/api/src/modules/parties/routes.ts`, `partyPreview` |
| m12 | both forms | No reply date and no guest limit, though the invite can show both | Both, as in `docs/product/09` | `NewParty.tsx` (both) |
| m13 | phone `party/new` | A screen reader reads the two time handles as "Earliest start" and "Latest start" | "Starts" and "Ends" | `packages/ui-native/src/components/TimeRangeSlider.tsx:86` |

## What was right

- The address: not on the invite, not in the page's source, and not shown to a waiting, refused or uninvited person. It appears for an accepted guest within ten seconds on the web, with no reload.
- The phone list tells "You host" from "You're going". Its empty state is clear, and "Try again" works after a lost connection. A stranger who opens a party sees "We can't find this party."
- Web `/party/new` asks for sign-in and comes back to the form. A past day, a start time that is too soon, a short address and a repeated question are each stopped in plain words. The keyboard reached every control from the kind of party to the three switches; I did not tab on to the question and the button.
- Phone `party/new` offline: a clear message, everything kept, and the party made once back online.
- Web invite: a wrong SMS code, a full party, closed replies and the 18+ box all say what is wrong. Signed in, a called-off party says "Dan called this party off."
- Slow connection: the invite was readable after 8 seconds, and the form after 7 with its shape shown first. Dark theme and 1440 px: nothing cut off.

Seen again but already written, so not counted: "Your vote is saved" when offline (walk 9, M1), "Go to Today" after sign-in (walk 2, m18).

## Not done by hand, and not covered

- By direct call: accept, refuse, change the address, write to guests, fill a party. No page can do these.
- By SQL: moving a reply date and a party's time into the past.
- Not covered: a real phone, WhatsApp itself, reporting a party (no page offers it), a party at a listed place, and what choosing a place on the plan page does to a party.
