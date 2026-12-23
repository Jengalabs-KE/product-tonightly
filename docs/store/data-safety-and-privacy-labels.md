# Plansy: draft App Privacy labels and Data safety answers

Draft of 4 December 2026, updated 8 December 2026 (seller, contact, AI providers, public pages). Nothing has been submitted or sent. It describes the code on `main` at commit `85061070`, plus the founder's facts of 8 Dec 2026. Nilay decides every answer marked **ask Nilay**.

**Seller and developer:** Nucleus Cloud Limited (company number PVT-AJUX26XK), trading as Jenga Labs. **Contact for both stores:** support@nucleus.business. **Public pages** (built in `apps/site/`, domain still open): privacy `<site>/privacy/app/`, account deletion `<site>/delete-account/`, support `<site>/support/`, child safety `<site>/child-safety/`, terms `<site>/terms/`.

## 1. In short

- The app collects personal data and links it to the person. **Apple: "Data used to track you": none.** There is no ad kit, no outside analytics kit and no advertising ID.
- **The app is not ready for store review.** Section 2 lists why.
- The answers below say what to declare for the app as it is built today. Features that do not work yet are marked, so the answers can be changed when they do.

**How to read the proof column**

- `m:` means `apps/mobile/src/`
- `a:` means `apps/api/src/`
- `db:` means `supabase/migrations/`
- `cfg` means `apps/mobile/package.json` and `apps/mobile/app.json`: no library, permission or screen was found for this data

**What was not checked**

- The app was not run and its network traffic was not watched. This is a reading of the code.
- The libraries were not installed, so their own code was not read. Library facts come from the makers' web pages (section 11).
- No release build exists. The hosting and SMS providers are not chosen, so their logs and terms are unknown. The AI providers are chosen (Groq, Cerebras, Google Gemini API; section 6) but none receives data yet.

## 2. Fix these before submitting

| # | Problem | Why it matters | Size | Proof |
|---|---|---|---|---|
| 1 | **Check account deletion and data download on the build you submit.** The app calls `/me/account-deletion` and `/me/data-export`; the download needs a new native build. | Apple and Google both require deletion from inside the app. | Blocker until checked | `m:features/settings/Data.tsx`, `m:features/settings/rights.ts`, `a:modules/privacy/` |
| 2 | **Deletion page needs its domain.** Built 8 Dec 2026: `<site>/delete-account/` gives the in-app steps and an email route (support@nucleus.business) that works without the app. It goes live when the domain is set. | Google's form asks for the link. | Blocker until published | `apps/site/src/pages/delete-account/index.astro` |
| 3 | **Blocking a person does not work.** The app's block button calls a route marked "pending". | Apple 1.2 requires blocking. | Blocker | `m:features/me/People.tsx`, `m:features/me/data/routes.ts` |
| 4 | **AI consent before the first Ask.** Providers are now named in the privacy notice. The consent screen (wording `c-ai-1`) is being added; check it is in the build you submit. | Apple 5.1.2(i). | Blocker until in the build | `m:features/ask/`, `docs/legal/01-privacy-notice.md` s.4 |
| 5 | **No report button on plan chat messages.** Takes, comments, replies, people, places and events can be reported. | Apple 1.2 and Google's user content rules. | Major | `m:features/takes/Report.tsx`, `m:features/place/sheets.tsx`, `m:features/plan/` |
| 6 | **Published contact:** support@nucleus.business is on `<site>/support/`, `<site>/child-safety/` and the privacy notice. None was found inside the app (settings and sign-in screens). | Apple 1.2. | Major (in-app link still needed) | `m:features/settings/index.tsx` |
| 7 | **Privacy notice address.** The page is `<site>/privacy/app/`; company, email and AI providers are filled in. The app's default still points to a local test address, and the domain is open. Still open in the notice: address, DPO, ODPC number, hosting, SMS, backups. | Both stores need a public privacy policy link. | Blocker until the domain is set | `m:shell/config.ts`, `apps/site/src/pages/privacy/app.astro` |
| 8 | **Reviewer sign-in.** A fixed reviewer number and code that gets no SMS is in the API settings; the values are set on the server and typed into the store consoles, never written in git. | Both stores review the signed-in app. | Check on the live server | `a:config.ts`, `a:modules/auth/otp.ts` |
| 9 | **Poster photos may keep their hidden details, such as where they were taken.** Review photos are re-drawn on the phone. Poster photos are not. `exif: false` only stops the details being handed to the app; it may not remove them from the file. Not tested. | The code comment promises no location reaches us. | Major if confirmed | `m:features/ask/poster/pick.ts`, `m:features/takes/media.ts` |

Also: if Google sign-in is switched on for iPhone, Apple 4.8 asks for an equal option such as Sign in with Apple. Neither button is live today (`m:features/onboarding/screens/Welcome.tsx`).

## 3. Apple App Privacy labels

**Do you or your partners collect data from this app?** Yes.
**Is any data used to track people?** No, for every row. Apple's meaning of tracking is linking with other companies' data for ads, or giving data to a data broker.

Purposes use Apple's names. "App" = App Functionality. "Personal" = Product Personalization. "Analytics" = Analytics.

"Account" in the deletion column means: removed when the account is deleted (after a 7-day wait, done within 14 days). See section 7.

| Apple data type | Collect? | Linked | Purposes | Can the person say no? | Deletion | What and proof |
|---|---|---|---|---|---|---|
| Contact Info: Name | **Yes** | Yes | App | Yes | Account | First name, set in settings. `m:features/settings/Account.tsx` |
| Contact Info: Email Address | No | - | - | - | - | The app asks for none. `a:modules/auth/` |
| Contact Info: Phone Number | **Yes** | Yes | App | No, to have an account. Browsing and Ask work without one. | Account. Sign-in codes after 24 hours. | SMS sign-in; stored sealed with a matching fingerprint. `m:shell/session.ts`, `a:modules/auth/otp.ts`, `db:20261130110000_b09_01_api.sql` |
| Contact Info: Physical Address | **Yes** | Yes | App | Yes | 90 days after the party, or account | Party host's private address. `m:features/party/screens/NewParty.tsx`, `db:20261130100800_b08_09_data_jobs.sql` |
| Contact Info: Other User Contact Info | No | - | - | - | - | None found. `cfg` |
| Health & Fitness: Health | **Yes** | Yes | App, Personal | Yes, explicit tick | At once when consent is withdrawn; account | Allergies and diet. `m:features/onboarding/save.ts`, `a:modules/consents/routes.ts` |
| Health & Fitness: Fitness | No | - | - | - | - | None found. `cfg` |
| Financial Info: Payment Info | **Yes, ask Nilay** | Yes | App | Yes | With the plan or Square up (up to 24 months) | The organiser's M-Pesa phone number, shared with the plan. No card or PIN. `m:features/night/data/liveSquareUp.ts` |
| Financial Info: Credit Info | No | - | - | - | - | None found. `cfg` |
| Financial Info: Other Financial Info | **Yes, ask Nilay** | Yes | App, Personal | Yes | Budget 30 days after the plan; Square ups 24 months | Private budget cap and bill shares. `m:features/plan/screens/PlanHome.tsx`, `m:features/night/screens/SquareUp.tsx` |
| Location: Precise Location | **Yes** | Yes | App | Yes | Not stored as points. Visit check results 7 days. | Nearby search sends the position to 3 decimals; Apple counts 3 or more as precise. A review's visit check sends the full position. `m:features/explore/hub/location.ts`, `m:features/takes/media.ts`, `db:20261202150000_b30_01_takes_trust.sql` |
| Location: Coarse Location | **Yes** | Yes | App, Personal | Yes | Account | Chosen city and area. `m:features/explore/hub/feeds.ts` |
| Sensitive Info | **Yes** | Yes | App, Personal | Yes, explicit tick | At once when withdrawn; account | Faith-based food rules (religious belief). `m:features/onboarding/model.ts`, `m:features/settings/Privacy.tsx` |
| Contacts | **Yes, ask Nilay** | Yes | App, Personal | Yes | Account | Who you follow and your crews (Apple counts a social graph). The phone address book is **not** sent today: numbers are scrambled on the phone, and the matching route does not exist. `m:features/me/People.tsx`, `m:features/plan/data/people.ts` |
| User Content: Emails or Text Messages | **Yes** | Yes | App | Yes | 12 months after the plan date; account | Plan chat. `m:features/plan/` |
| User Content: Photos or Videos | **Yes** | Yes | App | Yes | Review photos: until deleted, or account. Posters: 30 days after the decision unless reuse is agreed. | Review photos and poster images. Library only; no camera. `m:features/takes/media.ts`, `m:features/ask/poster/posterPort.ts`, `a:modules/system/uploads.ts` |
| User Content: Audio Data | **No today, ask Nilay** | - | - | - | - | Ask voice is switched off. A review voice note is recorded, then refused by the server and deleted; nothing is sent. `m:features/ask/voice/speechToText.ts`, `a:modules/system/uploads.ts` |
| User Content: Gameplay Content | No | - | - | - | - | None. `cfg` |
| User Content: Customer Support | No | - | - | - | - | No support channel in the app. `m:features/settings/index.tsx` |
| User Content: Other User Content | **Yes** | Yes | App, Personal | Yes | Ask words 90 days (signed-in only); reviews until deleted, or account; party questions 90 days | Reviews, comments, bio, favourite food, Ask words, submissions, a host's party questions, report notes. Guests answer parties on the web, not in the app. A guest's typed suggestion on an "I decide" plan is written and read on the web only; the app does not show it yet (23 Dec 2026). When it does, it belongs in this row: 30 days after the plan date, a reported copy 3 years. `m:features/takes/`, `m:features/party/screens/NewParty.tsx`, `m:features/ask/model/useTilly.ts`, `a:modules/ask/stream.ts` |
| Browsing History | No | - | - | - | - | The app has no web browser of its own. `cfg` |
| Search History | **Yes** | Yes | App, Personal | Yes (use Ask or search) | Ask words 90 days; run records 12 months | Search words and Ask. `m:features/explore/hub/feeds.ts`, `a:modules/ask/stream.ts` |
| Identifiers: User ID | **Yes** | Yes | App, Analytics | No, once signed in | Account | Account ID and username. `m:shell/session.ts`, `m:features/settings/Account.tsx` |
| Identifiers: Device ID | **Yes** | Yes | App, Analytics | No (install ID); yes (push token) | Devices 90 days after last seen; sessions 30 days after they end | A random install ID on every call, and the push token. Not a hardware or ad ID. `m:shell/device.ts`, `m:shell/api.ts`, `m:features/plan/ui/NotifyAsk.tsx` |
| Purchases: Purchase History | **No, ask Nilay** | - | - | - | - | No purchases in the app. Booking is a stand-in that stays on the phone. `m:features/plan/data/bookingPort.tsx` |
| Usage Data: Product Interaction | **Yes** | Yes | Analytics, App, Personal | No (saves, votes and RSVPs are chosen) | Raw events 30 days; others with the account | Screens and taps, saves, follows, votes, RSVPs. The app already sends events; the API does not receive them yet. `packages/analytics/src/transport.ts`, `m:shell/analytics.ts` |
| Usage Data: Advertising Data, Other Usage Data | No | - | - | - | - | No ads. `cfg` |
| Diagnostics: Crash, Performance, Other | **No, ask Nilay** | - | - | - | - | No crash or performance kit. Hosting logs are unknown. `a:lib/providers.ts`, `apps/mobile/package.json` |
| Surroundings; Body | No | - | - | - | - | None. `cfg` |
| Other Data Types | **Yes, ask Nilay** | Yes | App | No | Rate limits 2 days; review checks 90 days; consent records 7 years | Internet address (kept only as a fingerprint, for abuse and fake-review checks) and consent answers. `a:lib/limits.ts`, `m:shell/consent.ts`, `db:20261202150000_b30_01_takes_trust.sql` |

**AI providers and Apple's labels.** When live answers are on, Ask words and plan details (area, time, budget, group size) go to Groq, Cerebras or Google (Gemini API). Apple counts data sent to partners inside "collect", so the rows above (Search History, Other User Content, Other Financial Info for the budget, Coarse Location for the area) already cover it; no extra row is needed. Apple 5.1.2(i) asks for the in-app consent (`c-ai-1`) and naming the providers, which the privacy notice now does. Not used for tracking.

Privacy Policy URL (required by Apple): `<site>/privacy/app/` (domain open). Privacy Choices URL (optional): `<site>/delete-account/`.

## 4. Google Play Data safety form

**General questions**

| Question | Draft answer | Proof or doubt |
|---|---|---|
| Does the app collect or share user data? | Yes, collects. | `m:shell/api.ts` and the table below. |
| Is all collected data encrypted in transit? | **Yes, ask Nilay**, only after the release build is checked to use `https` addresses. The app does not refuse a missing or plain address; it only logs missing settings. | `m:shell/config.ts` |
| Can people ask for their data to be deleted? | **Yes.** In the app, and by email (support@nucleus.business, see `<site>/delete-account/`). | `m:features/settings/Data.tsx`, `apps/site/src/pages/delete-account/index.astro` |
| Account creation method | Phone number with SMS code. | `m:shell/session.ts` |
| Delete-account web link | `<site>/delete-account/` (domain open). | Google's account deletion page (section 11). |
| Independent security review | No, ask Nilay. | None known. The question is on Google's form page (section 11). |

**AI providers: declare "Shared" as Yes (ask Nilay).** Once live answers are on, the free tiers of Groq, Cerebras and Google's Gemini API may keep prompts, and Google's free tier may use them to improve its products. A provider that uses the data for its own purposes is not acting only as our service provider, so mark **Shared: Yes, purpose App functionality** on: App activity: In-app search history; App activity: Other user-generated content; Financial: Other financial info (budget); Location: Approximate (area). Change back to No only after a paid tier or a no-training contract binds every provider. While no model key is set nothing is sent, but declare it before the build that switches answers on.

**"Shared"** is otherwise **No** for every row, **ask Nilay**. Google does not count a transfer to a service provider working on our instructions, or one the person starts and expects (opening Maps, Uber, WhatsApp, the share sheet). This holds only if each provider in section 6 is bound as a service provider. Photos on cards load from whatever address the listing holds, so an outside photo host would see the phone's internet address (`packages/ui-native/src/v2/base.tsx`, `packages/ui-native/src/v2/exploreCard.tsx`).

Google's form has no "linked to the person" question. The column below is for our own record.

Purposes use Google's names: Function (App functionality), Account (Account management), Analytics, Personal (Personalisation), Security (Fraud prevention, security and compliance), Messages (Developer communications).

"Short-lived" is Google's "processed ephemerally": held only in memory to answer the request.

| Google data type | Collected | Shared | Short-lived | Linked | Required or optional | Purposes | Deletion | Proof |
|---|---|---|---|---|---|---|---|---|
| Location: Approximate | **Yes** | No | No | Yes | Optional | Function, Personal | Account | `m:features/explore/hub/location.ts`, `m:features/explore/hub/feeds.ts` |
| Location: Precise | **Yes** | No | No, ask Nilay (visit check results are kept; search positions travel in web addresses, which hosting logs may keep) | Yes | Optional | Function, Security | Visit checks 7 days | `m:features/takes/media.ts`, `m:features/explore/hub/location.ts` |
| Personal info: Name | **Yes** | No | No | Yes | Optional | Account, Function | Account | `m:features/settings/Account.tsx` |
| Personal info: Email address | No | No | - | - | - | - | - | `a:modules/auth/` |
| Personal info: User IDs | **Yes** | No | No | Yes | Required for an account | Account, Function, Analytics | Account | `m:shell/session.ts` |
| Personal info: Address | **Yes** | No | No | Yes | Optional | Function | 90 days after the party | `m:features/party/screens/NewParty.tsx` |
| Personal info: Phone number | **Yes** | No | No | Yes | Required for an account, ask Nilay (the app can be used signed out) | Account, Function, Security | Account | `a:modules/auth/otp.ts` |
| Personal info: Political or religious beliefs | **Yes** | No | No | Yes | Optional | Function, Personal | At once when withdrawn; account | `m:features/onboarding/model.ts` |
| Personal info: Race and ethnicity; Sexual orientation | No | No | - | - | - | - | - | None found. `cfg` |
| Personal info: Other info | **Yes** | No | No | Yes | Optional | Personal, Function | Account | Bio, favourite food, persona. The app asks no date of birth. `m:features/settings/Account.tsx`, `m:features/onboarding/save.ts` |
| Financial: User payment info | **Yes, ask Nilay** | No | No | Yes | Optional | Function | Up to 24 months | `m:features/night/data/liveSquareUp.ts` |
| Financial: Other financial info | **Yes, ask Nilay** | No | No | Yes | Optional | Function, Personal | Budget 30 days; Square ups 24 months | `m:features/plan/screens/PlanHome.tsx` |
| Financial: Purchase history; Credit score | No, ask Nilay | No | - | - | - | - | - | `m:features/plan/data/bookingPort.tsx` |
| Health and fitness: Health info | **Yes** | No | No | Yes | Optional | Function, Personal | At once when withdrawn; account | `m:features/onboarding/save.ts` |
| Health and fitness: Fitness info | No | No | - | - | - | - | - | None. `cfg` |
| Messages: Other in-app messages | **Yes** | No | No | Yes | Optional | Function | 12 months after the plan date | `m:features/plan/` |
| Messages: Emails; SMS or MMS | No | No | - | - | - | - | - | The app does not read them. `apps/mobile/app.json` |
| Photos and videos: Photos | **Yes** | No | No | Yes | Optional | Function | See Apple table | `m:features/takes/media.ts`, `m:features/ask/poster/posterPort.ts` |
| Photos and videos: Videos | No | No | - | - | - | - | - | Images only. `m:features/takes/media.ts`, `m:features/ask/poster/pick.ts` |
| Audio: Voice or sound recordings | **No today, ask Nilay** | No | - | - | - | - | - | `m:features/ask/voice/speechToText.ts`, `a:modules/system/uploads.ts` |
| Audio: Music files; Other audio files | No | No | - | - | - | - | - | None. `cfg` |
| Files and docs | No | No | - | - | - | - | - | None. `cfg` |
| Calendar events | No | No | - | - | - | - | - | Adding to Google Calendar is a link the person taps. `m:features/night/logic/links.ts` |
| Contacts | **Yes, ask Nilay** | No | No | Yes | Optional | Function, Personal | Account | Follows and crews only; the address book is not sent today. `m:features/me/People.tsx`, `m:features/plan/data/people.ts` |
| App activity: App interactions | **Yes** | No | No | Yes | Required | Analytics, Function, Personal | Raw events 30 days | `packages/analytics/src/contract.ts` |
| App activity: In-app search history | **Yes** | No | No, ask Nilay | Yes | Optional | Function, Personal | Ask words 90 days | `a:modules/ask/stream.ts` |
| App activity: Other user-generated content | **Yes** | No | No | Yes | Optional | Function | See Apple table | `m:features/takes/`, `m:features/party/` |
| App activity: Other actions | **Yes** | No | No | Yes | Optional | Function, Personal | Account | Votes, RSVPs, reactions, "we're here" and "home safe" times. `a:modules/night/routes.ts` |
| App activity: Installed apps | No | No | - | - | - | - | - | None. `cfg` |
| Web browsing history | No | No | - | - | - | - | - | None. `cfg` |
| App info and performance: Crash logs; Diagnostics; Other | No, ask Nilay | No | - | - | - | - | - | No such kit. `apps/mobile/package.json` |
| Device or other IDs | **Yes** | No | No | Yes | Required | Function, Analytics, Security, Messages | Devices 90 days after last seen | Install ID, push token, and on Android a Firebase installation ID if push is switched on. `m:shell/device.ts` |

## 5. The app's libraries

"Sends" means personal data leaves the phone because of this library. All are listed in `apps/mobile/package.json`.

| Library | Sends data? | What it does here |
|---|---|---|
| `@expo-google-fonts/bricolage-grotesque` | No | Font packed in the app. |
| `@expo-google-fonts/plus-jakarta-sans` | No | Font packed in the app. |
| `@expo/metro-runtime` | No | Starts the app code. |
| `@tonightly/analytics` | **Yes, to our API** | Posts events to `/v1/events`: event name, time, platform, app version, session ID, area, screen and item IDs, sign-in token if signed in. On unless `EXPO_PUBLIC_ANALYTICS=off`. `packages/analytics/src/transport.ts` |
| `@tonightly/contracts` | **Yes, to our API** | The list of API calls the app makes. Everything in sections 3 and 4 travels this way. `m:shell/api.ts` |
| `@tonightly/ui-native` | **Yes, image requests** | Loads photos from the addresses it is given; that host sees the internet address. `packages/ui-native/src/v2/base.tsx` |
| `expo` | **Yes, to our API** | Carries the streamed Ask request. `m:features/ask/model/useTilly.ts` |
| `expo-audio` | No today | Records a review voice note on the phone; it is not sent (the server refuses it). `m:features/takes/` |
| `expo-constants` | No | Reads the app version. `m:shell/config.ts` |
| `expo-contacts` | No today | Reads phone numbers and scrambles them on the phone, after consent; nothing is sent. `m:features/plan/data/people.ts` |
| `expo-crypto` | No | Random IDs and scrambling on the phone. |
| `expo-file-system` | No | Local files. |
| `expo-font` | No | Loads fonts. |
| `expo-image-manipulator` | No | Re-draws review photos on the phone, which drops hidden details. `m:features/takes/media.ts` |
| `expo-image-picker` | No by itself | Gets the photo the person picks; our code then uploads it. `m:features/takes/media.ts`, `m:features/ask/poster/pick.ts` |
| `expo-linking` | No by itself | Opens links the person taps. |
| `expo-location` | No by itself; **ask Nilay** | Gives our code the position. On Android it uses Google Play services; what Google receives was not confirmed. |
| `expo-network` | No | Reads whether the phone is online. `m:shell/OfflineBanner.tsx` |
| `expo-notifications` | **Yes, to Expo, Apple and Google** | After the person says yes, gets a push token. Expo receives the token type, an installation ID, the app ID, the phone's Apple or Google push token, the project ID and a test flag. On Android it includes Firebase Messaging, which collects an installation ID, app version and phone details. It needs project settings that do not exist yet. `m:features/plan/ui/NotifyAsk.tsx` |
| `expo-router` | No | Moves between screens. |
| `expo-secure-store` | No | Keeps the sign-in token on the phone. `m:shell/kv.ts` |
| `expo-splash-screen` | No | Opening screen. |
| `expo-status-bar` | No | Top bar look. |
| `phosphor-react-native` | No | Icons. |
| `react` | No | Screen building. |
| `react-dom` | No | Web build only. |
| `react-native` | No by itself | The base of the app. Our code uses it for network calls, images, sharing and opening links. |
| `react-native-safe-area-context` | No | Layout. |
| `react-native-screens` | No | Screen handling. |
| `react-native-svg` | No | Drawings, including the area map from data packed in the app. `m:features/explore/components/AreaMap.tsx` |
| `react-native-web` | No | Web build only. |

Development list (`devDependencies`):

| Library | Sends data? | Note |
|---|---|---|
| `@testing-library/react` | No | Tests only. |
| `@tonightly/fixtures` | No | Made-up test data. |
| `@tonightly/geo` | No | Fixed area shapes. It **is** used in the running app, so it belongs in `dependencies`. `m:features/explore/hub/location.ts` |
| `@tonightly/huddle-engine` | No | No use found in the app's running code. |
| `@types/react` | No | Type descriptions. |
| `jsdom` | No | Tests only. |
| `vitest` | No | Tests only. |

## 6. What the server passes on

None of the outside services below is set up today. Each one switches on by settings. When one is chosen, check this draft and the privacy notice again.

| Service | What it would receive | Proof |
|---|---|---|
| Database and file store (Supabase) | Everything we keep. | `supabase/` |
| SMS provider (not chosen) | Phone number and code. Today a mock. | `a:lib/providers.ts` |
| AI model providers: Groq, Inc. (USA), Cerebras Systems Inc. (USA), Google LLC Gemini API (USA), tried in that order. None receives data today: no model key is set. | Ask words and plan details (area, time, budget, group size); never phone number, contacts or precise location (Plan 19 row 1.14). Free tiers may keep prompts; Google's free tier may use them. Also: submitted text, with phone numbers and emails masked in the paths read. The review draft helper sends the spoken words **without** masking; the app cannot reach it today. Allergies and faith rules are not sent. Poster images are not read yet. | `services/agents/src/live/config.ts`, `a:modules/ask/reader.ts`, `services/agents/src/review/helper.ts`, `a:modules/ask/runtime.ts` |
| Speech to text (not chosen) | Voice audio, once voice works. Voice Ask is off in this version, so no provider receives audio. | `services/agents/src/live/stt.ts` |
| Web search (Brave) | Search words only. | `services/agents/src/live/web-search.ts` |
| Search embeddings host | Not used: the free local method is in place. | `a:modules/places/discovery.ts` |
| Expo push | Push token and the notification's title and text. | `services/notify/src/channels/expo.ts` |
| Apple and Google push | The same notification, to deliver it. | Expo's push pages (section 11) |
| Meta (WhatsApp) | Separate from the app; the app only opens WhatsApp links. | `m:features/plan/logic/invite.ts` |

Links the person taps leave the app with only what is in the link: Google or Apple Maps, OpenStreetMap, Uber (venue position), Bolt, Little, WhatsApp, Instagram, Google Calendar, phone calls and the share sheet (`m:features/night/logic/links.ts`, `m:features/place/sheets.tsx`).

## 7. How deletion works on the server

- Asking to delete starts a 7-day wait and signs the person out on other devices. It is done within 14 days.
- Until the deletion is done, the person can sign in again and keep the account.
- It removes the account, sessions, profile, allergies and faith rules, votes, messages, memberships and Ask words.
- Reviews are deleted, or kept with no name as "former user", as the person chose.
- Some proof records are kept with an ID that links to nothing. Other periods: consent records 7 years, reports 3 years, payment records 7 years.
- Proof: `a:modules/privacy/README.md`, `db:20261130101800_b08_19_review_deletion.sql`, `db:20261130100800_b08_09_data_jobs.sql`.
- This was read, not tested here. The app cannot start it today (section 2, item 1).

## 8. Differences from `docs/legal/08-record-of-processing.md`

| Row | The record says | The code does | Suggested change |
|---|---|---|---|
| P1 | Photo, date of birth, Google or Apple ID | The app collects no profile photo or date of birth. Social sign-in is not live. Persona, bio and favourite food are not listed. | Add the missing items; mark the others as planned. |
| P3 | AI model provider makes plan suggestions | The suggestion code shows no model call. A party's private address and guest questions are not listed. | Correct and add. |
| P5 | Model provider gets filter flags | Nothing from these fields is sent to a model. | Correct. |
| P6 | Maps or routing provider gets coordinates | The app sends the position to our API, inside the web address. Maps are only links the person taps. The visit check sends a full position. | Correct; check hosting logs. |
| P8 | Contact matching with hashed numbers | Nothing is sent yet. | Mark as planned. |
| P10 | Audio deleted on post, or after 7 days (`apps/mobile/app.json` says the same) | The server deletes it as soon as it is text, or within 4 hours. Voice does not work from the app yet. | Align the record and the phone's permission text. |
| P12 | Consent (C-PER) for personalisation | The switch is on the web privacy screen; none was found in the app. | Check before declaring personalisation. |
| P15 | Amounts, shares, partner reference | The organiser's M-Pesa number is stored and shown to the plan. | Add. |
| P17 | Push services: Apple and Google | **The Expo push service sits in between** and is missing, also from the processors table. | Add Expo. |
| P23 | Poster extraction by a model provider | Posters are not read by a model yet. | Mark as planned. |
| P27 | Product analytics | The app sends events; the API does not receive them yet. | Note it. |
| P28 | IP, device, logs | Also fingerprints of device and network on reviews, kept 90 days. | Add. |
| Providers | - | AI, speech, SMS and hosting providers and their regions are not chosen. | Fill in when chosen. |
| Section 4 | Delete-account web page and revoking Apple and Google sign-in | Neither exists yet. | Keep as open work. |

## 9. Other mismatches seen on the way

- The plan members screen asks to read the phone's contacts, while the friend finder says "Plansy never reads your phone's contacts" (`m:features/plan/screens/Members.tsx`, `m:features/seen/FindFriends.tsx`). Minor; make them agree.
- Closed (8 Dec 2026): the app ID is `com.jengalabs.plansy` for both stores and `apps/mobile/eas.json` has a production profile.
- Apple's privacy manifest for the app and its libraries was not checked. It needs an installed build.

## 10. Ask Nilay

1. Which speech, SMS and hosting providers, and in which countries? (AI providers decided 8 Dec 2026: Groq, Cerebras, Google Gemini API, USA.) Paid tier or a no-training contract for the AI providers, so "Shared" can be No?
2. Declare only what works today (this draft), or also what is coming soon: contact matching, voice, social sign-in, booking? **Suggestion:** only what works in the build submitted, and update the form in the same release that adds a feature.
3. Is the organiser's M-Pesa number "payment info"? **Suggestion:** yes, declare it.
4. Are the budget cap and bill shares "financial info"? **Suggestion:** yes.
5. Do follows and crews count as "contacts"? **Suggestion:** yes.
6. Should nearby search send 2 decimals instead of 3 (about 1 km)? It would then be coarse for Apple. The visit check would still be precise.
7. Will news and offers be sent? The app can record that consent. If yes, add the marketing purpose to phone number and device ID.
8. The domain for the public pages (paths are fixed: `/privacy/app/`, `/delete-account/`).
9. Settled 23 Dec 2026 (decision 58): from age 13, under 18 with a parent's or guardian's permission, and no age question. "I'm under 18" is an optional switch in settings: declare it with the optional personal info above. The lawyer checks under-18 use before launch.
10. Final app name and app IDs.

## 11. Sources

Store pages, read 4 December 2026:

- Apple App Privacy details: https://developer.apple.com/app-store/app-privacy-details/
- Apple App Review Guidelines (1.2, 4.8, 5.1.1(v), 5.1.2(i)): https://developer.apple.com/app-store/review/guidelines/
- Google Data safety form: https://support.google.com/googleplay/android-developer/answer/10787469
- Google account deletion: https://support.google.com/googleplay/android-developer/answer/13327111

Library pages, read 4 December 2026:

- Expo push token request: https://raw.githubusercontent.com/expo/expo/main/packages/expo-notifications/src/getExpoPushTokenAsync.ts
- Firebase in Android push: https://raw.githubusercontent.com/expo/expo/main/packages/expo-notifications/android/build.gradle
- Firebase Android disclosure: https://firebase.google.com/docs/android/play-data-disclosure
- Firebase iOS disclosure (the app does not add Firebase on iOS, as far as read): https://firebase.google.com/docs/ios/app-store-data-collection
- Expo push FAQ: https://docs.expo.dev/push-notifications/faq/
- Expo location and contacts: https://docs.expo.dev/versions/latest/sdk/location/ and https://docs.expo.dev/versions/latest/sdk/contacts/

The library pages describe the latest versions, which may differ from the versions this app installs.
