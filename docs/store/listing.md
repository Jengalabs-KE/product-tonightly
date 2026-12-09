# Store listing: Plansy (App Store and Google Play)

Status: draft for Nilay, 3 Dec 2026; updated 8 Dec 2026 with the seller, contact email, site pages and AI providers. Nothing here has been submitted, uploaded or signed up for.
This page holds copy you can paste into App Store Connect and Google Play Console. It describes only what the app does today (section 1).

How to read it:

- Each copy field has a heading like `#### [apple.name]` and a code block under it. The code block is the exact text to paste. `tests/unit/store-listing.test.ts` reads these blocks and checks the limits.
- `TO CONFIRM: ...` means only Nilay can give that value. Nothing is invented.
- `<site>` means the public website address. It is not decided (domain still open, decision 25). The pages themselves are built in `apps/site/` and use relative links, so only the domain is missing.

## 1. What the app really does today

Read from `apps/mobile/app/`, `apps/mobile/src/features/`, `apps/mobile/src/shell/` and `apps/api/src/` on 3 Dec 2026. Status words: `works` = the screen calls a route the API serves and mounts; `opens soon` = the screen shows "opens soon" or "coming soon" because the route is not served; `stub` = a placeholder or a local stand-in. "In store copy" says whether the copy below claims it. The test fails if a feature is claimed while its status is not `works`.

| ID | Feature | Status | In store copy | Proof (files) |
| --- | --- | --- | --- | --- |
| F01 | Sign in with a phone code (SMS code, then onboarding) | works | yes | `apps/mobile/src/shell/session.ts`, `apps/mobile/app/sign-in.tsx`, `apps/api/src/modules/auth/routes.ts` |
| F02 | Start a plan, share an invite link, answer times | works | yes | `apps/mobile/src/features/plan/screens/NewPlan.tsx`, `apps/mobile/src/features/plan/screens/Members.tsx`, `apps/api/src/modules/plans/routes.ts` |
| F03 | Suggest places (pitches) and vote, by list or by swipe | works | yes | `apps/mobile/src/features/plan/screens/Pitch.tsx`, `apps/mobile/src/features/plan/screens/Vote.tsx`, `apps/api/src/modules/votes/routes.ts`, `apps/api/src/modules/pitches/routes.ts` |
| F04 | Chat inside a plan | works | yes | `apps/mobile/src/features/plan/screens/PlanHome.tsx`, `apps/api/src/modules/chat/routes.ts` |
| F05 | Explore, search and open place and event pages | works | yes | `apps/mobile/src/features/explore/ExploreScreen.tsx`, `apps/mobile/src/features/search/SearchScreen.tsx`, `apps/mobile/src/features/place/PlaceScreen.tsx`, `apps/api/src/modules/places/routes.ts` |
| F06 | Save places and events | works | yes | `apps/mobile/src/features/explore/hub/saves.ts`, `apps/api/src/modules/saves/routes.ts` |
| F07 | Takes: short reviews of places and events, with reactions and comments | works | yes | `apps/mobile/src/features/takes/Composer.tsx`, `apps/mobile/src/features/takes/PlaceTakes.tsx`, `apps/api/src/modules/takes/takes.ts` |
| F08 | Ask Tilly by typing (AI answers from our places and events) | works | yes | `apps/mobile/src/features/ask/AskScreen.tsx`, `apps/api/src/modules/ask/routes.ts` |
| F09 | On the night: "We're here", "Home safe", "Did you go?" | works | yes | `apps/mobile/src/features/night/screens/Night.tsx`, `apps/mobile/src/features/night/screens/HomeSafe.tsx`, `apps/api/src/modules/night/routes.ts` |
| F10 | Square up: work out who owes what | works | yes | `apps/mobile/src/features/night/screens/SquareUp.tsx`, `apps/api/src/modules/squareup/routes.ts` |
| F11 | Parties (host and share a party) | works | no | `apps/mobile/src/features/party/screens/Party.tsx`, `apps/api/src/modules/parties/routes.ts` |
| F12 | Activity list and notification settings | works | no | `apps/mobile/src/features/activity/index.tsx`, `apps/api/src/modules/system/routes.ts` |
| F13 | Voice Ask (hold to talk) | opens soon | no | `apps/mobile/src/features/ask/voice/VoiceSheet.tsx` |
| F14 | Voice notes for Takes, photo uploads for Takes | opens soon | no | `apps/mobile/src/features/takes/Composer.tsx` |
| F15 | Booking a table or tickets from a plan | stub | no | `apps/mobile/src/features/plan/data/bookingPort.tsx` |
| F16 | Seen: friends' Takes feed | opens soon | no | `apps/mobile/src/features/me/data/routes.ts`, `apps/mobile/src/features/tonight/TonightScreen.tsx` |
| F17 | Explore and Tonight feeds (ranked lists such as "Right now") | opens soon | no | `apps/mobile/src/features/explore/FeedScreen.tsx`, `apps/mobile/src/features/tonight/TonightScreen.tsx` |
| F18 | Find friends from contacts | opens soon | no | `apps/mobile/src/features/plan/screens/Members.tsx` |
| F19 | Block a person | opens soon | no | `apps/mobile/src/features/me/People.tsx`, `apps/mobile/src/features/me/data/routes.ts` |
| F20 | Report a person, Take or comment | works | no | `apps/mobile/src/features/takes/Report.tsx`, `apps/api/src/modules/takes/moderation.ts` |
| F21 | Report a place or event | opens soon | no | `apps/mobile/src/features/place/sheets.tsx` |
| F22 | Delete account from the app, download my data | opens soon | no | `apps/mobile/src/features/settings/Data.tsx`, `apps/api/src/modules/privacy/contract.ts` |
| F23 | Sign in with Google or Apple | opens soon | no | `apps/mobile/src/features/onboarding/__tests__/screens.test.tsx` |
| F24 | Kiswahili | opens soon | no | `apps/mobile/src/features/settings/Account.tsx` |

Notes on the table:

- F08: the Ask routes run, but with no model keys set the API answers from a fixture. Real answers need the production model keys (a Nilay decision).
- F22: the app calls `POST /me/delete`, `GET /me/data-requests` and `POST /me/data-requests/export` (`apps/mobile/src/features/me/data/routes.ts`, marked `pending`). The API serves different paths: `/me/account-deletion` and `/me/data-export` (`apps/api/src/modules/privacy/contract.ts`). So the screen says "Deleting from the app opens soon". This is a blocker for both stores.
- F19: `PUT /users/:userId/block` and `GET /me/blocks` are not served by the API (no route in `packages/contracts` or `apps/api/src`). Apple 1.2 needs blocking.
- F15: the release build has no booking routes (`apps/api/src/modules/bookings/self/` is not mounted in `apps/api/src/app.ts`). The copy does not promise booking.
- F16: the Seen module is not mounted in the API (`apps/api/src/modules/seen/mount.ts` says so).
- F05: the pages work, but how many real places and events a build shows depends on the data loaded in that database. Check before screenshots.

## 2. Unconfirmed values (Nilay only)

| Value | Where used | State |
| --- | --- | --- |
| Seller and developer name | Apple seller, Google developer name | Decided (8 Dec 2026): **Nucleus Cloud Limited**, company number PVT-AJUX26XK, trading as Jenga Labs. Registered address: TO CONFIRM |
| Public website and domain | Marketing, privacy, deletion, support URLs | TO CONFIRM: domain (decision 25 open). Paths are fixed: `/`, `/support/`, `/privacy/app/`, `/delete-account/`, `/child-safety/`, `/terms/` |
| Support email | Google contact email, Apple support | Decided: **support@nucleus.business** (one address for support, privacy and child safety) |
| Support URL | Apple | Decided: `<site>/support/` (built in `apps/site/src/pages/support/`) |
| Name "Plansy" cleared | Both stores | TO CONFIRM: trademark search and domain (decision 25) |
| Permanent app ID | Both stores | Decided: `com.jengalabs.plansy`. `apps/mobile/app.json` still has `app.tonightly.dev` (another part owns the change) |
| AI providers | In-app consent, privacy notice, store privacy forms | Decided: Groq, Inc., Cerebras Systems Inc. and Google LLC (Gemini API), all USA, tried in that order (Plan 19 rows 1.10 to 1.11). Today none receives data: no model key is set. Paid tier or no-training contract: TO CONFIRM (Nilay and the advocate) |

## 3. Apple App Store copy

Limits: name 30, subtitle 30, promotional text 170, description 4000, keywords 100 bytes, what's new 4000.

#### [apple.name]

```
Plansy: Plan Your Night Out
```

#### [apple.subtitle]

```
Decide tonight with friends
```

#### [apple.promo]

```
Pick tonight's plan with your group. Suggest places, vote together and ask Tilly, our AI helper, for ideas in Nairobi.
```

#### [apple.description]

```
What are we doing tonight? Plansy helps your group decide.

Start a plan, share one link with your friends, and let everyone suggest a place. Then vote together, by list or by swiping. When the votes are in, you have a plan.

PLAN TOGETHER
- Start a plan for dinner, drinks, an event or a night out.
- Share a link so friends can join and say what time suits them.
- Suggest places and events. Everyone votes.
- Chat inside the plan.

FIND SOMETHING GOOD
- Explore places and events around Nairobi.
- Search for a place or an event.
- Save places and events for later.
- Read Takes: short reviews from people on Plansy. A Visited mark shows who checked in.

ASK TILLY
Tilly is our AI helper. Type what you want, like "rooftop for six on Friday, halal", and Tilly suggests places and events. Tilly is an AI and can be wrong, so check details such as prices, times and age limits with the venue before you go. What you type to Tilly is sent to a third-party AI service to get an answer.

ON THE NIGHT
- Tap "We're here" so your group knows you arrived.
- Tap "Home safe" when you get home.
- Square up: work out who owes what for the bill.

AFTER
- Write a Take about where you went, so friends know what to expect.

GOOD TO KNOW
- Plansy asks before it uses your location. You can say no and still use the app.
- You sign in with a code sent to your phone.
- Plansy is for people aged 18 and over.
- Launching first in Nairobi, Kenya.
- Plansy is not the venue. Prices, times, door rules and bookings are the venue's.
```

#### [apple.keywords]

```
nightlife,restaurants,bars,events,group plans,vote,going out,Nairobi,dinner,friends,tonight
```

#### [apple.whatsnew]

```
Welcome to Plansy, the first version.

- Start a plan and share a link with your friends.
- Suggest places and events, then vote by list or by swiping.
- Chat inside the plan.
- Explore and search places and events around Nairobi, and save the ones you like.
- Ask Tilly, our AI helper, for ideas by typing.
- Share Takes: short reviews of where you went.
- On the night, tap "We're here" and "Home safe", and square up the bill.
```

#### [apple.category]

```
Primary: Lifestyle. Secondary: Food & Drink.
```

#### [apple.support_url]

```
<site>/support/
```

#### [apple.marketing_url]

```
<site>/
```

#### [apple.privacy_url]

```
<site>/privacy/app/
```

## 4. Google Play copy

Limits: title 30, short description 80, full description 4000, release notes 500.

#### [google.title]

```
Plansy: Plan Your Night Out
```

#### [google.short]

```
Pick tonight's plan with friends. Suggest places, vote and go out together.
```

#### [google.full]

```
What are we doing tonight? Plansy helps your group decide.

Start a plan, share one link with your friends, and let everyone suggest a place. Then vote together, by list or by swiping. When the votes are in, you have a plan.

PLAN TOGETHER
- Start a plan for dinner, drinks, an event or a night out.
- Share a link so friends can join and say what time suits them.
- Suggest places and events. Everyone votes.
- Chat inside the plan.

FIND SOMETHING GOOD
- Explore places and events around Nairobi.
- Search for a place or an event.
- Save places and events for later.
- Read Takes: short reviews from people on Plansy. A Visited mark shows who checked in.

ASK TILLY
Tilly is our AI helper. Type what you want, like "rooftop for six on Friday, halal", and Tilly suggests places and events. Tilly is an AI and can be wrong, so check details such as prices, times and age limits with the venue before you go. What you type to Tilly is sent to a third-party AI service to get an answer.

ON THE NIGHT
- Tap "We're here" so your group knows you arrived.
- Tap "Home safe" when you get home.
- Square up: work out who owes what for the bill.

AFTER
- Write a Take about where you went, so friends know what to expect.

GOOD TO KNOW
- Plansy asks before it uses your location. You can say no and still use the app.
- You sign in with a code sent to your phone.
- Plansy is for people aged 18 and over.
- Launching first in Nairobi, Kenya.
- Plansy is not the venue. Prices, times, door rules and bookings are the venue's.
```

#### [google.release_notes]

```
Welcome to Plansy, the first version. Start a plan, share a link, suggest places, vote, chat, explore and search places and events around Nairobi, ask Tilly for ideas, share Takes, and square up the bill.
```

#### [google.category]

```
Lifestyle (tags: Events, Food & drink if offered). If Google treats the app as social because of user posts, the child safety standards page is ready: <site>/child-safety/ (contact support@nucleus.business).
```

#### [google.contact_email]

```
support@nucleus.business
```

#### [google.website]

```
<site>/
```

#### [google.privacy_url]

```
<site>/privacy/app/
```

#### [google.deletion_url]

```
<site>/delete-account
```

The page is built (`apps/site/src/pages/delete-account/`). It names Plansy and Nucleus Cloud Limited, gives the in-app steps, an email route that works without the app, and what is deleted and kept. Google's form takes the address with or without the final `/`.

## 5. Age rating answers

The aim is 18+ in both stores: the terms say 18 or over (`docs/legal/02-terms-of-use.md`, line 17) and the app lists bars and nightlife.

How the stores' pages were read: on 3 Dec 2026 the Apple page "Age ratings values and definitions" was fetched. It names the topics in the Apple table below and the global ratings 4+, 9+, 13+, 16+, 18+. That reading was a summary of the page; the answer choices were not visible, and the page did not say how to choose a higher rating than the calculated one. Google's content rating help page (3 Dec 2026) names the rating bodies but not the questionnaire questions. **The exact questionnaire wording for both stores is unverified.** Open each console's questionnaire and confirm every row before you answer.

### Age rating: App Store

| Topic (Apple's name) | Answer | Why |
| --- | --- | --- |
| Parental controls | None | The app has no parental controls. |
| Age assurance | None | Sign-up asks for a phone number only. The privacy notice says we ask for a date of birth, but no screen does. Fix one or the other (section 7). |
| Unrestricted web access | None | Venue links open in the phone's browser. The app has no browser of its own. Confirm in the questionnaire. |
| User-generated content | Yes | Takes, comments and plan chat. |
| Social media | Yes | People can follow others and read their Takes. Answer Yes to be safe. |
| Messaging and chat | Yes | Plan chat between plan members. |
| Shared location | Yes | "We're here" tells the plan group. Location is asked at first use and no history is kept. |
| Advertising | None | The app shows no ads. |
| Profanity or crude humor | Infrequent | Comes only from what users write. |
| Horror or fear themes | None | Not in the app. |
| Alcohol, tobacco or drug use or references | Frequent | Bars, clubs and nightlife are the core content. |
| Dating and relationships | None | Not a dating app. |
| Medical or treatment information | None | Not in the app. |
| Health or wellness topics | None | Diet and allergy answers are private preferences, not health content. |
| Mature or suggestive themes | None | None written by us. Users can write what they like, which the report tools cover. |
| Sexual content or nudity | None | None. |
| Graphic sexual content and nudity | None | None. |
| Cartoon or fantasy violence | None | None. |
| Realistic violence | None | None. |
| Prolonged graphic or sadistic realistic violence | None | None. |
| Guns or other weapons | None | None. |
| Gambling | None | None. |
| Simulated gambling | None | None. |
| Contests | None | None. |
| Loot boxes | None | None. |
| AI chat | Yes (say so in review notes) | Ask Tilly is built to send typed text to Groq, Cerebras or Google (Gemini API), in the USA. Today no model key is set, so nothing is sent. Apple has no row for it on the definitions page read. State it in review notes. The in-app consent screen (wording `c-ai-1`, Apple 5.1.2(i)) is being added (checklist 5). |
| In-app purchases | None | `apps/mobile` has no purchase code (searched `purchase`, `billing`, `storekit`, `stripe`, `revenuecat`). |

Calculated rating will likely be 16+ or 18+ because of frequent alcohol references and user content.

**Final rating to set: 18+.** How: in App Store Connect open App Information, then Age Rating, and answer the questionnaire. If the result is below 18+, use the option there to set a higher rating than the calculated one (the research note of 4 Dec 2026 says a higher rating is allowed; the Apple page read did not describe the step, so check the screen). Icon and screenshots must still suit all ages: no alcohol or party pictures on the icon or first screenshots.

### Age rating: Google Play

| Topic | Answer | Why |
| --- | --- | --- |
| App category in the questionnaire | A non-game category (not a game) | Plansy is not a game. Pick the closest non-game option the console offers. Confirm in the console. |
| Violence | No | None. |
| Sexual content and nudity | No | None written by us. |
| Language (profanity) | No from us; user posts only | Users can write what they like. Report tools cover it. |
| Controlled substances: alcohol, tobacco, drugs | Yes: references to alcohol | Bars and nightlife are listed. The app does not sell or serve alcohol. |
| Gambling and simulated gambling | No | None. |
| User interaction: users can communicate | Yes | Plan chat, Take comments. |
| Users can share content | Yes | Takes. |
| Shares the user's location with others | Yes | "We're here" tells the plan group. |
| Digital purchases | No | No purchase code in `apps/mobile`. |
| AI-generated content | Yes (declare if asked) | Ask Tilly writes answers. Google says AI output must not be offensive or deceptive. |
| Target audience | 18 and over only | Terms say 18 or over. Pick only the 18+ age group in Play Console, App content, Target audience. |

**Final rating to aim for: 18+.** How: Google's questionnaire (IARC) calculates the rating from the answers above, and Google says the shown rating may differ. You cannot lift it by hand, so the Target audience answer (18 and over only) is how Plansy says it is for adults. The questionnaire's wording is unverified (see above).

## 6. Reviewer notes

#### [review.notes]

```
Plansy helps a group decide what to do tonight. Friends start a plan, suggest places, vote and chat. People can also explore places and events, read and write short reviews called Takes, ask an AI helper called Tilly for ideas, and on the night tap "We're here" and "Home safe" and square up the bill.

Sign-in is by a code sent by SMS to a phone number. There is no password and no Google or Apple sign-in in this version.

Reviewer login: TO CONFIRM: a fixed reviewer phone number and a fixed code that works from any country; the sign-in code system must accept it for reviewers, and this is not built yet.

Account deletion: TO CONFIRM: path in the app once it works (Settings, Privacy, Delete my account).

Tilly: Tilly is an AI. What a person types to Tilly is sent to a third-party AI service (TO CONFIRM: provider). TO CONFIRM: before submission the app must ask first and the Ask screen must say Tilly is an AI; today it does neither.

User content: people can report a Take, a comment or a person from the app. TO CONFIRM: block and a published contact for reports.

Plansy takes no payments in this version. Bookings, tickets and prices are with the venue.

Back end: TO CONFIRM: the live API address the build talks to, which must be running during review.
```

The block above is what the build of 3 Dec 2026 supports, and `tests/unit/store-listing.test.ts` holds it to that. Paste the next version below instead once the build you submit has the AI consent screen (`c-ai-1`), working in-app deletion and the reviewer sign-in set on the server. When it does, move this text into the `[review.notes]` block and update the test's allow list and its two reviewer-notes checks in the same change.

#### Reviewer notes, next version (not checked by the copy test)

```
Plansy helps a group decide what to do tonight. Friends start a plan, suggest places, vote and chat. People can also explore places and events, read and write short reviews called Takes, ask an AI helper called Tilly for ideas, and on the night tap "We're here" and "Home safe" and square up the bill.

Sign-in is by a code sent by SMS to a phone number. There is no password and no Google or Apple sign-in in this version.

Reviewer login: Sign in with the reviewer phone number and code given in App Review Information. No SMS is sent to that number.

Account deletion: In the app, open Me, then Settings, then Delete my account (under Privacy). Without the app: <site>/delete-account/.

Tilly: Tilly is an AI. Before the first question is sent, the app asks permission and names the AI providers: Groq, Cerebras and Google (Gemini API), in the USA. In this build no model key is set, so Tilly answers from prepared answers and no question is sent to them.

User content: people can report a Take, a comment or a person from the app. Child safety standards: <site>/child-safety/. Contact for support and reports: support@nucleus.business.

Seller: Nucleus Cloud Limited, Kenya (trading as Jenga Labs).

Plansy takes no payments in this version. Bookings, tickets and prices are with the venue.

Back end: TO CONFIRM: the live API address the build talks to, which must be running during review.
```

Notes for Nilay (not for pasting):

- The reviewer number and code are typed only into App Review Information (Apple) and App access (Google). They are never written in git.
- If live AI answers are switched on for the review build, change the Tilly paragraph: say the question is sent to the providers after the person says yes.
- Check the deletion path against the build you submit: the code on 8 Dec 2026 has "Delete my account" in Settings, in the Privacy section.

## 7. Rejection checklist

Status: `ok`, `not ready` or `check`. Evidence is a file or a reason.

| # | Rule (store, section) | Status | Evidence |
| --- | --- | --- | --- |
| 1 | Account deletion inside the app (Apple 5.1.1(v); Google) | not ready | App calls `POST /me/delete`, API serves `/me/account-deletion`: `apps/mobile/src/features/settings/Data.tsx:104`, `apps/api/src/modules/privacy/contract.ts:55` |
| 2 | Account deletion web page that works without the app (Google; phone sign-up counts as an account) | check | Built 8 Dec 2026: `apps/site/src/pages/delete-account/index.astro` (email route; works without the app). Needs the domain |
| 3 | User content: filter before posting, report, block, published contact (Apple 1.2) | not ready | Report a person, Take or comment works (`apps/mobile/src/features/takes/Report.tsx`). Block not served (`apps/mobile/src/features/me/data/routes.ts:90`). Report a place or event says "open soon" (`apps/mobile/src/features/place/sheets.tsx:208`). Contact not decided. Pre-post filter: check `apps/api/src/modules/takes/moderation.ts` |
| 4 | Google: accept terms before posting, banned content defined, moderate | not ready | Community rules draft: `docs/legal/04-community-rules.md`. Nothing in `apps/mobile/src/features/onboarding` or `apps/mobile/src/features/takes/Composer.tsx` asks anyone to accept terms or community rules before posting a Take, comment or chat message |
| 5 | AI chat: name the third-party AI, ask permission before the first send (Apple 5.1.2(i)), and say in the Ask screen that Tilly is an AI | not ready | Providers now named in the privacy notice (`docs/legal/01-privacy-notice.md` s.4) and on `/privacy/app/`. Consent screen `c-ai-1` is being added in `apps/mobile/src/features/ask/` (check it before submission). Before that change: `ask()` in `apps/mobile/src/features/ask/AskScreen.tsx` sends at once and the example chips send on one tap; the only consent in Ask is for the microphone (`apps/mobile/src/features/ask/voice/VoiceSheet.tsx`). The Ask screen never calls Tilly an AI or says it can be wrong |
| 6 | Google: AI output must not be offensive or deceptive | check | Tilly rules live in `services/agents`; no store-specific review done |
| 7 | Sign in with Apple needed if Google sign-in is offered on iOS (Apple 4.8) | not ready | Google and Apple buttons exist but say "not switched on yet" (`apps/mobile/src/features/onboarding/__tests__/screens.test.tsx:65`). Hide them in the first release: they are also placeholders (row 17) |
| 8 | Permission purpose texts (Apple); declare in Data safety (Google) | check | Texts exist in `apps/mobile/app.json` for contacts, location, microphone and photos. The microphone and contacts matching are not live (F13, F18), so remove those permissions or confirm the use before submission |
| 9 | Apple App Privacy labels and Google Data safety form match what the app sends | not ready | Not drafted. Record of processing: `docs/legal/08-record-of-processing.md` |
| 10 | Age rating answered honestly (both) | check | Section 5. Questionnaire wording unverified |
| 11 | Icon and screenshots suit all ages (Apple) | check | No screenshots made yet. Icon: `apps/mobile/assets/icon.png` |
| 12 | Google Social category needs a public child-safety standards page, in-app feedback and a named contact | check | Copy picks Lifestyle (section 4). Page built anyway: `apps/site/src/pages/child-safety/index.astro`, contact support@nucleus.business, Nucleus Cloud Limited |
| 13 | Reviewer login: working demo account and live back end (Apple 2.1); reusable login or code bypass (Google) | check | A fixed reviewer number and code that gets no SMS is in `apps/api/src/config.ts` and `apps/api/src/modules/auth/otp.ts` (set on the server, never in git). No live API address yet |
| 14 | Build tools: Xcode 26 and iOS 26 SDK; Android 16 (API 36) | check | App uses Expo `~58.1.0` (`apps/mobile/package.json`). Confirm the target SDK on the first real build |
| 15 | No stubs, placeholders or "coming soon" in the app (Apple 2.1) | not ready | Screens still show "coming soon" or "opens soon": F13 to F24 in section 1, for example `apps/mobile/src/features/settings/Account.tsx:148` |
| 16 | Payments: digital features need in-app purchase; real-world tables and tickets use outside payment | ok | No purchase or payment code in `apps/mobile/src`; the copy promises no booking or payment |
| 17 | Copy describes only what works | check | Section 1: every "yes" row has status `works`. A test in `tests/unit/store-listing.test.ts` is a guard against known bad phrases: it matches each whole copy sentence to an exact, listed sentence tied to `works` rows, and bans phrases such as booking, payments and reserving. It is not proof. A person reads each sentence against the app before submission, and again after any copy change |
| 18 | Permanent app ID before first upload | not ready | `apps/mobile/app.json` still has `app.tonightly.dev`; decided: `com.jengalabs.plansy` |
| 19 | Privacy policy URL works and covers the app | check | `apps/site/src/pages/privacy/app.astro` is built, with the company, email and AI providers filled (8 Dec 2026). Still a draft: address, DPO, ODPC number, hosting, SMS and backups are open. Needs the domain |
| 20 | Name not already taken or infringing | check | Plansy trademark search open (decision 25) |
| 21 | Old names ("Tonightly", "Respia") out of store copy and screens | ok | Test checks the copy. App name in `apps/mobile/app.json` is "Plansy" |
| 22 | Date of birth: the privacy notice says we ask for it at sign-up | not ready | No screen asks (searched `apps/mobile/src`). Change the notice or add the screen |
| 23 | EU markets: trader status needed | check | First release: Kenya and other non-EU countries only |

## 8. Before submission

Blockers (the stores would reject the app today):

1. Make in-app account deletion and data download work: the app and API use different paths (checklist 1, F22).
2. Publish `<site>/delete-account/` once the domain is set (page built; checklist 2).
3. Serve "block a person", and make reports about places and events work (checklist 3, F19, F21).
4. Ask permission before the first Ask is sent (consent `c-ai-1`, being added) and say in the Ask screen that Tilly is an AI (checklist 5). Providers are named (Groq, Cerebras, Google Gemini API).
5. Switch on or hide Google and Apple sign-in buttons (checklist 7).
6. Remove every "coming soon" and "opens soon" the user can see, or hide those screens (checklist 15).
7. Give reviewers a fixed phone number and code, and a live API (checklist 13).
8. Change the app ID to `com.jengalabs.plansy` before the first upload (checklist 18).
9. Fill the open items in the privacy notice and publish `<site>/privacy/app/` (checklist 19).
10. Fill App Privacy labels and Data safety (checklist 9).
11. Fix the date-of-birth mismatch (checklist 22).
12. Ask people to accept the terms and community rules before they post a Take, comment or chat message (checklist 4).
13. Remove the microphone and contacts permissions, or confirm their use, before submission (checklist 8).

Values only Nilay can give:

- Registered office address (the company is Nucleus Cloud Limited; support email is support@nucleus.business).
- The domain. The support, marketing, privacy, deletion and child safety pages are built and wait only for it.
- Clear the "Plansy" name (trademark search, domain; decision 25).
- Whether to use a paid AI tier or a provider contract with no training (free tiers may keep prompts; Google's free tier may use them).
- Production model keys, so Tilly answers for real (F08).
- A real SMS provider for production (the mock is refused in production).
- Apple Developer and Google Play accounts, and which countries to launch in.
- Screenshots and the icon check (no alcohol on the first screenshots).
