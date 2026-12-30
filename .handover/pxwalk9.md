# pxwalk9: the small findings of an earlier walk (phone, finding places and events)

Status: started

Base: 467162255. The walk's report is `.review/pwalk9-r1.md` (29 minor findings, m1 to m29).

## Table: every minor on today's code (read before any change)

"Closed" means closed before this piece. "Mine" means the file is in one of the four folders this piece owns (explore, place, search, tonight).

| # | In short | On today's code | What happens to it |
| --- | --- | --- | --- |
| m1 | Tapping the open tab does not go to the top | Still open | Left: the tab bar is in the shell, not my folder |
| m2 | Activity shows one error twice | Still open | Left: activity is not my folder |
| m3 | An emoji alone shows results as if they matched | Still open | Mend |
| m4 | Search has no Back button | Still open | Mend |
| m5 | No button to clear the search words | Still open | Mend |
| m6 | Price and rating groups have no title | Still open | Mend |
| m7 | Result cards sit further in; a second outline in a browser | Still open | Mend the edge. Outline left: the field is in the shared kit |
| m8 | A bare site address is taken as a link | Still open | Mend on the phone. The shared rule is not my file |
| m9 | The saved line does not name the place | Still open | Mend |
| m10 | Places to pick show a raw kind and no area | Still open | Mend |
| m11 | Save from a link has no Back button | Still open | Mend |
| m12 | Plan page signed out has no sign-in button | Still open | Left: Plus is not my folder |
| m13 | KES beside KSh; nothing says who Group is for | Still open | Left: Plus and the shared contracts are not mine; the Group line needs the owner's words |
| m14 | Times written two ways on Today | Still open | Mend |
| m15 | The search button floats over the page | Still open | Mend |
| m16 | An event date runs under the heart | Still open | Mend |
| m17 | "something cheaper" forgets the search | **Closed** by ff90cbe02; held by `services/agents/test/ask-words.test.ts` ("something cheaper") | Nothing to build |
| m18 | An offer to tell you later, with no way to say yes | **Closed** by ff90cbe02; held by `services/agents/test/ask-words.test.ts` ("no offer to tell you later") | Nothing to build |
| m19 | A line about web searches when web search is off | Still open (by reading: `livePerDay` 0 reads as "none left") | Left: the ask box is not to be changed |
| m20 | Every ask fails in the browser build | Still open by reading; not run in a browser | Left: the ask box is not to be changed |
| m21 | A pick says "Verified" with no old-hours warning | Still open (a place pick is called old after 8 days only in how the line is drawn; no words) | Left: the ask box is not to be changed |
| m22 | A closed place still shows hours, "Call ahead", "Walk-in only" | Still open | Mend |
| m23 | A page not listed any more offers only Back | Still open | Mend for place. Event and thing pages are not mine |
| m24 | A broken address says "Check the params." | Still open | Mend for place. Event and thing pages are not mine |
| m25 | Booking offers times outside the opening hours | Still open | Left: bookings are not to be changed |
| m26 | "Write a Take" only says it comes soon | Still open (there is still no screen it could open from a place) | Mend |
| m27 | A postponed event shows the old date, tickets on | Still open | Left: event pages are not to be changed |
| m28 | A moved event does not say which date is shown | Still open | Left: event pages are not to be changed |
| m29 | A thing never checked says nothing | Still open | Left: the thing page is not my folder |

Nothing was found to be "no longer true".
