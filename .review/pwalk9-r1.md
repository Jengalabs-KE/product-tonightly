# pwalk9, round 1: phone app, finding things

Walked commit: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (branch `oracle/stack-1224a`)

Blockers: 0, Majors: 8, Minors: 29
Rows walked: 11 of 11
To walk again: 6

The app was walked in a real browser at phone size (393 by 852, touch) with made-up people, against the real API and a local database. Nothing was fixed.
None of pf20m, pf20l, pt3, pxanyage, pxanyage2, pktilly, pt4 or pxvenueage is in this commit. So all six rows of table B are marked AGAIN.
No security or privacy fault was found.

## Rows

| # | Page | Person | Result | Picture |
| --- | --- | --- | --- | --- |
| A1 | `(tabs)/_layout` (the five tabs) | members, one with a plan | **major (M4)**; minor (m1, m2) | [picture](pwalk9/plans-empty.png) |
| A2 | `search` | member | **major (M1)**; minor (m3 to m7) | [picture](pwalk9/offline-vote.png) |
| A3 | `save-link` | visitor, member | **major (M2, M3)**; minor (m8 to m11) | [picture](pwalk9/save-link-no-match.png), [picture](pwalk9/save-link-lost.png) |
| A4 | `plus` | visitor, member | minor (m12, m13) | |
| A5 | `u1/*` (8 addresses) | nobody; plain build and store build | right | |
| B1 | `tonight` | visitor, members; at 2am and at 7pm | **major (M1, M5)**; minor (m14); AGAIN after pf20m, pf20l, pt3, pxanyage2 | [picture](pwalk9/midnight-days.png) |
| B2 | `explore` | members | **major (M1, M5)**; minor (m15, m16); AGAIN after pt3, pxanyage2 | [picture](pwalk9/offline-vote.png) |
| B3 | `ask` | visitor, members, one with no asks left | **major (M8)**; minor (m17 to m21); AGAIN after pktilly, pt4, pxanyage | [picture](pwalk9/ask-halal.png) |
| B4 | `place/[placeId]` | members | **major (M6, M7)**; minor (m22 to m26); AGAIN after pt4, pxanyage, pxvenueage | [picture](pwalk9/place-events.png), [picture](pwalk9/closed-promise.png) |
| B5 | `event/[eventId]` | member | minor (m23, m24, m27, m28); AGAIN after pt4, pxanyage | |
| B6 | `thing/[activityId]` | visitor, member | minor (m23, m24, m29); AGAIN after pt4 | |

### What only a real phone can prove, row by row

| Row | Still to prove on a real phone |
| --- | --- |
| A1 | Swipe back, haptics, a push that opens the right tab |
| A2 | Real location for "near me", the phone keyboard |
| A3 | Plansy in the share sheet of another app; the app link that opens this page |
| A4 | Store payment (it is closed today, and the page says so) |
| A5 | That an app link to a `u1` address is also refused in the store build |
| B1 | Real location, push |
| B2 | Real location and its permission question, map gestures |
| B3 | Voice, a photo from the camera, the answer arriving word by word |
| B4 | Directions opening in the maps app, the share sheet, app links, push alerts |
| B5 | The ticket page opening from the app, the share sheet, app links |
| B6 | The share sheet, app links |

## Majors

Paths are under `apps/mobile/src/` unless they start with `packages/` or `services/`.

### M1. Today, Explore and search: "You're offline… Your vote is saved" when neither is true

- **Does:** opens Today, Explore or search while our server is down.
- **Sees:** "You're offline. We can't reach the internet. Your vote is saved and will send when you're back online." Their internet works, and they have not voted. On Explore every row says it. With the phone really offline, the vote line is still false.
- **Should see:** "We can't load this right now. Try again." The offline words only when the phone is offline, and never a line about a vote on these pages.
- **Repeats:** seen on all three pages, more than twice. "Try again" works once the server is back.
- **Where:** `packages/ui-native/src/lib/copy.ts:12`, used by `features/explore/components/Parts.tsx:69`.
- **Picture:** `pwalk9/offline-vote.png` (Today, Explore, search).

### M2. `save-link`: "No match" when the search did not run

- **Does:** pastes a link and types a real place name while the server is down or the phone is offline.
- **Sees:** "No match. Try the name of the place." It stays there after the connection is back, until they change the words.
- **Should see:** that the search did not work, with "Try again".
- **Repeats:** tried twice, same both times. The person believes the place is not in Plansy and gives up.
- **Where:** `features/explore/saveLink/SaveLinkScreen.tsx:65`. A failed search is turned into an empty list.
- **Picture:** `pwalk9/save-link-no-match.png`.

### M3. `save-link`: signing in loses the link and the place

- **Does:** signed out, pastes a link, picks the place, taps "Sign in" and signs in.
- **Sees:** Today. The link and the place are gone, nothing is saved and nothing says so.
- **Should see:** the link and the picked place still there, ready to save.
- **Repeats:** tried twice, same both times. The database held no save for this person. pwalk2 found the same on the web (its M1).
- **Where:** `features/explore/saveLink/SaveLinkScreen.tsx:36`. Sign-in is opened with no way back.
- **Picture:** `pwalk9/save-link-lost.png` (before sign-in, then after).

### M4. Plans tab: "Nothing on tonight. Yet." when the plans could not load

- **Does:** a person with a plan opens the Plans tab while the server is down or the phone is offline.
- **Sees:** a red line that says Plansy can't be reached, then "Nothing on tonight. Yet. Start a plan and pitch a spot to your crew."
- **Should see:** the error and "Try again" only. Never a claim that they have no plan.
- **Repeats:** tried twice with a person who has a plan, same both times. They may miss the plan or start a second one.
- **Where:** `features/plan/screens/Plans.tsx:148-156`. The empty state is shown under the error.
- **Picture:** `pwalk9/plans-empty.png`.

### M5. After midnight, "Tonight" and "Tomorrow" mean different days on different pages

- **Does:** at 2am on Thursday 24 December, starts a plan, picks "Tonight" and opens Today.
- **Sees:** Today shows the plan as "Tomorrow". Events on 24 December also say "Tomorrow" on Today and Explore. The plan and booking pages call the same day "Tonight", and call 25 December "Tomorrow".
- **Should see:** one meaning on every page, and the date beside the word between midnight and 5am.
- **Repeats:** tried twice, with two people. A crew can come on the wrong day.
- **Where:** `features/explore/hub/time.ts:66,88,120` counts the time before 5am as the night before. `features/plan/logic/time.ts:117-131` uses the calendar day.
- **Picture:** `pwalk9/midnight-days.png` (what they picked, then Today).

### M6. `place`: the Events tab says the venue is not known, on the venue's own page

- **Does:** opens a place with an event and taps Events.
- **Sees:** "Venue to be confirmed" and "Organiser not named" beside "Verified".
- **Should see:** this venue's name and the organiser. Both are recorded, and search shows them for the same event.
- **Repeats:** tried twice, same both times.
- **Where:** `features/place/PlaceScreen.tsx:456`. The venue is not passed to the card, so it falls back to the words in `features/explore/hub/cards.ts:176,192`.
- **Picture:** `pwalk9/place-events.png`.

### M7. `place`: "Save it to hear when it opens again" is a promise nothing keeps

- **Does:** opens a place that is closed for now and saves it, as the page asks.
- **Sees:** "Saved to Want to go". When the place opens again, no alert comes.
- **Should see:** an alert when it opens again, or no promise of one.
- **Repeats:** the save and the line were seen twice. The place was then set to open and the daily alerts job was run by hand: 0 alerts. To prove the job works, the same place was given an opening date of tomorrow: 1 alert. Only new places with an opening date are covered.
- **Where:** `features/place/PlaceScreen.tsx:359`; the job is `services/notify/src/producers.ts:289` and `services/notify/src/producers/saved-place.ts`.
- **Picture:** `pwalk9/closed-promise.png`.

### M8. `ask`: "Halal dinner in Westlands" is told there is no food in Westlands

- **Does:** asks "Halal dinner in Westlands".
- **Sees:** "Nothing on our list yet for food in Westlands." The same person gets 5 picks for "Dinner in Westlands".
- **Should see:** that there is food in Westlands but no place is confirmed halal yet, with a way to see the places to check.
- **Repeats:** more than three times. pwalk2 found the same root on the web (its M2).
- **Limit of this test:** the made-up places carry no diet marks, so every halal answer is empty here. The untrue words are the fault, not the empty list.
- **Where:** `services/agents/src/finder/router.ts:442-465` and `noResultsMessage` near line 1385.
- **Picture:** `pwalk9/ask-halal.png`.

## Minors

| # | Page | Does and sees | Should see | Where |
| --- | --- | --- | --- | --- |
| m1 | tabs | Taps the tab that is already open, far down the page. Nothing happens. | The page goes back to the top | `shell/TabsLayout.tsx:45-49` |
| m2 | tabs, Activity | Offline, the same error shows twice. | One message | `features/activity/index.tsx:174,203` |
| m3 | `search` | Types only an emoji. More than 20 unrelated results show as if they matched. | "Your words didn't match", as other searches say | `features/search/SearchScreen.tsx:158,230` |
| m4 | `search` | There is no Back button. | A Back button | `features/search/SearchScreen.tsx:172` |
| m5 | `search` | With results showing, there is no quick way to clear the words. | A clear button in the box | `features/search/SearchScreen.tsx` |
| m6 | `search`, filters | Price and rating groups both start with "Any" and have no title. | A title over each group | `features/search/SearchScreen.tsx` |
| m7 | `search` | Result cards sit further in than the controls above. In a browser the box shows a second black outline. | One edge, one outline | `features/search/SearchScreen.tsx` |
| m8 | `save-link` | The bare address of Instagram, with no post, is accepted as a link. | "Paste the link of a post" | `packages/contracts/src/shareLink.ts:66` |
| m9 | `save-link` | After saving, the page says "Saved to Want to go." It does not name the place. | The name of the place | `features/explore/saveLink/model.ts:16` |
| m10 | `save-link` | Places to pick show a raw kind ("wine-bar") and no area. Two places with one name look the same. | A plain kind and the area | `features/explore/saveLink/SaveLinkScreen.tsx` |
| m11 | `save-link` | There is no Back button, opened from Today or from a share. | A Back button | `features/explore/saveLink/SaveLinkScreen.tsx:93`, `shell/Screen.tsx:81-83` |
| m12 | `plus` | Signed out, the plan page says "Sign in first." with no button. | A "Sign in" button | `features/plus/index.tsx` |
| m13 | `plus` | Prices say "KES"; every other page says "KSh". Nothing says who Group is for. The compare table has one "Example" tag for all its prices. | One way to write money, and a line about Group | `features/plus/index.tsx` |
| m14 | `tonight` | Times are written two ways on one page: "starts 18:30" and "6:30pm". | One way | `features/explore/hub/time.ts` |
| m15 | `explore` | "Search with filters" floats over row titles, "See all" and the map card. | Nothing covered | `features/search/SearchEntry.tsx:10` |
| m16 | `explore` | On some cards the date runs under the heart. | The date clear of the heart | `features/explore/components/ItemCard.tsx` |
| m17 | `ask` | After an answer, types "something cheaper". The area and the kind of place are forgotten. By the code, only the exact word "Cheaper" (the button) keeps them; the button was not tapped. | The same search, cheaper | `services/agents/src/finder/router.ts:1305` |
| m18 | `ask` | "Want me to tell you if one shows up?" has no way to say yes. | A button, or no question | `services/agents/src/finder/router.ts:1381,1396` |
| m19 | `ask` | "No live web searches left today" shows when web search is simply off. | No line about web searches | `features/ask/components/TurnView.tsx:66` |
| m20 | `ask` | In the browser build only, every ask fails, because the browser refuses the way the request is sent. The tests used a small patch in the test browser. A phone sends it another way. | An answer | `features/ask/model/useTilly.ts:31`, `features/ask/model/liveTilly.ts` |
| m21 | `ask` | A pick says "Verified" for a place checked over 40 days ago. Search says "Hours may have changed" for the same place. | The same warning | `features/ask/components/TurnView.tsx` |
| m22 | `place` | Closed for good is said first, but the page still shows usual hours, "Call ahead" and "Walk-in only". | None of these on a closed place | `features/place/PlaceScreen.tsx:428` |
| m23 | `place`, `event`, `thing` | A page that is not listed any more says so, but offers only Back. | A next step, such as search | `features/place/PlaceScreen.tsx:95`, `features/event/EventScreen.tsx:82`, `features/thing/ThingScreen.tsx:32` |
| m24 | `place`, `event`, `thing` | A broken address says "Check the params." | "We can't find that page." | the same three files show the server's words |
| m25 | `place`, booking | Offers 5:00pm at a club that opens at 9pm, and offers days it is closed, with no warning. | Times inside the hours, or a warning | `features/plan/booking/Sheet.tsx:30,88` |
| m26 | `place` | The "Write a Take" button only says that writing one from here comes soon. | No button until it works | `features/place/PlaceScreen.tsx:306` |
| m27 | `event` | A postponed event says so first, but shows the old date as if it stands, and "Get tickets" still works. | "New date to come", and tickets off | `features/event/EventScreen.tsx:299` |
| m28 | `event` | A moved event does not say if the date shown is the old or the new one. | Which date it is | `features/event/EventScreen.tsx:45` |
| m29 | `thing` | A thing to do that was never checked says nothing. Search says "Not checked yet". | "Not checked yet" | `features/thing/ThingScreen.tsx:94` |

## What was right

- **Tabs:** each tab keeps its place, the keyboard reaches all five, and every page recovers when the connection is back.
- **Search:** words, chips, filters, the map and "Clear all" work. Script text and very long text are safe.
- **Save from a link:** a link shared in fills the page. The pick is kept when a save fails, then saves. Links to other sites are refused in plain words.
- **Plus:** no money can be taken, and the page says so. The compare table carries an "Example" tag.
- **`u1/*`:** all 8 addresses are closed in both builds, and no page links to them.
- **Today and Explore:** loading shapes, empty rows with a reason, time chips, area picker, map pins, save and undo work. Location refused is said plainly, with another way.
- **Ask:** a failed ask keeps the words. With no asks left the words stay in the box. Back from a place keeps the answer. A plan starts from the picks.
- **Place, event, thing:** save, undo, directions, report, claim, book, pitch and "Plan this" work. Unknown hours are said to be unknown. Cancelled and past events have tickets and planning off.
- **Dark theme:** Today, Explore, search, save-link, plus, ask, place, event and thing were looked at, with no fault. The Plans, Activity and Me tabs were not.

## Notes for the second walk

- "NN% match" still shows on Today and Explore. pf20m is there to remove it, so it is not counted.
- A plain link pasted in the Ask box gets "What are you in the mood for?". pktilly is there to change it, so it is not counted.
- The "Get 60 asks a day with Plus" line on the no-asks-left sheet is for pf20m, so it is not counted.
- "Not for me" lasts until the app is closed. The page does not promise more.

## Limits of this walk

- Ask answered from our own list only. No model keys were set, so model answers and live web results were not seen.
- The walk ran at about 2am Nairobi time. One server and browser were set to 7pm for the evening pages.
- Some states were set in the local database: a place with no hours, places closed for now and for good, things to do, and asks used up.
- M7 was proven by running the alerts job by hand, not by waiting for its daily time.
