# Store age rating: true answers and what they rest on

Date: 24 Dec 2026. For Nilay, before he fills in either store's form. Founder's aim (23 Dec 2026): Plansy is about going out in general, with a 12+ or 13+ rating **earned by the content**.

**The rule: tell the truth. Bars and clubs are in the app, so every answer includes them. Never choose a lower answer by leaving something out.** If a store works out a higher rating, that rating stands until the content changes.

## 1. What the app does today

- Food, activities, outdoors and family places come first.
- Bars and clubs are listed, searchable and in the filters. They are not on the first screen and not suggested unless the person asks, or the group's plan is for drinks or a night out.
- A person's own saves, visits and follows can still show a bar, because they chose it. So can a plan a friend made, a collection our team built, and what people write.
- We show and send no offers on alcohol. Our own words, pictures and notifications hold no drinking.
- 18+ and 21+ places say "18+, bring ID" or "21+, bring ID". Nobody is asked their age.
- The app sells nothing: no alcohol, no tickets, no digital purchases.

## 2. Apple (App Store Connect, App Information, Age Ratings)

Apple's ratings are 4+, 9+, 13+, 16+ and 18+.

| Apple's topic | True answer | What it leads to | Why |
| --- | --- | --- | --- |
| Alcohol, tobacco, or drug use or references | **Infrequent** (see the check below) | 13+ (Frequent is 18+) | Apple means "references to or depictions of the consumption" of alcohol. Bars are listed, but only when asked for. Users may write about drinks. "None" would be false. |
| Social media | **Yes** | 13+ | People follow friends and see their Takes in a feed. |
| User-generated content | **Yes** | 4+ | Takes, comments, photos. |
| Messaging and chat | **Yes** | 4+ | Chat inside a plan. |
| Shared location | **Yes** | 4+ | "We're here" tells the plan's group. |
| Profanity or crude humor | **Infrequent** | 9+ | Only from what users write. |
| Mature or suggestive themes | **Infrequent** | 9+ | We write none. Club listings and user posts can touch on it. |
| Unrestricted web access | No | (16+ if yes) | Links open in the phone's browser. The app has none of its own. |
| Parental controls, age assurance | No | none | The app has neither. "I'm under 18" in Settings is voluntary and checks nothing. |
| Advertising | No | none | No ads. Say yes the day a venue can pay to be shown. |
| Dating and relationships | No | (18+ if yes) | "Date night" is a kind of plan, not matchmaking. |
| Medical, health or wellness topics | No | none | Spas and yoga are places. Diet and allergy answers are preferences. |
| Violence, weapons, horror, sexual content | None | none | Not in the app. |
| Gambling, simulated gambling, contests, loot boxes | None | none | Not in the app. If casinos are ever listed, look again. |
| In-app purchases | No | none | No purchase code in the phone app. |
| AI chat | Yes: say so in the review notes | none | Tilly is an AI. Apple's age pages have no question on it. |

**Expected result: 13+.** Social media alone already makes it 13+. This is our reading, not Apple's decision.

**Check before you answer "Infrequent".** Open the build you will send, as a new person, and go through the screens in section 4. If bars, clubs or drinking show without being asked for, or often in what people post, the true answer is **Frequent**, and the rating is 18+.

Two more Apple rules:

- Icon, screenshots and previews must suit a 4+ rating, even if the app is rated higher (guideline 2.3.8). So no bars or drinks in them.
- "Apps that encourage minors" to drink are rejected, and so is encouraging "excessive amounts of alcohol" (1.4.3). Guideline 2.3.6 says to answer the age questions "honestly".

You may choose a **higher** rating than the one Apple works out ("Override to Higher Age Rating").

## 3. Google Play (Play Console, App content)

### Content rating questionnaire

Google does not publish the questions on its help pages. These are the facts to answer from. Read each question in the console before you answer it.

| Topic | True answer | Why |
| --- | --- | --- |
| Type of app | Not a game | It is a planning app with a social feed. |
| Alcohol, tobacco or drugs | **Yes, alcohol is referred to** | Bars and clubs are listed when asked for. We do not sell it or encourage it. |
| Violence, sexual content, gambling | No | Not in the app. |
| Bad language | Not from us; users can write | Filters and reports cover posts. |
| Users can talk to each other | **Yes** | Plan chat and comments. |
| Users can share content | **Yes** | Takes and photos. |
| Shares a user's location with others | **Yes** | "We're here" tells the plan's group. |
| Digital purchases | No | No purchase code in the phone app. |
| AI writes content | **Yes, if asked** | Tilly's answers. |

**Expected result: we do not know until the form is filled in.** The aim is PEGI 12, ESRB Teen, or 12+ in countries that use the general scale, Kenya included. Each region's body can give a different rating.

- A false answer "may result in removal or suspension".
- Fill in the form again whenever a change alters an answer.

### Target audience

- Tick **13 to 15, 16 to 17, and 18 and over**. Tick nothing under 13. This is the founder's decision: 13 and over, not children under 13.
- Google warns that 13 to 15 and 16 to 17 "may be considered to include children in some locales". Its Families rules apply when children are in the audience, and those rules ban apps that "glamorize the use of alcohol". **For the lawyer:** does Kenya's law bring those rules in for ages 13 to 17?
- Do not use pictures or words made for young children. Google may then treat the app as aimed at them.

Google's alcohol rule: no "encouraging the use or sale of alcohol or tobacco to minors", and no showing "excessive drinking favorably".

## 4. The screens these answers rest on

Look at each one, signed out and signed in, before every store release.

| Screen | What is true today | Where the rule is |
| --- | --- | --- |
| Today (first screen) | No bars or clubs in our rows. "Been there" and "Want to go" show what the person saved. | `apps/api/src/modules/places/today.ts`, `apps/api/src/modules/places/trending.ts` |
| Explore and its rows | None until the Drinks or Nightlife filter, or a search. Those filters come last. | `packages/ranking/src/client.ts`, `apps/api/src/modules/places/discovery.ts`, `apps/api/src/modules/places/routes.ts` |
| Things to do | None at a bar until searched or filtered. | `apps/api/src/modules/activities/routes.ts` |
| Events | Club nights only under the Drinks or Nightlife filter. | `apps/web/app/(consumer)/events/page.tsx`, `apps/mobile/src/features/explore/TomorrowScreen.tsx` |
| Search and map | Bars show when the words or filters ask. | `apps/api/src/modules/places/discovery.ts` |
| Place and event pages | A bar has a page, with its photos, menu and "18+, bring ID". | `apps/mobile/src/features/place/PlaceScreen.tsx` |
| Ideas inside a plan, and Tilly's picks | Bars only if the plan is for drinks or a night out. | `apps/api/src/modules/pitches/routes.ts`, `apps/api/src/modules/plans/tilly-pick.ts`, `apps/api/src/modules/ask/suggest.ts` |
| Ask Tilly | Bars only if the words or the plan ask. | `apps/api/src/modules/ask/catalog.ts` |
| Offers | None on alcohol, and none from bars. | `packages/ranking/src/client.ts` |
| Notifications | No bar as our idea, no alcohol offer. An event at a bar the person saved can be sent. | `services/notify/src/producers.ts`, `services/notify/src/producers/saved-place.ts` |
| Friends' feed, Takes, chat | Whatever people write, with reports and moderation. | `apps/api/src/modules/takes/moderation.ts` |
| Collections | Our team chooses. Keep bars out of the ones on first screens. | the staff console |
| Sign-up, website, store pictures | Food and days out first. No drinks shown. | `apps/mobile/src/features/onboarding/model.ts`, `apps/site/src/components/sections/Categories.astro`, `apps/mobile/scripts/store-shots/config.mjs` |

What counts as a bar, a club or a drinks offer is written once: `packages/ranking/src/engine/nightlife.ts`.

## 5. How a later change gets noticed

`tests/unit/store-age-rating.test.ts` reads this file. It fails when:

- a screen or notification file starts to mention nightlife or drinks and is not in the list below;
- a file named above is gone;
- one of our drawings shows or names a bar or a drink.

If it fails: look at the change, check the answers above are still true, then add the file here. If an answer changes, fill in both stores' forms again. The test sees words in code. It cannot see what is in the data or in venues' photos, so the look in section 4 still matters.

Files that mention nightlife or drinks today:

<!-- watched files: start -->
- `apps/mobile/src/features/ask/anywhere/shared/posters.ts`
- `apps/mobile/src/features/ask/model/contract.ts`
- `apps/mobile/src/features/ask/model/parse.ts`
- `apps/mobile/src/features/ask/poster/PosterSheet.tsx`
- `apps/mobile/src/features/explore/ExploreScreen.tsx`
- `apps/mobile/src/features/explore/TomorrowScreen.tsx`
- `apps/mobile/src/features/explore/components/FiltersSheet.tsx`
- `apps/mobile/src/features/explore/hub/cards.ts`
- `apps/mobile/src/features/explore/hub/feeds.ts`
- `apps/mobile/src/features/explore/hub/words.ts`
- `apps/mobile/src/features/explore/v3/parts.tsx`
- `apps/mobile/src/features/me/format.ts`
- `apps/mobile/src/features/place/ReviewsTab.tsx`
- `apps/mobile/src/features/plan/booking/item.ts`
- `apps/mobile/src/features/plan/logic/huddle.ts`
- `apps/mobile/src/features/plan/logic/rules.ts`
- `apps/mobile/src/features/plan/screens/NewPlan.tsx`
- `apps/mobile/src/features/search/model.ts`
- `apps/mobile/src/features/takes/model.ts`
- `apps/mobile/src/features/thing/words.ts`
- `apps/site/src/components/sections/Categories.astro`
- `apps/site/src/lib/forms/schema.ts`
- `apps/site/src/pages/terms/index.astro`
- `apps/web/app/(consumer)/_lib/TakesPanel.tsx`
- `apps/web/app/(consumer)/events/page.tsx`
- `apps/web/app/(consumer)/explore/places-explore.tsx`
- `apps/web/app/(consumer)/explore/v3/ExploreScreens.tsx`
- `apps/web/app/(consumer)/night/_night/card.ts`
- `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx`
- `apps/web/app/(consumer)/search/model.ts`
- `apps/web/app/(consumer)/sitemap.ts`
- `apps/web/app/(consumer)/takes/_lib/compose.ts`
- `apps/web/app/(consumer)/terms/page.tsx`
- `apps/web/app/(guest)/_components/plan/NeedsCard.tsx`
- `apps/web/app/(guest)/_lib/format.ts`
- `apps/web/app/(guest)/_lib/places.ts`
- `apps/web/app/(venue)/_components/claim/ClaimFlow.tsx`
- `apps/web/app/(venue)/_components/listing/PhotosCard.tsx`
- `apps/web/app/(venue)/_components/takes/TakesPage.tsx`
- `apps/web/app/(venue)/_lib/format.ts`
- `apps/web/app/(venue)/_lib/terms-full.ts`
- `apps/web/lib/categories.ts`
- `apps/web/src/consumer/lib/ask.ts`
- `apps/web/src/consumer/lib/collections.ts`
- `apps/web/src/consumer/lib/format.ts`
- `apps/web/src/consumer/lib/structured.ts`
- `apps/web/src/consumer/lib/things.ts`
- `apps/web/src/consumer/plan/NewPlan.tsx`
- `apps/web/src/consumer/plan/_tests/world.ts`
- `apps/web/src/consumer/plan/kit.tsx`
- `apps/web/src/consumer/plan/words.ts`
- `services/notify/src/nightlife.ts`
- `services/notify/src/producers.ts`
- `services/notify/src/producers/saved-place.ts`
- `services/notify/src/templates.ts`
<!-- watched files: end -->

## 6. Where the rules were read

The stores' own pages, 24 Dec 2026. They change: read them again before you submit.

- Apple: [age ratings values and definitions](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/), [set an app age rating](https://developer.apple.com/help/app-store-connect/manage-app-information/set-an-app-age-rating/), [review guidelines](https://developer.apple.com/app-store/review/guidelines/). The two age pages were read through a tool that shortened them, so check the table against the form.
- Google: [content rating requirements](https://support.google.com/googleplay/android-developer/answer/9859655), [content ratings policy](https://support.google.com/googleplay/android-developer/answer/9898843), [target audience](https://support.google.com/googleplay/android-developer/answer/9867159), [Families policy](https://support.google.com/googleplay/android-developer/answer/9893335), [inappropriate content](https://support.google.com/googleplay/android-developer/answer/9878810), [ratings by region](https://support.google.com/googleplay/answer/6209544).

Not on those pages: the exact wording of either store's questions, so that wording is **unverified**.
