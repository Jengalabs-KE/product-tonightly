# "I decide": marketing drafts

23 Dec 2026. Row pm9. **Drafts for Nilay. Nothing is filmed, posted or sent.**

One person has a place in mind. They ask the group "who wants to go?". Friends say yes, no, or suggest something. That person decides, then tells the group.

- `VIDEOS.md`: three video scripts.
- `PICTURES.md`: three picture posts, with captions. The words are also in `posts.json`, for the picture builder.
- This page: the two single lines, where each piece goes in the month, what is true today, and what other files need.

## Every piece waits for the feature

Checked against the code on `main` (`dfcf13d55`), 23 Dec 2026.

| | State |
| --- | --- |
| The web screens, the link and the preview picture | On `main`. Switched off for the public (`I_DECIDE` in `packages/contracts/src/i-decide.ts`) |
| The phone app | **Not built.** The app has no "Ask the group" button |
| The link opening the app | **Not built.** It opens the web page |
| The preview inside a real WhatsApp chat | **Not checked yet.** It was checked as a picture file only |
| A suggestion typed in a friend's own words | On `main`, behind a second switch that is also off. Left out of these drafts |

**Use a piece only when all of these are true:**

- [ ] Nilay has switched the feature on for the public.
- [ ] The preview picture has been seen in a real WhatsApp chat.
- [ ] Someone who wrote none of this has walked the screens and checked each claim (row PM8).
- [ ] Nilay has said yes to that piece.
- [ ] The rules in "Before anything is posted" of the content calendar are met.

## What we may say, and the screen that proves it

Web files are in `apps/web/`. The message words are in `packages/contracts/src/i-decide.ts`.

| We may say | Proof on `main` | Say it honestly |
| --- | --- | --- |
| Ask the group about one place | `src/consumer/plan/AskGroup.tsx`: "Ask the group", "Make the link" | On the web. Do not show the phone app |
| The chat shows the question as a picture | `app/(guest)/_og/i-decide-card.tsx` | The picture is a drawing, never a photo of the place |
| Friends say yes, no, or suggest something, with no app | `app/(guest)/_components/guest/IDecideGuest.tsx`: "No app needed", "Suggest something else" | The person asking needs an account. A friend who is signed in cannot suggest yet |
| You decide. Nobody votes | `src/consumer/plan/IDecideHome.tsx`: "Use this" | Do not call an answer a vote |
| After a new time or place, friends are asked again | `IDecideGuest.tsx`: "changed after you answered. Can you make it?" | An old yes is not counted for the new time |
| The update is written. You send it | `src/consumer/plan/SendToGroup.tsx`: "Nothing is sent until you send it yourself. You pick the chat." | **Plansy never posts in the group.** Always show the person's own tap |
| Say if it is off | `IDecideHome.tsx`: "Call it off" | The same: the person sends it |

**Never say or show:** that Plansy posts, sends or tells the group by itself; that the link opens the app; that a table is booked; that everyone will come; any age; any web address.

## One line each

Both wait for the feature.

- **Landing page:** Already know the place? Ask the group, see who's in, and you decide.
- **Tester invite:** Have a place in mind? Tap "Ask the group" and send the link. Friends say yes, no, or suggest something. You decide.

Screens that prove both: "Ask the group" and the plan page.

## Where they go in the month

The calendar has 21 pieces. Three of these take the place of a piece and three join on an empty Saturday. The month grows to 24, so by three.

| Week | Slot | Now | With "I decide" | Why |
| --- | --- | --- | --- | --- |
| 1 | | No change | No change | The first week tells one story: the group chooses |
| 2 | Wed 12:30 | P5, "In or out? One tap" | **ID-P1 replaces P5** | The same idea, yes or no, with the question in the chat |
| 2 | Thu 17:00 | V4, "one tap and you're in" | **ID-V1 replaces V4** | V4 has to be filmed again anyway |
| 2 | Sat 11:00 | Empty | **ID-V2 joins** | A Sunday brunch, seen the day before |
| 3 | Wed 12:30 | P8, "hide the votes" | **ID-P2 replaces P8** | A week about voting should say when no vote is needed |
| 3 | Sat 11:00 | Empty | **ID-V3 joins** | A team lunch, for office organisers |
| 4 | Sat 11:00 | Empty | **ID-P3 joins** | The week is about "It's on", and this is how the group hears |

If the feature is still off when a week comes, P5, V4 and P8 stay and the Saturdays stay empty.

Swahili and Sheng: V4 takes one mixed line with it. ID-P1 and ID-V3 each bring one, so the month has 6 mixed pieces of 24, or 1 in 4. A Nairobi speaker checks both lines first.

## Changes other files need

None of these files was edited here.

| File | Change |
| --- | --- |
| `docs/marketing/CONTENT-CALENDAR-2026-12-22.md` | The six rows above, once Nilay approves them. Its Swahili and Sheng count, and "Count: 1 main video, 8 short videos, 12 picture posts" |
| `docs/marketing/MESSAGE-GUIDE-2026-12-22.md` | Add "I decide" beside the group vote: "Have a place in mind? Ask the group. You decide." |
| `docs/marketing/TEST-INVITE-2026-12-22.md` and `TEST-GUIDE-2026-12-22.md` | The tester line above, when the test site has the feature on. Both texts should also be read for age wording: the invite says who the test is for by age, and the order for this work is no age claim of any kind |
| `brand/pack.json` | Two allowed claims: "Friends say yes, no or suggest something from a link. You decide." and "Plansy writes the update. You send it." |
| `brand/social/src/panels.mjs` | Three new panels: `askPreview`, `askAnswers`, `askUpdate`. Each is described in `PICTURES.md` |
| `docs/marketing/posts/posts.json`, `brand/social/check.py` | The builder reads only this list and the check expects 12 posts. Both must learn the three new posts |
| `brand/social/covers.json` | A cover for each of the three videos. The words are in `VIDEOS.md` |
| `apps/site/src/components/sections/Hero.astro` | The landing line. The page also says Tilly books and that a yes waits at a deadline. The message guide already lists it for a rewrite |

## Your choices

- ☐ These three replace P5, V4 and P8: ____________
- ☐ Three extra pieces on Saturdays: ____________
- ☐ The last scene, people at the table: a drawing (recommended), or friends on camera with written consent: ____________
- ☐ Who checks the two Swahili and Sheng lines: ____________
