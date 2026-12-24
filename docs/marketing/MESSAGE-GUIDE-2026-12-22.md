# Plansy message guide

22 Dec 2026. Row PM1 of the finish plan. **Draft for Nilay's approval. Nothing is published or sent.**

**Checked against** `STATUS.md` and the code on `main` (`71d9a0ed`, 22 Dec, 22:47). Some `STATUS.md` entries still say "not merged" for work that has since landed, so the code decides.

**"On main" does not mean people can use it.** Nothing is public. The test site is an older build (9 Dec). The whole journey is not yet proven end to end (`plan/24` sections 1 and 2). Publish nothing until PM8 has checked it in the finished app.

## 1. Who it is for

| Order | Group | What they feel | What we say to them |
| --- | --- | --- | --- |
| 1 | **The organiser:** the friend who always ends up picking, calling and chasing money. 20 to 40, Nairobi, goes out twice a month or more, crew of 2 to 12 | "If it's a bad night, it's on me." | "Send one link. Let the crew choose." |
| 2 | **The friends:** the "anywhere is fine" people who get the link | "Not another app." | "Tap. You're done. No app needed." |
| 3 | **Occasion organisers:** birthdays and office teams | "I need a head count and one answer." | "One place to see who's in." |

Source: `docs/product/01-vision-and-goals.md` ("Who it is for"), `02-users-and-jobs.md` (friend group, office and birthday organisers).

## 2. The one-line promise

> **From "what are we doing tonight?" to one plan, with one link and a quick vote.**

Proof (on main): shared plan link `apps/web/app/(guest)/p/[code]`, voting `apps/mobile/src/features/plan/screens/Vote.tsx`, and the plan's result screen `Result.tsx`.

Signature line: **Everyone's in.** Second line: **From maybe to it's on.** (`brand/v2/BRAND-V2.md`, "Tagline"). Use them as lines, never as a promise that every friend will say yes.

## 3. Three supporting messages

Phone code is in `apps/mobile/src/features/`, web code in `apps/web/`.

| Message | Proof on main today | Say it honestly |
| --- | --- | --- |
| **One link. Your friends don't need the app.** | Guest page `apps/web/app/(guest)/_components/guest/GuestApp.tsx`: first tap joins, then In, Maybe or Pass in the browser. WhatsApp share: `plan/screens/Members.tsx` | Friends need no app. Do not say the organiser needs none. Plansy only opens WhatsApp with the words ready; the person sends them |
| **A vote where nobody gets put on the spot.** | `plan/screens/Vote.tsx`: totals, not names. App, web and the page friends open show them once you have voted, and to everyone in the plan once it is decided. The organiser can hide votes until the vote closes (commit `c7ed8063`). Budget and "not for tonight" are seen only by you: `apps/web/src/consumer/plan/PlanSections.tsx` | In a small plan people can still work out votes (DECISIONS #4). Who is coming is shown. The organiser can lock the plan early |
| **After the vote: book it, get there, square up.** | Message or call script for the venue: `plan/booking/Sheet.tsx`, `apps/web/src/consumer/plan/SelfBooking.tsx`. Directions and ride links: `night/logic/links.ts`. Bill split and who has paid: `night/screens/SquareUp.tsx` | **You** book: you send or call. **You** pay each other: Plansy only records amounts and "I've paid". It moves no money |

## 4. Words

| Use | Why |
| --- | --- |
| Crew, Plan, Pitch, Vote, In / Maybe / Pass, It's on, Square up, Take, Tilly (only as in section 9) | The product's own names (`brand/v2/BRAND-V2.md`, "What we call things") |
| "No app needed for your friends", "You send it", "We do the maths" | True today on main |
| Real time words: tonight, Saturday lunch, this weekend. KSh with digits | Brand voice rules |

| Avoid | Use instead |
| --- | --- |
| Anonymous, secret ballot | "Totals, not names" |
| Booked for you, instant booking, reserved | "The message is written. You send it" |
| Pay with Plansy, M-Pesa checkout | "See who owes what" |
| Every place, all events, live, open now, verified, trending | Say nothing yet |
| Safe for your allergy, halal guaranteed | Say nothing yet |
| AI-powered, the best, number one, everyone's using it | Show the screen |
| Tonightly, Respia | Plansy |

## 5. Tone

Warm, decisive, calm. Short sentences. One wink per post at most. One exclamation mark at most. Money, booking and privacy lines are plain English with no jokes and no slang. Local, not a costume: use Swahili or Sheng where a friend would, not in every line (`brand/BRAND.md` and `brand/v2/BRAND-V2.md`, voice rules).

**The app is in English.** Swahili and Sheng are for our posts only. A Nairobi speaker must check these before use.

| Moment | English | Swahili | Sheng or mixed |
| --- | --- | --- | --- |
| The question | "So, what are we doing?" | "Leo tunaenda wapi?" | "Form ni gani leo?" |
| Invite | "Pitch a spot. Vote. Done." | "Pendekeza mahali, kisha tupige kura." | "Mbogi, tupa spot tupige kura." |
| No app | "Your friends don't need the app." | "Marafiki wako hawahitaji app kupiga kura." | "Hakuna ku-download, gusa link tu." |
| Result | "It's on. Friday, 8pm." | "Imeamuliwa: Ijumaa, saa mbili usiku." | "Form iko set: Furahiday, 8pm." |

## 6. The five likeliest doubts

| Doubt | Answer | Proof |
| --- | --- | --- |
| "My friends won't download another app." | "They don't have to. They open the link and tap." | Guest page (section 3) |
| "We already have a WhatsApp group." | "Keep it. Drop one link in. The vote and the answer stay in one place. Plansy does not read your chat." | `Members.tsx` only opens WhatsApp with a message |
| "Will people see my vote or my budget?" | "Votes show as totals, not names. Your budget is yours alone. In a very small group, people may still guess a vote." | `Vote.tsx`, `PlanSections.tsx`, DECISIONS #4 |
| "Does it book the table?" | "Not yet. It writes the message or the words to say. You send or call." | `plan/booking/Sheet.tsx`, `SelfBooking.tsx` |
| "Does Plansy hold our money?" | "No. It works out each share. You pay each other." | `SquareUp.tsx`, `apps/api/src/modules/squareup/routes.ts` |

## 7. Five opening lines for short videos

Use made-up people and venues. Screens come from the finished app.

| # | Opening line | Leads into | Proof |
| --- | --- | --- | --- |
| 1 | "'Anywhere is fine.' It never is." | Pitch and vote | `plan/screens/Pitch.tsx`, `Vote.tsx` |
| 2 | "Always the one who has to choose? Send this instead." | Sharing the link | `Members.tsx` |
| 3 | "Your friend won't download apps. Good. They don't have to." | Guest vote in a browser | Guest page |
| 4 | "Form ni gani? …and the group goes quiet." | One link, votes arrive | Guest page, `Vote.tsx` |
| 5 | "The bill lands. Suddenly everyone needs the washroom." | Square up | `SquareUp.tsx` |

## 8. Claims we must NOT make yet

| Do not claim | Status and why |
| --- | --- |
| Tilly, or Plansy, books your table or buys tickets | **Not yet.** Booking agent works on made-up "(demo)" venues only (`STATUS.md`, pb5) |
| Ask Tilly anything, by chat, voice or WhatsApp | **Not yet.** No model key on staging (`STATUS.md`, 9 Dec); voice says "coming soon" (`ask/voice/VoiceSheet.tsx`); WhatsApp not live (`plan/24`, LB7) |
| It understands Swahili or Sheng | **Not yet.** Rules alone failed 20% of those picks (`plan/24`, PF29) |
| Everything on tonight, events, open hours, fresh listings, any count of places | **Not yet.** Staging has places but no events; no data job is scheduled; the 100-place check is not done (`plan/24` section 1) |
| Trending, buzz, what's hot | **Not yet.** Shown on made-up data only, behind a switch (`STATUS.md`, pu1a) |
| Safe for allergies or diets | **Never as a guarantee.** A place with unknown food data can still win, marked "not confirmed" (DECISIONS #10) |
| Friends' reviews, ratings or favourites | **Not yet.** Takes and the Takes feed are on main (`STATUS.md`, pb7), but there are no users, so there is nothing true to show |
| Reminders reach your phone | **Not yet.** Built, not proven on real phones; no store accounts (`plan/24`, PF32 and LB6) |
| Pay, deposit or split by M-Pesa inside Plansy | **Not yet.** No money moves (`STATUS.md`, pt40) |
| Download now, launch dates, a web address, prices, "free forever" | **Not yet.** No store accounts or domain (`plan/24` section 4); name not trademark-checked (`brand/NAME.md`); prices are examples (`STATUS.md`, pb2b) |
| Partner venues, user numbers, quotes, "a person checks every listing" | **None exist.** Demo venues only (`plan/24` section 6); no checker named (Q23). Never invent them |

## 9. Open choices for Nilay

1. **Signature line.** "Everyone's in." with "From maybe to it's on." (recommended, brand v2), or keep the older "Tonight, sorted."?
2. **Tilly in this month's content.** Recommended: leave Tilly and booking out until Tilly answers on the test site and real venues can be booked.
3. **Swahili and Sheng.** Recommended: English first, about 1 post in 4 mixed. Who checks the wording?
4. **What a viewer should do.** Recommended: "Join the waiting list", only once the page, domain and name check are done. Until then, no call to action.
5. **Food needs.** Recommended: keep allergy and diet out of marketing until places carry confirmed food data.

## Fix before anything goes live (found while checking)

- The draft landing page (`apps/site/src/components/sections/`) claims Tilly books the table, voice notes and WhatsApp asks, a "This is wrong" button, a person checking listings, paid data providers (DECISIONS #46 chose free sources) and allergy "hard rules". Rewrite it from this guide at PM6.
- `brand/v2/BRAND-V2.md` sample copy says "Tilly books it" and names a venue that reads like a real one ("The Alchemist Yard"). Do not reuse either.
