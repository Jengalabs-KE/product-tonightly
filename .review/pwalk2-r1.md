# pwalk2, round 1: web, first visit

Walked commit: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (branch `oracle/stack-1224a`)

Blockers: 0, Majors: 2, Minors: 21
Rows walked: 12 of 12
To walk again: 6

Real browser, made-up people, 393 px first. Then 1440 px and dark theme, except for the pages named under "How it was walked".
None of pt4, pxanyage, pxanyage2, pxrefresh, pxclosevote, pxterms2 or pvlink is in this commit or on `origin/main`. So all six rows of table B are marked AGAIN.

## Rows

| # | Page | Person | Result | Picture |
| --- | --- | --- | --- | --- |
| A1 | `/get-the-app` | anybody; organiser from a plan | minor (m1) | |
| A2 | `/save-link` | visitor, new person, returning person | **major (M1)**; minor (m2, m3) | [picture](pwalk2/save-link-lost.png) |
| A3 | `/plus` | visitor, member, API stopped | minor (m4) | |
| A4 | `/plus/upgrade` | visitor, member, double tap | minor (m5) | |
| A5 | `/plus/not-open` | visitor, member, opened directly | minor (m6, m7) | |
| A6 | `/me/plan` | visitor, member, API stopped | minor (m8, m9) | |
| B1 | `/ask` | visitor, members with and without food needs | **major (M2)**; minor (m10 to m14); AGAIN after pt4, pxanyage, pxanyage2 | [picture](pwalk2/ask-halal-silent.png) |
| B2 | `/sign-in` | new person, returning person | minor (m15 to m18); AGAIN after pxanyage, pxrefresh | |
| B3 | `/plans/new` | visitor, then new and returning person | minor (m19); AGAIN after pxclosevote | |
| B4 | `/privacy` | anybody | minor (m20); AGAIN after pxterms2, pxanyage | |
| B5 | `/terms` | anybody | minor (m21); AGAIN after pxterms2, pxanyage | |
| B6 | pages that need sign-in: `/me`, `/me/privacy`, `/activity`, `/plans`, `/takes/new`, `/seen` | visitor, new and returning person | right; AGAIN after pvlink | |

## Majors

### M1. `/save-link`: "Sign in to save" loses the link and the place

- **Does:** signed out, opens `/save-link`, pastes a TikTok link, types the place name, picks the place, taps "Sign in to save", signs in.
- **Sees:** an empty "Save from a link" page. The link and the picked place are gone, nothing is saved and nothing says so.
- **Should see:** the link and the picked place still there, or the save done and named.
- **Repeats:** tried twice, once as a new person and once as a returning person. Same both times. The database had no save for the returning person.
- **Also:** when the link comes in the page address (a share into the installed web app), the link and the search survive but the picked place does not. Tried once.
- **Where:** `apps/web/app/(consumer)/save-link/SaveLink.tsx:49`. The way back holds only the page address, and a pasted link is never in it.
- **Picture:** `pwalk2/save-link-lost.png` (before sign-in, then after).

### M2. `/ask`: a saved food need empties the answer, and Tilly says the area has no food

- **Does:** a member saves Halal at sign-up, then asks "dinner in Westlands".
- **Sees:** "Nothing on our list yet for food in Westlands. Try another area or day." Nothing says that Halal was used. A visitor and a member with no needs get 5 picks for the same words.
- **Should see:** that their saved Halal need was used and no place is confirmed for it, with a way to change it.
- **Repeats:** two accounts. One asked 4 different things (Westlands twice, Kilimani drinks, Karen lunch) and got this each time. Visitors got 5 to 7 picks for the same four.
- **Limit of this test:** the made-up places carry no diet marks at all, so every answer is empty here. With real data fewer answers will be empty. The missing words are the fault.
- **Where:** `services/agents/src/finder/router.ts:442-465` (the empty answer leaves out the "left out" count) and `noResultsMessage` near line 1385.
- **Picture:** `pwalk2/ask-halal-silent.png` (visitor, then the member with Halal).

## Minors

Paths are under `apps/web/` unless they start with `services/`, `packages/` or `apps/api/`.

| # | Page | Does and sees | Should see | Where |
| --- | --- | --- | --- | --- |
| m1 | `/get-the-app` | The button on every laptop page says "Get the app". It opens a page that says there is no app yet. The page itself is honest and has no store button. | A label that fits, such as "About the app" | `src/consumer/components/Nav.tsx:43` |
| m2 | `/save-link` | With the API stopped, the place search says "No match. Try the name of the place." | That the search did not work | `app/(consumer)/save-link/SaveLink.tsx:34` |
| m3 | `/save-link` | Places to pick show a raw kind ("street-food") and no area, so two places with one name look the same. | A plain kind and the area | `app/(consumer)/save-link/SaveLink.tsx:87` |
| m4 | `/plus` | Group has a price (KES 799) but nothing says who it is for, and only Plus can be chosen. | A line about Group, or no Group column | `src/consumer/plus/Plus.tsx:53` |
| m5 | `/plus/upgrade` | One "Example" tag, stretched into a full-width bar, away from the two prices and with no explanation. | "Example" beside each price, or the line `/plus` has | `src/consumer/plus/Plus.tsx:83` |
| m6 | `/plus/not-open` | A visitor reads "We can tell you in the app when it opens", but has no button and no way to sign in for it. | A sign-in link, or not that sentence | `src/consumer/plus/Plus.tsx:132` |
| m7 | `/plus/not-open` | A member who already asked to be told still sees "Tell me when it opens". | That it is already saved | `src/consumer/plus/Plus.tsx:134` |
| m8 | `/me/plan` | Signed out, the page says "Plan this with friends?", which is not about this page. | "Sign in to see your plan and today's asks" | `app/(consumer)/me/plan/page.tsx:8` |
| m9 | `/me/plan` | Left open while an ask is made in another tab, it keeps the old count (2 when the server had 3) until a reload. A fresh open is always right. | The new count on return to the tab | `src/consumer/plus/Plus.tsx:186` |
| m10 | `/ask` | On cards with a source link, "Open source (Plansy listing, opens in a new tab)" prints over the line "Found on Plansy listing, checked 11 days ago". Phone and laptop, light and dark. | Only "Open source", below the line. The hidden-text style is not loaded on this page. | `packages/ui-web/src/explore/ExploreParts.tsx:138` |
| m11 | `/ask` | With a nut allergy saved, the warning on each card is cut at the card's edge on a phone ("Tell the venue bef"), and it says "tree_nut". Fix this one first: it is food safety advice. | The whole sentence, and "tree nuts" | `app/(consumer)/ask/AskCard.tsx:17` |
| m12 | `/ask` | Nothing found ends with "Want me to tell you if one shows up?" and there is no way to say yes. | A button, or not that sentence | `services/agents/src/finder/router.ts:1396` |
| m13 | `/ask` | At the daily limit, the page says it twice, then adds "Nothing matches all of that. Try fewer words". A visitor also gets "Back to my plan". | The limit once, and nothing about matches | `app/(consumer)/ask/AskAnswer.tsx:108` |
| m14 | `/ask` | A visitor who typed a budget reads "Left out 2 places that don't fit your needs." | "over your budget"; a visitor has no saved needs | `services/agents/src/finder/router.ts:440` |
| m15 | `/sign-in` | In dark theme only the "p" of the Plansy logo above the form can be seen. | The whole logo | `src/consumer/session/SignIn.tsx:250` |
| m16 | `/sign-in` | Opening the terms or privacy page from the form and going back clears the number and the tick. | Both kept | `src/consumer/session/SignIn.tsx:261` |
| m17 | `/sign-in` | "Change number", then "Send code" for the same number within 30 seconds, says "Too many tries. Wait a little and try again. Try again in 1 min." after one try. | How long until a new code can be sent | `apps/api/src/lib/errors.ts:24` |
| m18 | `/sign-in` | The last button says "Go to Today" but goes back to where they came from (right place, wrong words). | "Done", or the page's name | `src/consumer/session/SignIn.tsx:385` |
| m19 | `/plans/new` | After "Keep it in this browser", a named plan's row on `/plans` does not show its place. The place is kept and does move to the account. | The place's name in the row | `src/consumer/plan/KeptPlans.tsx:86` |
| m20 | `/privacy` | "What we collect and why" does not list the food needs or the likes that sign-up asks for. | Both listed | `app/(consumer)/privacy/page.tsx:14` |
| m21 | `/terms` | The foot of every page links to Privacy and not to Terms. Outside sign-up, no link to Terms was found on the pages walked. | A Terms link beside Privacy | `src/consumer/components/Nav.tsx:85` |

## What was right

- `/save-link`: text that is not a link, a link that is not secure, and a link to another site each get their own plain reason. A signed-in save works, a double tap saves once without an error, and "Want to go" goes to 1. With the API stopped the save says why, and the link and place stay.
- `/plus` pages: no card, no number and no payment is asked for. Continue ends at "Payment is not open yet", also on a double tap. All pages open with the API stopped.
- `/me/plan`: 0, 1, 2, 3 and 20 of 20 each matched the server. With the API stopped it shows a dash and says the count did not load.
- `/ask`: budget and area were used, and each pick had a source and a date. Opening a pick, coming back and "Plan this" work. A visitor with no typed limits was told of no needs.
- `/sign-in`: a wrong code and an old code get plain help. Leaving at the name step and coming back returns to that step. The health question is on its own page with its own tick. Sign out and in again works. A `next` address on another site is refused.
- `/plans/new`: the plan stays after the tab is closed. It moved with its place into a new account. Two kept plans moved into an account that already had one, and the older plan stayed.
- `/privacy` and `/terms`: every link opens a real page. With no landing address, `/child-safety` and `/delete-account` show as plain text. "18 or over" agrees with sign-up. The terms say "Draft", and the gaps in square brackets are for pxterms2.
- Pages that need sign-in: each says why, Back works, and all six return to the same page after sign-in and after a new account.

## How it was walked

- SQL was used to set one person's asks to 20, and to clear the send-code waits between sign-ins. Everything else was clicked.
- A page we cannot read (`/save-link`): the app never opens the link, so there is nothing to fail. Links to other sites and broken links were tried instead.
- Slow connection: `/me/plan` and `/ask` at 400 kbit/s with 400 ms delay. `/ask` says "Looking for what fits…" and had not answered after 8 seconds, when the check stopped. `/me/plan` had no words for at least 5 seconds, then a dash. The check stopped before the count came.
- The browser console had no page errors. It had warnings about style files loaded early and not used.
- Keyboard: checked on `/save-link`, `/sign-in` and `/plus/upgrade` only. Everything used there could be reached.
- Not seen at 1440 px or in dark theme: the six pages that need sign-in (B6), and `/me/plan` while signed in. The cut warning in m11 was seen at phone width only.
- Not tried: a real model behind Tilly (only the rules answered), and the landing address set.
