# Walk 5 of 16: web, guest with a link, and "I decide"

- Commit walked: `7debf0ce3f` (branch `oracle/stack-1224d`), to the end.
- **Blockers: 0, Majors: 4, Minors: 16**
- **Rows walked: 12 of 12**
- **To walk again: 9** (all of table B, only because tasks still in motion change those pages)

A real browser, phone 393 px first, then laptop 1440 px, dark theme once, all with made-up people. The API was the journey's own server, which sends nothing.

## Rows

| Table | Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- | --- |
| A | `/p/[code]/my-data` | guest | major | M2, M4, m10 | `pwalk5/m2-my-data.jpg` |
| A | `/p/[code]` square up and album | guest | major | M1, m4 to m9 | `pwalk5/m1-before.jpg`, `pwalk5/m1-after.jpg` |
| A | guest while signed in | friend with an account | minor | m2, m3 | |
| B | `/p/[code]` open plan | guest | AGAIN after pfw5m, pxcalledoff (minor) | m1, m13, m15, m16 | |
| B | `/p/[code]` full vote | guest | AGAIN after pfw5m, pxanyage (minor) | m11 | |
| B | `/p/[code]` decided | guest | AGAIN after pfw5m (minor) | m14 | |
| B | `/p/[code]` called off, expired, wrong | guest | AGAIN after pxcalledoff (minor) | m12 | |
| B | `/p/[code]/u/[rev]` | guest | AGAIN after pxidec (right) | | |
| B | `/plans/ask` | organiser, guests | AGAIN after pxidec, idecide-app (major) | M3 | `pwalk5/m3-event-off.jpg` |
| B | "I decide", change and call off | organiser, guest | AGAIN after pxidec (major) | M3 | `pwalk5/m3-event-off.jpg` |
| B | `/guest-api/*` | guest page's own addresses | AGAIN after pxcalledoff (right) | | |
| B | link preview | anybody | AGAIN after pxidec, pxcalledoff (major) | M3 | |

pt4 is in this commit. pfw5m, pxcalledoff, pxanyage, pxidec and idecide-app are not.

## Majors

### M1. A guest's "I've paid" is saved for a different amount when the bill has changed

1. A plan is decided. The person who paid shares a split. The guest opens the link: "Your part is KSh 2,751".
2. The guest taps "I've paid KSh 2,751". The page asks: "Only tap this after M-Pesa confirms you sent KSh 2,751."
3. Meanwhile the person who paid taps "Start over" and shares a corrected bill. The guest's part is now KSh 5,000.
4. The guest taps "Yes, I've sent it".

- **Sees:** "You said you paid KSh 5,000." The person who paid sees "Says paid" next to KSh 5,000. The guest sent 2,751 and has no button to take it back.
- **Should see:** nothing saved. "The bill changed. Your part is now KSh 5,000. Have a look, then answer." The "I decide" page already does this when the time changes.
- **Tried:** three times as a guest: 2,751 became 5,000 (twice), and 5,000 in cash became 750. The page checks for changes every 15 seconds, so the gap is short, but the tap goes wrong every time inside it.
- **A signed-in member too:** tried once on `/night/[planId]/square-up`, with the same result.
- **Softened by:** the person who paid still has to confirm, and can tap "It hasn't arrived".
- **Where:** the call carries only "M-Pesa or cash", not which bill or amount: `packages/contracts/src/night.ts:181` and `:250`, `apps/api/src/modules/squareup/routes.ts:330` (member: `:248`), `apps/web/app/(guest)/_components/guest/SquareUp.tsx:141`.
- **Pictures:** `pwalk5/m1-before.jpg`, `pwalk5/m1-after.jpg`

### M2. "What Plansy keeps about you" lists cancelled bills as money still owed

1. The person who paid shares a split, taps "Start over", and shares a corrected one.
2. A guest in the split opens `/p/<code>/my-data`.

- **Sees:** "Your part of the bill: KSh 2,751, not paid yet. KSh 5,000, not paid yet. KSh 750, not paid yet." Only the last bill exists. Under it: "If you still owe it, settle it with the person who paid."
- **Should see:** only the bill that stands. If the old ones are kept, they need to say "cancelled, nothing to pay".
- **Tried:** with two guests. One of them again after five splits, with five lines.
- **Where:** `apps/api/src/modules/guests/my-data.ts:70-72` reads every split and does not look at whether it was cancelled.
- **Picture:** `pwalk5/m2-my-data.jpg`

### M3. "I decide" never says that the event was called off

1. The organiser taps "Ask the group" on an event and sends the link. A guest says yes.
2. The event is cancelled. (Set in the database, because no page can do it.)
3. The guest and the organiser open the plan again.

- **Sees:** the guest still sees "Who wants to go to Sunrise yoga in the garden at 6:30am?" with Yes and No. The organiser sees no warning, can tap "It's on", and gets the message "It's on: Sunrise yoga in the garden" to send. The link preview says "It's on" too. `/plans/ask` still offers the cancelled event with "Make the link" and no warning (I did not tap it).
- **Should see:** "This event was called off", for the guest, the organiser and in the preview. No plain "It's on". A closed place on an "I decide" plan already gets a warning.
- **Tried:** with two events. The API's own event answer says "cancelled".
- **Where:** `apps/api/src/modules/plans/i-decide-state.ts:98-106` reads the place's status but not the event's.
- **Picture:** `pwalk5/m3-event-off.jpg`
- **Drop this one if pxidec already covers it.** I found no branch or brief for pxidec to check against.

### M4. No page leads a guest to "What Plansy keeps about you"

1. A guest joins by the link and wants to see or delete their data.
2. They look on the plan page: while voting, decided, after the night, called off, and on "I decide".

- **Sees:** no link anywhere. The page works well, but only for someone who types `/my-data` after the link.
- **Should see:** a line such as "See or delete what we keep about you", once they have joined.
- **Where:** `.handover/pfgdel-p1.md` has the line ready and leaves it to pfw5 or pf35a. It is not in this commit, nor on the pfw5 branches I could find.
- **Why a major:** the page cannot be used by the people it was made for. The privacy notice does give the address.

## Minors

| # | Page | A person sees | Should see |
| --- | --- | --- | --- |
| m1 | open plan | The organiser named the plan "Nyama night". The guest sees "Dinner, Friday 7pm". Only the my-data page says "Nyama night". (`apps/api/src/modules/guests/routes.ts:193`, `:295`) | The plan's own name |
| m2 | guest while signed in | "Is that you?": three buttons in one row are wider than a phone. The main one reads "that's me", with "Yes," off the screen, and the page slides sideways by 53 px. The choice can't be undone. The same row on the plan page sticks out of its box at 393 and 360 px. (`_styles/guest-v2.css:163`) | Buttons under each other |
| m3 | guest while signed in | A friend who is already on the plan opens the link again and is asked "Are you coming?", as if they had not answered. Nothing says they are on it. A second tap does not count them twice. | "You're on this plan", with a link to it |
| m4 | square up | Members show as "Someone in the plan", and the guest is not told who paid the bill. The same page lists the members' names under "Who's coming". (`SquareUp.tsx:76`, `:97`) | The name of the person to pay |
| m5 | square up | The guest can't copy the M-Pesa number or the amount. A member has a Copy button for both. | The same buttons |
| m6 | square up | The bill comes last, under "Pitch a spot" and "Ask Tilly". Its box touches the one above, and its two buttons touch each other. | The bill higher up, with gaps |
| m7 | album | "Add a photo" can't be reached with a keyboard: Tab goes from the tick box to the next section. (`Album.tsx:94-98`) | Reachable with Tab |
| m8 | album | After "Thanks. A person will look at it within 24 hours", a reload shows "Report this photo" again. | It remembers that you reported it |
| m9 | after the night | The page says "That was the night", then "Who's coming" and "Message Wanjiru if your plans change." (`GuestApp.tsx:395`, `Parts.tsx:179`) | "Who came", and no line about plans changing |
| m10 | my-data, payer's page | A guest deletes their data. The payer then sees "Bill KSh 3,000, split evenly by 3" with KSh 750 each, which is 2,250. That the part goes was decided (`pxleftshare.md`, known limits). The words don't add up. | A line that says a part is missing |
| m11 | full vote | With no internet, a tap on the first place jumps back. "Your vote didn't save" is written below all the places, off the screen. | The message next to the place |
| m12 | wrong link | A code that never existed says "This link has expired." So does a switched-off code, even for a friend who is on the plan with their account. | "We can't find this plan. Check the link." A friend on the plan goes to it |
| m13 | open plan, "I decide" | On a slow line (50 KB a second) the buttons show after 2 seconds but do nothing until 8. The tap is lost without a word. Measured on the "I decide" page. | A tap that is kept, or buttons that look not ready |
| m14 | decided, "I decide" when it's on | The guest gets the place's name and "Nairobi", with no address and no directions. Members get both. | Address and directions for a guest who is coming |
| m15 | open plan | "Get the app" opens the web home page. There is no app yet. (`Parts.tsx:199`; `/get-the-app` is walk 2, m1) | "Plan your own night" |
| m16 | open plan | A guest who clears the browser's data and answers again is counted twice. Nothing on the page asks if they were already on it. | A line such as "Already answered? Ask the organiser to take the old one off" |

## What was right

- **my-data:** says what goes and what stays. After the delete, the name, votes, photo and bill part are gone, and the link opens as new. With no place on the plan it shows nothing about the plan. Works with a keyboard and in dark.
- **Square up:** KSh 10,003 with a 10% tip by four gave 2,751 each. The guest's, member's and payer's pages agreed. "It hasn't arrived" reached the guest without a reload.
- **Album:** too large ("The limit is 5 MB"), not a photo, add and report all work.
- **Signed in:** joined as themself, once. "Yes, that's me" moved the guest's place and vote, and the count did not change. After signing out, the page shows nothing of theirs.
- **Votes:** four fast taps of In and Pass kept the last one. On a slow line the last tap won, and no old error stayed. Two quick taps on "Yes" or "I'm coming" counted once.
- **Decided:** "I can't make it" stayed after the decision and a reload. Joining late works. A place that closed for good says so.
- **"I decide":** new time and place reach the guest, who is asked again. An old page's answer is refused with "The time has just changed." Calling it off names the organiser. "Bring it back" works. Past times can't be picked, and the page says why.
- **`/u/[rev]`:** an old number, a word and a huge number all open the plan as it is now.
- **`/guest-api`:** with no token, or a token from another plan, every answer about a person was refused. The open card has only the organiser's first name, as the page shows, and none when "Show my first name" is off.
- **Preview:** right for asking, new time, new place, on, off and back on. No address. A name in Amharic is left out of the picture rather than shown as boxes. A place name in Arabic showed right in the page and title; I did not look at its picture.
- **Console:** no errors except the refused or offline calls above.

## Notes for the closing walk

- The "I decide" preview picture says "Wanjiru is asking" when the organiser turned that on. The brief says "no name of the organiser". I read this as agreed by the organiser and did not count it.
- An ordinary called-off plan still says "The organiser called it off", and its preview says only "Plansy". pxcalledoff changes both.
- Not tried: a full plan and the waiting line, parties (`/party`), a real phone, and Tilly's answers (no model key here).
