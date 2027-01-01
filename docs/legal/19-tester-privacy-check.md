# Privacy check for the first 20 testers (row PT2)

> **Draft, not legal advice; for review by a Kenyan advocate.** Written 22 Dec 2026, updated 23 Dec 2026 against the code on `main` at `f086470a8`. Nothing here says the test is legal or cleared. **Every legal point in this document is for the advocate to confirm.**

**The short answer: do not invite real people yet.** Six things come first:

1. **Personal invite codes (row PT1).** The test sign-in is not safe for real people. Personal codes come first (DECISIONS #44).
2. **An answer on registration.** Section 5 gives the rule. It turns on two facts about the company and one reading of a word.
3. **An answer on the 60-day wait.** The Act says impact assessment reports go in "sixty days prior to the processing of data". If that applies here, it sets the date of the first tester (section 5, question 5).
4. **The notices in section 2, shown before anyone types a number or a name.** The notices in the product today say things the code does not do (section 6).
5. **A named person who handles deletion requests by hand.** The delete button leaves some things behind (section 4).
6. **Rules for the backups.** They are full copies of the database with no age limit (rows 27 and 28).

**How this was checked.** We read the code. We also built the database from the migrations on throwaway servers, added made-up people, ran `private.delete_account`, and searched the app's tables for what was left. Results from those runs are marked **[tested]**. The first run used the 129 migrations on `main` at `c50e0578c`. The review ran it again, with and without migration `20261223100000_pf37a_01_account_deletion.sql`, which is on `main` now. Rows without the mark were read in the code only. We did not look at the live staging server, so its actual switches are marked **[check on server]**. That includes whether the new migration has reached it.

## 1. What a tester leaves behind

"Sweep" means the nightly job at 03:00, `private.retention_sweep()` in `supabase/migrations/20261213120000_pt38_limits.sql`. "Account deletion" means `private.delete_account()` in `supabase/migrations/20261223100000_pf37a_01_account_deletion.sql`, which the sweep runs 7 days after the person asks. Tables are in the `public` schema unless shown. Rows 35 to 43 were added on 23 Dec and sit beside the data they belong with.

**Who can see everything:** anyone with access to the server or its database, including the build agents that run there (DECISIONS #51). The "Who sees it" column lists the others.

### Sign-in and account

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 1 | First name, handle, language, city, "I'm under 18" (only if they say so) | `users` | Other users see name and handle. Staff roles ops, moderator and founder see the row | Until the account goes | Account deletion **[tested]** |
| 2 | Phone number, sealed, plus a scrambled copy for matching | `users.phone_enc`, `users.phone_hash` | Nobody in the app | Until the account goes | Account deletion **[tested]** |
| 3 | Sign-in codes and limits by number, device and internet address (scrambled) | `auth_codes`, `rate_limits` | Nobody in the app | About 1 day and 2 days | Job `system.auth_cleanup`. Account deletion does not touch them |
| 4 | Sessions: device code (scrambled), phone type, times | `api_sessions`; on the web also the browser's own storage (`apps/web/src/consumer/session/SessionProvider.tsx`) | Nobody in the app | Up to 60 days, then 30 more | Account deletion **[tested]**. In the browser, sign-out removes the session and the device code. It also removes places saved and plans kept before sign-in, the list of plan links opened, and the guest cookies of those links. Row 41 lists what stays |
| 5 | Push address, phone type, app version | `devices` | Nobody in the app. Expo, Apple or Google if push is on | 90 days unused | Removed the moment deletion is asked for (`apps/api/src/modules/privacy/routes.ts`) |

### Profile, contacts and location

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 6 | Bio, home area, favourite food, who-sees-what choices | `user_profiles` | The bits shown on a profile; the rest only the person | Until the account goes | Account deletion (linked row) |
| 7 | Allergies, food they can't eat, diet, faith rules, usual spend, the most they will spend, areas they can't travel to, usual start areas. The table also has a date of birth, which no screen asks for | `user_sensitive` | Only the person | Until deleted | Turning the consent off deletes it (`apps/api/src/modules/consents/routes.ts`). Account deletion **[tested]** |
| 8 | What the app learned about taste | `taste_profiles`, `ranking.affinity`, `ranking.item_seen` | Nobody in the app | Until the account goes | Account deletion (linked rows). **Turning personal picks off does not delete it** |
| 9 | Contacts | Nowhere today. The phone scrambles numbers but sends none (`apps/mobile/src/features/plan/logic/contacts.ts`). `contact_matches` is ready for later | Nobody | Not kept | Turning the consent off, or account deletion (linked rows) |
| 10 | Position for "near me" | Used for one request, not stored (`apps/api/src/modules/consents/switch.ts`) | Nobody | Not kept | Nothing to delete |
| 11 | "You were at this place" check: place and time, not the position | `take_location_checks` | Only the person. A Take shows that a check was passed | **No limit in practice**: the 7-day clean-up has no schedule (`apps/api/src/modules/takes/trust-sweep.ts`) | Account deletion **[tested]** |
| 12 | Start point for fair travel | `plan_private_needs.start_point`. No app screen sends it today. The server would store it exactly as sent | Only the person | 30 days after the plan | Sweep; turning location off; account deletion **[tested]** |

### Plans and votes

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 13 | Plan title, notes, date, area | `plans` | Members. Anyone with the plan link sees the title or occasion, date, area and options, but not the notes | 12 months, unless saved as a memory | Goes only if no other member is left. **Otherwise the title and notes stay, and the next organiser takes over as soon as deletion is asked for [tested]** |
| 14 | Who is in, availability, "we're here", "home safe", "did you go" | `plan_members`, `plan_availability`, `plan_slot_answers`, `plan_still_coming`, `plan_night` | People in the plan. With the link alone: how many are going, the organiser's first name (unless hidden on an "I decide" plan) and any names in row 36 that nobody has claimed yet. Someone who joins by the link and says "in" also sees the first names of those going (`apps/api/src/modules/guests/routes.ts`) | With the plan | Account deletion (linked rows) |
| 15 | Votes | `votes` | The person's own vote is private, unless a plan has open voting; no screen offers that today. Totals in a small plan can still give a vote away | With the plan | Account deletion **[tested]** |
| 16 | Suggestions with a note | `pitches` | People in the plan | With the plan | The name goes. **The note stays [tested]** |
| 17 | Private answers: budget, "not tonight", diet, allergies | `plan_private_needs` | Only the person | 30 days after the plan | Sweep; account deletion **[tested]** |
| 18 | Plan chat | `plan_messages` | People in the plan | 12 months | Account deletion **[tested]** |
| 19 | Plan history lines | `plan_changes.summary` | People in the plan | With the plan | The link to the person goes. **The words stay [tested]** |
| 20 | Friends who join by link with no account: first name, votes, limits, suggestions, and one typed suggestion on an "I decide" plan | `plan_guests`, `plan_guest_limits`, `votes`, `pitches`, `plan_guest_words`, `plan_guest_word_reports` | People in the plan. Limits: only that friend. Typed words: the organiser and that friend; a reported copy: staff on the Moderation page | Limits and typed words 30 days after the plan; a reported copy 3 years, its words less if they hold a phone number or private details; the rest with the plan | **No "delete me" button.** A guest can clear their limits and delete what they typed **[tested]**. The organiser removing the guest deletes the row and its votes and limits (`apps/api/src/modules/plans/guests-admin.ts`). **If the friend was in a bill split, the first name and amount stay** in `square_up_guest_shares`, and in the split message in the plan chat. The name goes from both when the plan is deleted; the amount alone can stay for the 24 months in row 21. Sooner than that: by hand (section 4) |
| 21 | Bill split: amounts, who owes, the payer's **M-Pesa number** | `square_ups`, `square_up_shares`, `square_up_guest_shares` | People in the plan, and link friends who are in the split. The payer's number shows while the split is open. The payer's app also posts the first names, amounts and number in the plan chat | In the split, the number clears when the split is settled or cancelled, or when the payer leaves the plan; the rest 24 months | Account deletion closes an open split and removes the number and the person's ID **[tested]**. The others can still read the amounts. The chat message stays with the chat, number included, unless the payer's account is deleted. If someone else in the split deletes their account, their amount stays, marked "Someone who left", with no name or ID, and their first name comes out of that message, also when it was posted under a name they had before or had as a guest **[tested]**. To do that, their part keeps the first names it went by; only the server reads them, and they go with the account or the plan. Their name in other people's own words stays |
| 22 | Table bookings: name on the table, notes, time | `bookings`, `booking_messages`, `booking_events` | Members; staff booking desk | 24 months; message words 90 days | Account deletion clears the name and notes, in the booking and in the booking helper's memory. **The rest of that memory (`agent_memory`) stays [tested]**, and message words wait for the 90 days |
| 35 | Crews: the group's name, who is in it, who was removed, its invite link | `crews`, `crew_members`, `crew_removals`, `crew_invite_links` | People in the crew | **No end date**, unless the crew is deleted; then 14 days | The person's membership goes. The crew goes only if nobody else is in it. **Otherwise the name stays** |
| 36 | First names of friends the person typed into a plan | `plan_guests` | People in the plan. A name marked "they know" shows to anyone with the link until that friend claims it | With the plan | **They stay after that person's account goes**, without a link to them. The organiser can remove a name, but a bill split keeps it (row 20) |
| 37 | Approval taps: what the person said yes to for a booking, as shown to them | `user_approvals` | The person; staff roles ops and founder | 7 years | **Kept after account deletion**, with an account ID. After your account is deleted, a record of what you approved keeps only that you approved it, for what and when: our nightly clean-up removes the name and notes you typed, once the approval is used or has run out. **[tested]** See row 34 |

### Takes, photos and reports

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 23 | Takes (reviews), comments, reactions, saves, follows, blocks, visits | `takes`, `take_comments`, `take_reactions`, `saves`, `follows`, `blocks`, `visits` | **Takes: anyone who opens the test site, with no sign-in, by default.** Visits: friends who follow each other. Saves: only the person | Until deleted; a deleted Take 14 days; visits 24 months | Account deletion **[tested for Takes and saves]**. The person can choose to leave Takes up as "former user". **A Take stays public during the 7 days, without the name** |
| 24 | Photos and voice notes | `take_media`, `plan_album_photos`, `ask_voice_uploads`, `users.photo_path`; files in Supabase Storage | As the Take, album or profile | With the Take, plan or account | **Off on staging** while the storage settings are empty **[check on server]**. If on: files with a row are queued in `storage_deletions` and removed every 15 minutes. Review photos that were uploaded but never posted go at account deletion **[tested]**, and after 2 days for everyone. Of other stray files with no row, only those in the person's own profile-photo folder are cleared (`apps/api/src/worker/handlers.ts`) |
| 25 | Reports a tester makes | `reports`, `field_reports` | Staff on the Moderation page | 3 years; 12 months | The name goes. **The note stays [tested]** |
| 44 | Feedback a tester sends with the Feedback button: their words, mood, screen name, app version, and a picture if they add one. Phone numbers, emails and links are taken out of the words. A picture can be added only on Trending, the events list and a thing to do, never on an event's own page, where Takes name people | `reports`, marked `app` | Staff roles ops and founder, on the Weekly summary page and in its file, with no name | 3 years. **A weekly file someone saved is a copy: delete it by hand** | Account deletion removes the words and the picture **[tested]**. It is off the weekly page as soon as deletion is asked for |
| 38 | Review fingerprint: a scrambled code for the device and one for the network, for each Take | `take_signals` | Staff roles moderator and founder | **No limit in practice**: a 90-day clean-up exists, but it has no schedule (same job as row 11) | Goes with the Take. **If the person keeps their Takes as "former user", the codes stay with them** |
| 40 | The reason staff typed when they hid or removed something | `moderation_actions` | Staff roles moderator and founder | 3 years | The link to the author goes. **The words stay** |
| 26 | Event and place tips, venue claims | `event_submissions`, `place_submissions`, `venue_claims` | Staff | Contacts on accepted event tips are cleared after a set time; claims 7 years after they end | Waiting and rejected event tips go, and all place tips **[tested for place tips]**. **An accepted event tip keeps its text, and a claim keeps the claimant's name [tested]** |
| 43 | Other items tied to the account. **In use:** notices to a person that staff hid or removed something, with the person's appeal. **Tables only, no app screen saves to them today:** the private reason for a "can't", named lists of places, hidden places and events, followed places | `moderation_notices`; `plan_cants`, `collections` and `collection_items`, `item_hides`, `place_follows` | Notices: the person, and staff roles moderator and founder. The rest: only the person, unless they make a list public | No end date; a "can't" goes with the plan | Account deletion (linked rows) |

### Copies, logs and proof

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 27 | Backup before each deploy: the whole database, not encrypted | `infra/staging/backups/*.dump` (`infra/staging/deploy.sh`) | Anyone with server access | Last 7 files, **no age limit** | **By hand.** A deleted person stays until 7 more deploys |
| 28 | Nightly backup, same content | `infra/staging/backups/nightly/*.dump` (`infra/monitoring/nightly-backup.sh`), only if the schedule is installed **[check on server]** | Same | Last 7 files, about 7 days if it runs nightly | Ages out, or by hand |
| 29 | Questions to Tilly | `ask_texts` (words, with phone numbers and emails masked), `agent_runs` (what Tilly understood), `demand_signals` (needs nobody could meet, no person named) | Staff roles ops and founder can read them in the database; the words only the founder. The admin console blocks the words and does not show what Tilly understood | 90 days; 12 months; **no limit** | Words: account deletion **[tested]**. **`agent_runs` stays with the name removed [tested]. `demand_signals` stays** |
| 30 | App use events | The phone tries to send them to `/v1/events`, but the API has no such address, so nothing arrives. Tables `events_raw*` stay empty | Nobody | Would be 30 days | Account deletion removes the key that links events to a person (`pseudo.pseudonym_keys`) |
| 31 | Taps on outside links | `linkout_seen` (scrambled), `linkout_daily` (counts) | Staff see counts | Scrambled rows 2 days, once new taps arrive; counts have no limit | Old rows go when new taps come in (`apps/api/src/modules/linkouts/pg-store.ts`). Not linked to an account |
| 32 | Server logs: IDs and error text, up to 300 characters. An error can carry a typed value | Docker logs on the server (`apps/api/src/lib/http.ts`) | Anyone with server access | **No limit set** in `infra/staging/compose.yaml` | **By hand** |
| 33 | Messages sent to the person, and to others about them | `notifications`, `jobs` | The person who got it | 90 days; 7 to 30 days | Their own go at once. **A message to a friend that names them stays up to 90 days [tested]** |
| 34 | Proof: consent answers, data requests, action log. Rows 37 and 39 are kept the same way | `consents`, `data_requests`, `audit_log` (and `user_approvals`, `agent_actions`) | Staff | 7 years; 3 years; 7 years (7; 7) | **Kept on purpose** with an account ID that no longer leads to a person **[tested for the first three]**. For the advocate to confirm: may each one be kept this long? |
| 39 | What the helpers did for the person: the action, the item and the account ID, not the person's words | `agent_actions` | Staff roles ops and founder | 7 years | **Kept after account deletion**. See row 34 |

### On the phone or browser, and outside services

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 41 | **Kept on the phone:** the **trusted contact's name and phone number** (a person who has agreed to nothing), night cards (place, time, who is going, booking code), home-safe settings, plan answers not sent yet, the terms tick. **Kept in the browser:** a night card, the travel time picked, the terms tick, and the **usual spend and usual areas** given at sign-up, which are not tied to an account. Until sign-out: the **list of plan links opened** (link code, plan title and day, up to 20), saved as soon as a group plan's page opens. The party page, and the older link page kept as a fallback, keep their own sign-in, a device code and a list of plans joined; web sign-out clears those too when it is the same account. **Kept in both, until removed, moved into an account or sign-out:** places saved and up to 5 plans made without an account, with the title typed | Phone: the keychain or keystore (`apps/mobile/src/features/night/data/store.ts`, `apps/mobile/src/features/plan/data/outbox.ts`, `apps/mobile/src/features/onboarding/terms.ts`, `apps/mobile/src/features/onboarding/phonePlans.ts`). Browser: its own storage (`apps/web/app/(consumer)/night/_night/load.ts`, `apps/web/src/consumer/session/`, `apps/web/src/consumer/kept/keptList.ts`, `apps/web/app/(guest)/_lib/linkPlans.ts`, `apps/web/app/(guest)/_lib/store.ts`) | Anyone who can use that phone or browser. The trusted contact is never sent to our server | Night cards about a week, cleared when the app or page is next used. The same store can hold a bill split with its pay-to number, from older builds, for up to 30 days; the app now reads those from the server. **The trusted contact, the terms tick, the usual spend and areas, the list of plan links and the kept plans have no limit** | However a session ends (sign-out, account deletion, the server), all of this goes, on the phone and in the browser. A plan-link sign-in of a different account stays. Phone sign-out clears the trusted contact, night cards, home-safe settings, unsent plan answers and the onboarding answers, and places saved and plans kept before sign-in (`apps/mobile/src/shell/phoneKeys.ts`). Web sign-out clears every key but those about the browser itself (`apps/web/src/consumer/session/browserKeys.ts`). Someone with no account can remove a plan link or a kept plan from the list on the Plans page. If the server ends the session with an "I'm home" not sent yet, or a home-safe check still set, the phone keeps the account id, the plan id and the time of the tap (`apps/mobile/src/features/night/data/notTold.ts`). They go when it is sent, when the person signs in and dismisses the message, or when someone else signs in. An account that signed out on a phone before this was added keeps what it left there until it signs in and out again. By hand: section 4, steps 6 and 7 |
| 42 | **Outside services.** Web map: internet address and the area looked at. Test link: all traffic, if it runs through the Cloudflare tunnel. Push: the push address and the message | OpenFreeMap (`apps/web/src/consumer/components/ExploreMap.tsx`; the phone map is drawn in the app). Cloudflare (`infra/staging/compose.yaml`) **[check on server]**. Expo, then Apple or Google (`services/notify/src/channels/expo.ts`), if push is on **[check on server]** | That service | Their own rules; not checked | **We cannot delete it.** Links the person taps (WhatsApp, Google or Apple Maps, OpenStreetMap, Uber, Bolt) also go to those services, under their own rules |

WhatsApp (`whatsapp_messages`, `whatsapp_contacts`), payments (`payment_intents`) and parties (`party_details`, `party_rsvps`) have tables too. They should stay empty of tester data (section 3). If used, account deletion removes the WhatsApp messages and the host's private address; payment records stay 7 years.

## 2. The notice and the consent words

**When to show it.** Before the tester types a phone number: the Act asks for the notice before collection (s.29, [Data Protection Act 2019][act]). Send `T-NOTICE-1` with the invite and show it again on the invite-code screen. A friend who joins only by plan link gets the shorter `T-NOTICE-2`, on that page, before they type a name.

**True only after** rows PT1 and the "before" steps in section 4 are done. The parts in [brackets] need Nilay or a check on the server.

**What a notice must say, for the advocate to confirm.** Section 29(d) of the [Act][act] asks us to name the third parties that get the data, and the safeguards. If the basis is consent, regulation 4(1) of [LN 263][gen] also asks for: who we are, each purpose, the type of data, any automated decisions, the risks of sending data abroad, any sharing with third parties, the right to withdraw, and what a yes or a no means. The notices below try to cover these. Two are open: the safeguards at each outside service, and whether Tilly's suggestions count as automated decisions.

### English (`T-NOTICE-1`)

> **Testing Plansy: your data in one minute**
>
> Plansy is an early test run by Nucleus Cloud Limited (Jenga Labs), Kenya. Joining is your choice. If you say no, you just can't use the test.
>
> **What we keep:** your first name and phone number, your plans, votes and chat, your reviews, anything else you type, and scrambled codes for your device and network. We use it to run the test and fix the app.
>
> **If you send feedback:** we keep your words and any picture you add for up to 3 years. Only our team reads them. They go if you delete your account. Please don't send a picture that shows anyone's name, number, address or messages.
>
> **Who sees it:** people in your plan see your name, chat and suggestions, whether you're coming, when you tap "we're here" or "home safe", and any bill split, with your M-Pesa number if you paid. In a small group they may work out your vote. **Anyone with the plan link can see the plan and some first names. Your reviews can be read by anyone who opens the test site.** Our small team can see everything while we fix problems. We don't sell it. The test server is in [country], run by [host].
>
> **Other services that get some data:** OpenFreeMap draws the web map, so it gets your internet address and the area you look at. [If push is on: Expo, and Apple or Google, carry our notifications.] [If the test link uses it: Cloudflare carries all traffic to the test site.] They may be outside Kenya, where privacy rules can differ. If you tap a link to another service, such as WhatsApp or Google Maps, that service gets what you send it.
>
> **Please don't add** allergies, health or faith details, a trusted contact's number, or anything secret. Bookings in this test are pretend, and only at made-up places. We hide real places' numbers and booking links. Please don't look a real place up and call or message it for this test: that would be real.
>
> **How it is protected:** you need your own code to get in, and your phone number is stored locked. But this is a test, so things can go wrong. If your data leaks, we will tell you.
>
> **How long:** until you ask us to delete it, or [30] days after the test ends. We keep a few records after that, such as proof of your yes and of your request, for up to 7 years. Backup copies go within 14 days after the deletion. Some things stay on your phone or browser until you clear them; we will tell you how.
>
> **Your rights:** stop at any time, see it, get a copy, fix it, object, or have it deleted. Tap Privacy → Delete my account, or write to support@nucleus.business. You can also complain to the Data Commissioner at odpc.go.ke.

### Kiswahili (`T-NOTICE-1-sw`)

*Draft translation. A fluent Kenyan speaker must read it before use.*

> **Kujaribu Plansy: data yako kwa dakika moja**
>
> Plansy ni jaribio la mapema linaloendeshwa na Nucleus Cloud Limited (Jenga Labs), Kenya. Kushiriki ni hiari yako. Ukikataa, hutaweza tu kutumia jaribio hili.
>
> **Tunachohifadhi:** jina lako la kwanza na nambari ya simu, mipango yako, kura na mazungumzo, maoni yako kuhusu maeneo, chochote kingine utakachoandika, na misimbo iliyofichwa ya kifaa chako na mtandao wako. Tunaitumia kuendesha jaribio na kurekebisha programu.
>
> **Ukitutumia maoni kuhusu programu:** tunahifadhi maneno yako na picha yoyote utakayoongeza kwa hadi miaka 3. Timu yetu pekee ndiyo inayoyasoma. Yatafutwa ukifuta akaunti yako. Tafadhali usitume picha inayoonyesha jina, nambari, anwani au ujumbe wa mtu yeyote.
>
> **Nani anaiona:** watu walio kwenye mpango wako wanaona jina lako, mazungumzo na mapendekezo yako, kama unakuja, unapogusa "tumefika" au "nimefika nyumbani salama", na mgao wowote wa bili, pamoja na nambari yako ya M-Pesa ikiwa wewe ndiye uliyelipa. Katika kikundi kidogo wanaweza kukisia kura yako. **Yeyote mwenye kiungo cha mpango anaweza kuona mpango huo na baadhi ya majina ya kwanza. Maoni yako kuhusu maeneo yanaweza kusomwa na yeyote anayefungua tovuti ya jaribio.** Timu yetu ndogo inaweza kuona kila kitu tunaporekebisha matatizo. Hatuuzi data yako. Seva ya jaribio iko [nchi], inaendeshwa na [mtoa huduma].
>
> **Huduma nyingine zinazopata baadhi ya data:** OpenFreeMap huchora ramani ya tovuti, kwa hivyo hupata anwani yako ya intaneti na eneo unaloangalia. [Ikiwa arifa zimewashwa: Expo, na Apple au Google, hubeba arifa zetu.] [Ikiwa kiungo cha jaribio kinaitumia: Cloudflare hubeba mawasiliano yote ya tovuti ya jaribio.] Huenda ziko nje ya Kenya, ambako sheria za faragha zinaweza kuwa tofauti. Ukigusa kiungo cha huduma nyingine, kama WhatsApp au Google Maps, huduma hiyo hupata unachoituma.
>
> **Tafadhali usiandike** mizio (allergy), habari za afya au dini, nambari ya mtu wako wa kuaminika (trusted contact), wala siri yoyote. Uhifadhi wa meza unaofanywa na Tilly ni wa kuigiza. Ukipigia mahali simu au kuwatumia ujumbe wewe mwenyewe, hilo ni la kweli.
>
> **Jinsi inavyolindwa:** unahitaji msimbo wako mwenyewe ili kuingia, na nambari yako ya simu huhifadhiwa ikiwa imefungwa. Lakini hili ni jaribio, kwa hivyo hitilafu zinaweza kutokea. Data yako ikivuja, tutakuambia.
>
> **Kwa muda gani:** hadi utuombe tuifute, au siku [30] baada ya jaribio kuisha. Baada ya hapo tunabaki na rekodi chache, kama uthibitisho wa kukubali kwako na wa ombi lako, kwa hadi miaka 7. Nakala za akiba hufutwa ndani ya siku 14 baada ya data kufutwa. Baadhi ya vitu hubaki kwenye simu au kivinjari chako hadi uvifute; tutakuambia jinsi ya kufanya hivyo.
>
> **Haki zako:** kuacha wakati wowote, kuiona, kupata nakala, kuirekebisha, kupinga matumizi yake, au kufutwa kwake. Gusa Privacy → Delete my account, au andika kwa support@nucleus.business. Unaweza pia kulalamika kwa Kamishna wa Data kupitia odpc.go.ke.

### For a friend who joins by plan link: English (`T-NOTICE-2`)

This friend gives no phone number, needs no code of their own and has no delete button, so the notice above is not true for them.

> **You are joining a Plansy test plan**
>
> Plansy is an early test run by Nucleus Cloud Limited (Jenga Labs), Kenya. Joining is your choice. If you say no, just close this page and tell your friend yourself.
>
> **What we keep:** the first name you type, your answer, votes and suggestions, any limits you save, such as budget, your part of a bill split, anything else you type, and a scrambled code for your network for about 2 days. We don't ask for your phone number. We use it to run the plan and fix the app. A cookie remembers you on this browser for up to 30 days. This browser also keeps a list of the plan links you opened, until you clear it.
>
> **Who sees it:** people in the plan, including others who joined by link, see your first name and suggestions, whether you're coming, and your part of a bill split. In a small group they may work out your vote. They don't see your limits. Anyone with the plan link can see the plan and some first names. Our small team can see everything while we fix problems. We don't sell it. The test server is in [country], run by [host]. [If the test link uses it: Cloudflare, which may be outside Kenya, carries all traffic to the test site.] If you tap a link to another service, that service gets what you send it.
>
> **Please don't add** allergies, health or faith details, or anything secret.
>
> **How it is protected:** this is a test, so things can go wrong. We have no way to reach you, so if your data leaks we will tell the plan's organiser and ask them to tell you.
>
> **How long:** your limits go 30 days after the plan. The rest goes 12 months after the plan or [30] days after the test ends, whichever is first. Backup copies go within 14 days after that.
>
> **Your rights:** stop at any time, see it, get a copy, fix it, object, or have it deleted. To be removed, ask the organiser or write to support@nucleus.business. A suggestion you made can stay without your name; write to us if you want that gone too. If you were in a bill split, your first name and amount stay there, and in the plan chat, until the plan is deleted. Write to us if you want your name gone sooner. You can also complain to the Data Commissioner at odpc.go.ke.

### Kwa rafiki anayejiunga kwa kiungo: Kiswahili (`T-NOTICE-2-sw`)

*Draft translation. A fluent Kenyan speaker must read it before use.*

> **Unajiunga na mpango wa jaribio la Plansy**
>
> Plansy ni jaribio la mapema linaloendeshwa na Nucleus Cloud Limited (Jenga Labs), Kenya. Kushiriki ni hiari yako. Ukikataa, funga tu ukurasa huu na umwambie rafiki yako wewe mwenyewe.
>
> **Tunachohifadhi:** jina la kwanza utakaloandika, jibu lako, kura na mapendekezo yako, mipaka yoyote utakayohifadhi, kama bajeti, sehemu yako ya mgao wa bili, chochote kingine utakachoandika, na msimbo uliofichwa wa mtandao wako kwa takriban siku 2. Hatuombi nambari yako ya simu. Tunaitumia kuendesha mpango na kurekebisha programu. Kidakuzi (cookie) hukukumbuka kwenye kivinjari hiki kwa hadi siku 30. Kivinjari hiki pia huhifadhi orodha ya viungo vya mipango ulivyofungua, hadi uifute.
>
> **Nani anaiona:** watu walio kwenye mpango, pamoja na wengine waliojiunga kwa kiungo, wanaona jina lako la kwanza na mapendekezo yako, kama unakuja, na sehemu yako ya mgao wa bili. Katika kikundi kidogo wanaweza kukisia kura yako. Hawaoni mipaka yako. Yeyote mwenye kiungo cha mpango anaweza kuona mpango huo na baadhi ya majina ya kwanza. Timu yetu ndogo inaweza kuona kila kitu tunaporekebisha matatizo. Hatuuzi data yako. Seva ya jaribio iko [nchi], inaendeshwa na [mtoa huduma]. [Ikiwa kiungo cha jaribio kinaitumia: Cloudflare, ambayo huenda iko nje ya Kenya, hubeba mawasiliano yote ya tovuti ya jaribio.] Ukigusa kiungo cha huduma nyingine, huduma hiyo hupata unachoituma.
>
> **Tafadhali usiandike** mizio (allergy), habari za afya au dini, wala siri yoyote.
>
> **Jinsi inavyolindwa:** hili ni jaribio, kwa hivyo hitilafu zinaweza kutokea. Hatuna njia ya kukufikia, kwa hivyo data yako ikivuja tutamwambia mwandalizi wa mpango na kumwomba akuambie.
>
> **Kwa muda gani:** mipaka yako hufutwa siku 30 baada ya mpango. Mengine hufutwa miezi 12 baada ya mpango au siku [30] baada ya jaribio kuisha, lolote litakalotangulia. Nakala za akiba hufutwa ndani ya siku 14 baada ya hapo.
>
> **Haki zako:** kuacha wakati wowote, kuiona, kupata nakala, kuirekebisha, kupinga matumizi yake, au kufutwa kwake. Ili kuondolewa, mwombe mwandalizi au andika kwa support@nucleus.business. Pendekezo ulilotoa linaweza kubaki bila jina lako; tuandikie ukitaka nalo lifutwe. Ikiwa ulikuwa kwenye mgao wa bili, jina lako la kwanza na kiasi chako hubaki hapo, na kwenye mazungumzo ya mpango, hadi mpango ufutwe. Tuandikie ukitaka jina lako liondolewe mapema. Unaweza pia kulalamika kwa Kamishna wa Data kupitia odpc.go.ke.

### Consent words

| ID | English | Kiswahili (draft) |
|---|---|---|
| `C-TEST-1` (new) | ☐ I am 18 or over. I have read the notice and I agree that Plansy can use my data for this test. I can stop at any time. | ☐ Nina umri wa miaka 18 au zaidi. Nimesoma ilani na ninakubali Plansy itumie data yangu kwa jaribio hili. Ninaweza kuacha wakati wowote. |
| `C-TEST-FRIEND-1` (new; for anyone who types a friend's name into a plan) | Only add friends who said yes. | Ongeza tu marafiki waliokubali. |

- The box starts empty. "No" ends the sign-up.
- **One box may not be enough.** It covers age, the notice and consent together. Regulation 4(4) of [LN 263][gen] says consent is not free when it merges several purposes, or is a non-negotiable part of the terms. This is question 6 for the advocate.
- **Keep proof of each yes.** The company must be able to show it (s.32(1), [Act][act]). The `consents` table does not accept a tester type today, and the terms tick never reaches our server: the phone app keeps it on the phone (`apps/mobile/src/features/onboarding/terms.ts`) and the web keeps it in the browser (`apps/web/src/consumer/session/SignIn.tsx`). Until PT1 stores it, Nilay keeps a dated list **outside git**; this repository is public.
- Saying stop is a right (s.32(2), [Act][act]). Treat it as a deletion request.
- The other asks keep the exact words of `07-consent-wording.md`: `C-LOC` (location), `C-NOT` (notifications), `C-PER` (personal picks) and `C-AI` (Tilly). For the test, `C-PER` and `C-LOC` each have a line the code does not match (section 6, lines 6 and 7).
- Do not ask `C-SEN` (allergies, diet, faith) or `C-CON` (contacts) in this test.

## 3. What is off for the test

| Thing | State | Where, and what to check |
|---|---|---|
| Test sign-in | **Must be turned off** | It is not safe for real people. PT1 must land first **[check on server]** |
| Real SMS, Google and Apple sign-in | Off unless set | `infra/staging/compose.yaml` **[check on server]** |
| Photo and voice uploads | Off while storage settings are empty | `apps/api/src/modules/system/uploads.ts` answers "not switched on here yet" **[check on server]** |
| WhatsApp messages | Off: its worker is not in the staging set-up | `infra/staging/compose.yaml` |
| Bookings by Tilly | Must stay on made-up venues | Row PT4. The booking helper refuses any venue not on the demo list (`demo_venues`) **[tested]** |
| **Booking a place yourself** | **Made-up venues only, while `TESTER_CODES` is on** | The API takes a real venue's number, site, social pages, ticket links and ready-to-send texts out of every answer, and refuses the booking (`apps/api/src/lib/venue-guard.ts`). The page says "Booking isn't available in this test" **[tested]**. The switch must also replace the web container, which keeps pages for a while: `docs/ops/TESTER-CODES.md`, steps 4 and 6 **[check on server]**. A tester can still look a place up elsewhere and call it, so the notice asks them not to |
| Web map | On | The browser asks OpenFreeMap for the map (row 42) |
| Public test link | **[check on server]** | If it uses the tunnel in `infra/staging/compose.yaml`, Cloudflare carries all traffic (row 42) |
| Payments | Off: nothing takes money | Bill split only does sums |
| Contacts matching | Off: nothing is sent | `apps/mobile/src/features/plan/logic/contacts.ts` |
| Live location sharing | Not built | Consent `C-LIVE` is not in the code |
| Outside AI for Tilly | Off while the keys are empty | `infra/staging/compose.yaml`. **Row PF28 plans to turn it on.** Then the notice needs one more line and web testers need the `C-AI` ask |
| App use events | Not received | Row 30 above |
| **Allergies, diet and faith** | **Still on in the code** | There is no switch. We ask testers not to fill them in. See the health rule in section 5 |

## 4. If someone asks to be deleted

**Our promise: answer and finish within 14 days.** The General Regulations give 14 days to respond to a deletion request, free of charge (reg. 12(3) and 12(5), [LN 263 of 2021][gen]). For the advocate to confirm: whether every kept record in rows 25 to 40 fits the exceptions in reg. 12(4).

**Set up before the first invite**

- Name one person to do this, and one back-up. Watch the inbox daily.
- Confirm on the server that the nightly sweep runs.
- Delete every old pre-deploy backup that holds tester data after 14 days.
- Confirm that staging has migration `20261223100000_pf37a_01_account_deletion.sql`. Without it, an open bill split keeps the M-Pesa number after deletion.
- Ask phone testers not to add a trusted contact.

**Before the deletion runs** (while the account still exists)

1. Write down the date asked. Check it is really them: reply through the number or chat used to invite them.
2. Ask if they want a copy. They can download it in Privacy → Download my data. The limit for a copy is 7 days (reg. 9(4), [LN 263][gen]).
3. Ask if anyone still owes them on a bill split. Deleting the account closes an open split and clears the M-Pesa number. The others can still see who had paid, but not where to pay.
4. In plans they run with other people, they hand the plan over. **On the web, they tap "Leave this plan"**: the plan goes to the co-organiser, or to the person who joined first. The button shows while the plan is open or just decided. In an "I decide" plan the organiser has only "Call it off". The phone app has no "Leave this plan" button, so they use the web. "Can't make it" does not hand the plan over: it only marks them as out. Ask the new organiser to take their name out of the title and notes.
5. List the plans and crews they are in. Once the account is gone, nothing links the leftovers to them, and step 9 needs the list.
6. On the phone, they remove their trusted contact: home-safe screen, "Change", then "Remove".
7. They tap Delete my account and choose whether their Takes go. If they want everything gone, leave "Keep my Takes public" off. Then they sign out and delete the app. **On an iPhone, deleting the app may not clear what it kept**, which is why the contact goes first. In the browser, they clear the site data for the test site.

**After 7 days**

8. The nightly sweep deletes the account. Check `audit_log` for `account_deleted`. A failure is written there as `account_deletion_failed`. Check for `overdue_promises` too: a daily job writes it, and a warning in the server log, once an account is 36 hours late. **Nobody is messaged**, so someone must look. An account that drew a staff hand-check sample cannot be deleted until that link is moved, so do not give testers staff roles.
9. Clear by hand what the code leaves: rows 13, 16, 19, 22, 25, 26, 29, 33, 35, 36 and 40, and their name in any split message someone else posted in a plan chat (row 21). If they kept their Takes, clear row 38 (`take_signals`) too. No tool does this today, so it means a careful change in the staging database, with a second person checking. The fix in section 6, line 2 removes this step. Rows 34, 37 and 39 are kept on purpose.
10. Delete the pre-deploy backups made before the deletion. Let the nightly ones age out, about 7 days.
11. If a backup is ever put back, delete the person again first. `deploy.sh rollback --restore-db` brings deleted people back. Keep the list of deletions outside the database.
12. Tell the person what was deleted, what was kept and why.

**A friend with no account** has no delete button. Ask the plan's organiser to remove them; that deletes the name, votes and limits. What they typed on an "I decide" plan goes too, unless it was reported: that copy stays 3 years with the desk (question 8 in section 5). Staff can take the words out of the copy on the Moderation page; the rest of the report stays. A place they suggested on another plan stays, without the name. If they ask for that to go too, clear it by hand. **If they were in a bill split, their first name and amount stay there, and in the split message in the plan chat, until the plan is deleted.** If they want the name gone sooner, clear the name in `square_up_guest_shares` by hand, and take it out of that chat message (`plan_messages`). If the plan has no organiser, we remove them by hand.

**Stopping the whole test:** delete every tester account, then all staging backups that hold them, then the server logs.

## 5. Is registration, or the advocate, needed first?

Every point here is **for the advocate to confirm**. We read the official texts on 22 Dec 2026 as copies on the Data Commissioner's site. We could not open the Kenya Law pages, so later changes to these texts were not checked.

### Registration with the Data Commissioner (ODPC)

| The rule | Source | What it means here |
|---|---|---|
| Nobody may act as a data controller unless registered, subject to thresholds | s.18(1) and (2), [Act][act] | The company running the test decides how the data is used, so it looks like the controller |
| Exempt if yearly turnover **or** revenue is below KES 5 million **and** there are fewer than 10 employees. Both are needed | reg. 13(2), [LN 265 of 2021][reg] | Nilay must give both figures for Nucleus Cloud Limited, all its work, not Plansy alone |
| The exemption does not cover businesses that use data for the Third Schedule purposes. These include "Hospitality industry firms" and "Transport services firms" | reg. 13(4) and Third Schedule, [LN 265][reg]; the regulator's [guidance note][guide] repeats it | **The open question.** Plansy helps people pick restaurants and books tables. It is not a restaurant. Whether it counts as hospitality is unclear |
| An exempt company must still follow Parts IV and VI of the Act (duties, rights, transfers abroad) | reg. 13(3), [LN 265][reg] | The notice, consent and deletion work is needed either way |
| Processing without a required registration is an offence. The general penalty is a fine up to KES 3 million, prison up to 10 years, or both | reg. 18, [LN 265][reg]; s.73, [Act][act] | The risk of guessing wrong |
| Fee KES 4,000 for a small company; the certificate lasts 24 months; the regulator issues it within 14 days once satisfied | Second Schedule, regs 8 and 9, [LN 265][reg] | Cheap and fairly quick |

We found **no exemption for tests, pilots or small numbers of people** in these regulations. The Act does exempt "a purely personal or household activity" by an individual (s.51(2)(a), [Act][act]). A company testing its product with friends may not fit that, so do not lean on it.

**Our recommendation:** treat registration as needed before the first real tester, and move row LB3 from "Beta" to before PT6. If the advocate says in writing that the exemption applies, that can replace it. `17-odpc-registration-checklist.md` has the steps. Registering costs money, so it is Nilay's decision.

### The advocate

We found no rule in the texts we read that says an advocate must approve a test first. Our own plan sets the review for "Beta" (row LB2), and `docs/product/12-privacy-safety-compliance.md` says before public launch. **Our recommendation:** ask eight short questions now and leave the full review for the beta.

1. Is Plansy a "hospitality industry firm" or a "transport services firm" under the Third Schedule?
2. Does the household exemption cover any part of a 20-friend test?
3. **Allergies.** The Act treats health status as sensitive (s.2). Section 46 says health data may be processed only by or under a health care provider, or by someone bound to secrecy. Can Plansy hold allergies at all, even with consent? ([Act][act], ss.2, 44 to 46)
4. **Where the server is.** Our documents do not name the country. Sending data abroad needs one of the grounds in s.48, and sensitive data also needs consent and confirmed safeguards (s.49, [Act][act]). Which ground fits?
5. **Impact assessment, and the 60-day wait.** Is one needed before this test? The Act asks for one before high-risk processing (s.31, [Act][act]). The regulations count sensitive data, and new uses of technology, as high-risk (reg. 49(1)(e) and (i), [LN 263][gen]). The drafts in `dpia/` are not signed. This is one more reason to keep allergies, diet and faith out.
   - Section 31(5) of the [Act][act] says: "The data impact assessment reports shall be submitted sixty days prior to the processing of data." Must we send ours in 60 days before the first tester?
   - Regulation 51(1) of [LN 263][gen] gives sixty days from receipt for a consultation with the Commissioner, where one is required. Regulation 52(3) says that if we hear nothing within sixty days of sending the report, processing may start and the report is taken as approved. How do these fit with section 31(5)?
   - `00-kenyan-rules-register.md` (K9) and `dpia/README.md` explain the 60 days from regulation 51 only. They need a correction in a later change.
6. Is one box enough for age, the notice and consent, and is consent the right basis for this test? Does a friend who joins by link need a box too? (reg. 4(4), [LN 263][gen]; s.30, [Act][act])
7. Do the two notices in section 2 say enough about outside services, their safeguards and sending data abroad? (s.29(d), [Act][act]; reg. 4(1), [LN 263][gen])
8. May we keep the records in rows 34, 37, 39 and 40, and reports and venue claims (rows 25 and 26), for the times shown after someone asks to be deleted? (reg. 12(4), [LN 263][gen])
   - **A reported suggestion that a friend typed from a plan link (row 20).** Two people can ask us to delete our copy: **the friend who wrote it**, and **the person written about**, who may never have used Plansy (their name, phone number or private details are in someone else's words). Must we delete the words when either one asks? May the rest of the report stay for 3 years: the reason, times, decision, and the ids of the plan and the writer?
   - Today the words go when staff close a report made for a phone number or private details, and staff can take them out of any closed report. Is that enough? Must we also tell the person written about that we held their details?

**If data leaks:** the Commissioner must be told within 72 hours of us knowing, where there is a real risk of harm, and the people affected in writing (s.43(1), [Act][act]). `15-breach-plan.md` still has blank names. Fill them in first.

## 6. Where the existing notices do not match the code

"Notice" is `docs/legal/01-privacy-notice.md`. "Web page" is `apps/web/app/(consumer)/privacy/page.tsx`. "App page" is `apps/site/src/pages/privacy/app.astro`. No code was changed for this check.

**Fix before testers**

| # | What it says | What the code does | Fix, and the file |
|---|---|---|---|
| 1 | Notice: "We are registered" with the ODPC, certificate [number] | No registration exists (row LB3) | Remove the line until there is a certificate. Notice |
| 2 | Notice, web and app pages, **and both delete screens** (`apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx`, `apps/mobile/src/features/settings/Data.tsx`): deletion removes your data; "We keep only what the law needs". The web delete screen also says kept Takes have no "link to you" | Plan titles and notes, suggestion notes, history lines, Tilly runs, event tips and report notes stay **[tested]**. A bill split message that someone else posted in the plan chat keeps the person's first name. Crew names stay if anyone else is in the crew. Kept Takes keep their device and network codes (`take_signals`) | Clear them in a new migration that replaces `private.delete_account`, including `crews` and `take_signals`. Change the words on both screens to match. Until then use section 4 |
| 3 | Notice: "plans you organised (members are told)" are deleted | Fixed in the app (pxneworg, 23 Dec 2026): the next organiser takes over as soon as deletion is asked for, and everyone in the plan is told | Notice: the sentence is changed to match. A plan nobody else can run is called off when the account goes, and its members are told |
| 4 | Notice: backups clear in [35] days and are never put back into use | Kept by count, not days; the rollback command does put one back | Add an age limit in `infra/staging/deploy.sh` and `infra/monitoring/nightly-backup.sh`; repeat deletions after a restore |
| 5 | Notice: you can delete your data at any time in Settings, or by asking | A friend on a plan link has no way to delete themselves. If the organiser removes them, a bill split keeps their first name (row 20) | Add a "Remove me" route in `apps/api/src/modules/guests/routes.ts`, and have it clear the name in the split and its chat message |
| 6 | `C-PER` and phone settings: turning picks off deletes the taste profile in 24 hours | It only flips a switch (also U23 in `docs/quality/SCREEN-CLAIMS-2026-12-22.md`) | Delete the rows in `apps/api/src/modules/consents/switch.ts` |
| 7 | App page: visit checks are kept 7 days. `C-LOC`: no history of where you've been | The clean-up exists but nothing runs it (also U24). The same job should clear review fingerprints after 90 days (row 38) | Schedule `runTakesNightly` in the worker |
| 8 | Web privacy settings: your allergies and votes are never shown to your crew | Allergies: true. Votes: small totals can reveal one | Say so in `apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx` |
| 9 | Notice: Takes and profile. It says the profile is hidden during the 7 days | The name goes, but the Take stays public until the account is deleted | Hide Takes of leaving accounts in `apps/api/src/modules/takes/views.ts`, or say so |
| 10 | Phone, food needs: "we never suggest a place that won't work for you" | Places with unknown allergy facts are still suggested (U1) | Change the words in `apps/mobile/src/features/onboarding/screens/Needs.tsx`. This is a safety risk |
| 23 | The phone code's own notes say the trusted contact and night cards are removed at sign-out (`apps/mobile/src/features/night/data/store.ts`) | Done on the phone: every sign-out clears them (row 41). Done in the browser too: the night card, and the usual spend and areas given at sign-up, go when a sign-in ends (`apps/web/src/consumer/session/browserKeys.ts`) | Nothing |
| 24 | Row PT4: "No message can reach a real venue" | Done: with `TESTER_CODES` on, a real venue's Call, WhatsApp, site and ticket buttons are gone on web and phone, and bookings there are refused (section 3) | Nothing in the code. Check it on the server after the switch |

**Fix before the beta**

| # | What it says | What the code does | Fix, and the file |
|---|---|---|---|
| 11 | Notice: we ask for your date of birth | Settled 23 Dec 2026: nobody is asked an age (decision 60) | Done in the notice and row P1 of `08-record-of-processing.md` |
| 12 | Notice: everyone sees live vote totals | Totals show after your own vote, or once decided | Notice |
| 13 | Notice: exact location points are not stored; `dpia/01-location.md` expects rounding | A start point would be stored exactly as sent. No screen sends one yet | Round it in `apps/api/src/modules/plans/routes.ts` before a screen uses it |
| 14 | Notice: deletion cuts any Apple or Google sign-in link | We found no code that does this. Both are off | Add it in `apps/api/src/modules/privacy/routes.ts` before turning them on |
| 15 | Notice and app page: app use events are collected and kept 30 days | The API has no address to receive them | Build the route, or turn events off in `apps/mobile/src/shell/config.ts` and drop the line |
| 16 | Notice: places are read "without logging in", and from "data we buy". Web page repeats the second | DECISIONS #46: no paid data, and one logged-in Instagram job | Notice and web page |
| 17 | `06-cookie-note.md`: cookies `tn_session`, `tn_csrf`, `tn_guest`, `tn_prefs` | One cookie per plan link, `pgt_<code>`; the sign-in is kept in browser storage | `06-cookie-note.md` |
| 18 | `C-AI`: we ask before the first question to Tilly | True on the phone, and on the web since 30 Dec 2026, except on a plan link. There a guest who is not signed in can ask Tilly without being asked first. So can a signed-in person whose browser is a guest on that plan, also after a no. Our own fixed rules answer there, and no AI provider gets the question | Both app notices say so (30 Dec 2026). The page stays as it is |
| 19 | `C-CON`: your phone scrambles each number | True, and nothing is sent today. `dpia/02-contacts.md` promises a stronger method than the one in the code | Fix in `apps/mobile/src/features/plan/logic/contacts.ts` before matching is turned on |
| 20 | `07-consent-wording.md`: the app shows exactly these words | Web privacy settings use their own words, version `web-2026-11-30` | `PrivacyScreen.tsx`, or add the web words to `07` |
| 21 | Notice and `07`: we keep proof of what you agreed to | A guest's yes to saving limits has a time but no wording version. The terms tick never reaches the server, from the phone or the web | `apps/api/src/modules/guests/routes.ts`; `apps/mobile/src/features/onboarding/terms.ts`; `apps/web/src/consumer/session/SignIn.tsx` |
| 22 | Staging guide: "Use made-up numbers only" | Real testers will use real numbers | `docs/ops/STAGING.md`, once PT1 and PT3 land |

## Sources

Official copies on the Data Commissioner's site, read 22 Dec 2026. Sections 29 to 31 of the Act and regulations 4, 49, 51 and 52 of LN 263 were read again on 23 Dec.

- [Data Protection Act, No. 24 of 2019][act]: ss.2, 18, 29 to 32, 43 to 46, 48, 49, 51, 73.
- [Data Protection (General) Regulations 2021, LN 263][gen]: regs 4, 9, 12, 49, 51 and 52.
- [Data Protection (Registration of Data Controllers and Data Processors) Regulations 2021, LN 265][reg]: regs 8, 9, 13, 18, Second and Third Schedules. In force from 14 July 2022 according to `00-kenyan-rules-register.md`; we did not check that date again.
- [ODPC guidance note on registration][guide]: section 3.

[act]: https://www.odpc.go.ke/wp-content/uploads/2024/02/TheDataProtectionAct__No24of2019.pdf
[gen]: https://www.odpc.go.ke/wp-content/uploads/2024/03/THE-DATA-PROTECTION-GENERAL-REGULATIONS-2021-1.pdf
[reg]: https://www.odpc.go.ke/wp-content/uploads/2024/03/THE-DATA-PROTECTION-REGISTRATION-OF-DATA-CONTROLLERS-AND-DATA-PROCESSORS-REGULATIONS-2021.pdf
[guide]: https://www.odpc.go.ke/wp-content/uploads/2024/02/ODPC-Guidance-Note-on-Registration-of-Data-Controllers-and-Data-Processors.pdf

## Yes or no, Nilay

1. Hold all real testers until PT1 (personal codes) is live and the test sign-in is off? **We suggest yes.** Yes / No
2. Register with the Data Commissioner now, for KES 4,000, before the first tester? **We suggest yes.** Yes / No
3. Send the advocate the eight questions in section 5 before the first tester (their fee to be asked first)? **We suggest yes.** Yes / No
4. Use the two notices (tester, and friend by link) and the `C-TEST-1` words, once a Swahili speaker has read them and the brackets are filled in? **We suggest yes.** Yes / No
5. Keep allergies, diet, faith, photos and outside AI out of this test? **We suggest yes.** Yes / No
6. Fix lines 2, 4, 5, 6, 7, 10 and 23 of section 6 before the first tester? **We suggest yes.** Yes / No
7. Will you be the person who handles deletion requests within 14 days? Yes / No
8. Delete all tester data 30 days after the test ends, except the few records the notice names? **We suggest yes.** Yes / No
9. Hold the first tester until the advocate says whether the 60-day wait in section 31(5) applies? **We suggest yes.** Yes / No
10. Keep the first testers on the web until the phone app clears what it keeps (section 6, line 23)? **We suggest yes.** Yes / No
11. Hide the "Message on WhatsApp" and "Call them" buttons for real venues during the test? **Built that way (row PT4), and the notice now says so.** If you want them back, the notice must say they are real. Yes / No
