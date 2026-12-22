# Privacy check for the first 20 testers (row PT2)

> **Draft, not legal advice; for review by a Kenyan advocate.** Written 22 Dec 2026 against the code on `main` at `c50e0578c`. Nothing here says the test is legal or cleared.

**The short answer: do not invite real people yet.** Five things come first:

1. **Personal invite codes (row PT1).** With the test sign-in switch on, anyone with the link can sign in as any tester's number and read, download or delete their data (DECISIONS #44, `apps/api/src/config.ts`).
2. **An answer on registration.** Section 5 gives the rule. It turns on two facts about the company and one reading of a word.
3. **The notice in section 2, shown before anyone types a number.** The notices in the product today say things the code does not do (section 6).
4. **A named person who handles deletion requests by hand.** The delete button leaves some things behind (section 4).
5. **Rules for the backups.** They are plain copies of the database with no age limit (rows 27 and 28).

**How this was checked.** We read the code. We also built the database from all 129 migrations on a throwaway server, added a made-up person, ran `private.delete_account`, and searched the app's tables for what was left. Results from that run are marked **[tested]**. The throwaway server lacked one search extension, so taste-matching columns were stood in for. We did not look at the live staging server, so its actual switches are marked **[check on server]**.

## 1. What a tester leaves behind

"Sweep" means the nightly job at 03:00, `private.retention_sweep()` in `supabase/migrations/20261213120000_pt38_limits.sql`. "Account deletion" means `private.delete_account()` in `supabase/migrations/20261130101800_b08_19_review_deletion.sql`, which the sweep runs 7 days after the person asks. Tables are in the `public` schema unless shown.

**Who can see everything:** anyone with access to the server or its database, including the build agents that run there (DECISIONS #51). The "Who sees it" column lists the others.

### Sign-in and account

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 1 | First name, handle, language, city, "18 or over" answer | `users` | Other users see name and handle. Staff roles ops, moderator and founder see the row | Until the account goes | Account deletion **[tested]** |
| 2 | Phone number, sealed, plus a scrambled copy for matching | `users.phone_enc`, `users.phone_hash` | Nobody in the app | Until the account goes | Account deletion **[tested]** |
| 3 | Sign-in codes and limits by number, device and internet address (scrambled) | `auth_codes`, `rate_limits` | Nobody in the app | About 1 day and 2 days | Job `system.auth_cleanup`. Account deletion does not touch them |
| 4 | Sessions: device code (scrambled), phone type, times | `api_sessions`; on the web also the browser's own storage (`apps/web/src/consumer/session/SessionProvider.tsx`) | Nobody in the app | Up to 60 days, then 30 more | Account deletion **[tested]**. The browser copy goes at sign-out |
| 5 | Push address, phone type, app version | `devices` | Nobody in the app. Expo, Apple or Google if push is on | 90 days unused | Removed the moment deletion is asked for (`apps/api/src/modules/privacy/routes.ts`) |

### Profile, contacts and location

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 6 | Bio, home area, favourite food, who-sees-what choices | `user_profiles` | The bits shown on a profile; the rest only the person | Until the account goes | Account deletion (linked row) |
| 7 | Allergies, diet, faith rules, usual spend | `user_sensitive` | Only the person | Until deleted | Turning the consent off deletes it (`apps/api/src/modules/consents/switch.ts`). Account deletion **[tested]** |
| 8 | What the app learned about taste | `taste_profiles`, `ranking.affinity`, `ranking.item_seen` | Nobody in the app | Until the account goes | Account deletion (linked rows). **Turning personal picks off does not delete it** |
| 9 | Contacts | Nowhere today. The phone scrambles numbers but sends none (`apps/mobile/src/features/plan/logic/contacts.ts`). `contact_matches` is ready for later | Nobody | Not kept | Turning the consent off, or account deletion (linked rows) |
| 10 | Position for "near me" | Used for one request, not stored (`apps/api/src/modules/consents/switch.ts`) | Nobody | Not kept | Nothing to delete |
| 11 | "You were at this place" check: place and time, not the position | `take_location_checks` | Only the person. A Take shows that a check was passed | **No limit in practice**: the 7-day clean-up has no schedule (`apps/api/src/modules/takes/trust-sweep.ts`) | Account deletion **[tested]** |
| 12 | Start point for fair travel | `plan_private_needs.start_point`. No app screen sends it today. The server would store it exactly as sent | Only the person | 30 days after the plan | Sweep; turning location off; account deletion **[tested]** |

### Plans and votes

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 13 | Plan title, notes, date, area | `plans` | Members, and anyone with the plan link | 12 months, unless saved as a memory | Goes only if no other member is left. **Otherwise the title and notes stay, with no organiser [tested]** |
| 14 | Who is in, availability, "we're here", "home safe", "did you go" | `plan_members`, `plan_availability`, `plan_slot_answers`, `plan_still_coming`, `plan_night` | People in the plan. First names of those going can show on the link | With the plan | Account deletion (linked rows) |
| 15 | Votes | `votes` | The person's own vote is private, but totals in a small plan can give it away | With the plan | Account deletion **[tested]** |
| 16 | Suggestions with a note | `pitches` | People in the plan | With the plan | The name goes. **The note stays [tested]** |
| 17 | Private answers: budget, "not tonight", diet, allergies | `plan_private_needs` | Only the person | 30 days after the plan | Sweep; account deletion **[tested]** |
| 18 | Plan chat | `plan_messages` | People in the plan | 12 months | Account deletion **[tested]** |
| 19 | Plan history lines | `plan_changes.summary` | People in the plan | With the plan | The link to the person goes. **The words stay [tested]** |
| 20 | Friends who join by link with no account: first name, votes, limits, suggestions | `plan_guests`, `plan_guest_limits`, `votes`, `pitches` | People in the plan. Limits: only that friend | Limits 30 days after the plan; the rest with the plan | **No "delete me" button.** A guest can clear their limits. The organiser removing the guest deletes the row and its votes and limits (`apps/api/src/modules/plans/guests-admin.ts`) |
| 21 | Bill split: amounts, who owes, the payer's **M-Pesa number** | `square_ups`, `square_up_shares`, `square_up_guest_shares` | People in the plan while it is open | The number clears when settled or cancelled; the rest 24 months | **If the split is still open, the number stays after account deletion [tested]** |
| 22 | Table bookings: name on the table, notes, time | `bookings`, `booking_messages`, `booking_events` | Members; staff booking desk | 24 months; message words 90 days | Account deletion clears the name and notes. **`agent_memory` stays [tested]**, and message words wait for the 90 days |

### Takes, photos and reports

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 23 | Takes (reviews), comments, reactions, saves, follows, blocks, visits | `takes`, `take_comments`, `take_reactions`, `saves`, `follows`, `blocks`, `visits` | **Takes: everyone with the link, by default.** Visits: friends who follow each other. Saves: only the person | Until deleted; a deleted Take 14 days; visits 24 months | Account deletion **[tested for Takes and saves]**. The person can choose to leave Takes up as "former user". **A Take stays public during the 7 days, without the name** |
| 24 | Photos and voice notes | `take_media`, `plan_album_photos`, `ask_voice_uploads`, `users.photo_path`; files in Supabase Storage | As the Take, album or profile | With the Take, plan or account | **Off on staging** while the storage settings are empty **[check on server]**. If on: files with a row are queued in `storage_deletions` and removed every 15 minutes. A stray file with no row is only cleared from the profile-photo folder (`apps/api/src/worker/handlers.ts`) |
| 25 | Reports a tester makes | `reports`, `field_reports` | Staff on the Moderation page | 3 years; 12 months | The name goes. **The note stays [tested]** |
| 26 | Event and place tips, venue claims | `event_submissions`, `place_submissions`, `venue_claims` | Staff | Contacts on accepted event tips are cleared after a set time; claims 7 years after they end | Waiting and rejected event tips go, and all place tips **[tested for place tips]**. **An accepted event tip keeps its text, and a claim keeps the claimant's name [tested]** |

### Copies, logs and proof

| # | Data | Where | Who sees it | How long | How it is deleted |
|---|---|---|---|---|---|
| 27 | Backup before each deploy: the whole database, not encrypted | `infra/staging/backups/*.dump` (`infra/staging/deploy.sh`) | Anyone with server access | Last 7 files, **no age limit** | **By hand.** A deleted person stays until 7 more deploys |
| 28 | Nightly backup, same content | `infra/staging/backups/nightly/*.dump` (`infra/monitoring/nightly-backup.sh`), only if the schedule is installed **[check on server]** | Same | Last 7 files, about 7 days if it runs nightly | Ages out, or by hand |
| 29 | Questions to Tilly | `ask_texts` (words, with phone numbers and emails masked), `agent_runs` (what Tilly understood), `demand_signals` (needs nobody could meet, no person named) | Nobody in the app | 90 days; 12 months; **no limit** | Words: account deletion **[tested]**. **`agent_runs` stays with the name removed [tested]. `demand_signals` stays** |
| 30 | App use events | The phone tries to send them to `/v1/events`, but the API has no such address, so nothing arrives. Tables `events_raw*` stay empty | Nobody | Would be 30 days | Account deletion removes the key that links events to a person (`pseudo.pseudonym_keys`) |
| 31 | Taps on outside links | `linkout_seen` (scrambled), `linkout_daily` (counts) | Staff see counts | Scrambled rows 2 days, once new taps arrive; counts have no limit | Old rows go when new taps come in (`apps/api/src/modules/linkouts/pg-store.ts`). Not linked to an account |
| 32 | Server logs: IDs and error text, up to 300 characters. An error can carry a typed value | Docker logs on the server (`apps/api/src/lib/http.ts`) | Anyone with server access | **No limit set** in `infra/staging/compose.yaml` | **By hand** |
| 33 | Messages sent to the person, and to others about them | `notifications`, `jobs` | The person who got it | 90 days; 7 to 30 days | Their own go at once. **A message to a friend that names them stays up to 90 days [tested]** |
| 34 | Proof: consent answers, data requests, action log | `consents`, `data_requests`, `audit_log` | Staff | 7 years; 3 years; 7 years | **Kept on purpose** with an account ID that no longer leads to a person **[tested]** |

WhatsApp (`whatsapp_messages`, `whatsapp_contacts`), payments (`payment_intents`) and parties (`party_details`, `party_rsvps`) have tables too. They should stay empty of tester data (section 3). If used, account deletion removes the WhatsApp messages and the host's private address; payment records stay 7 years.

## 2. The notice and the consent words

**When to show it.** Before the tester types a phone number: the Act asks for the notice before collection (s.29, [Data Protection Act 2019][act]). Send it with the invite and show it again on the invite-code screen. A friend who joins only by plan link needs it on that page too.

**True only after** rows PT1 and the "before" steps in section 4 are done. The parts in [brackets] need Nilay.

### English (`T-NOTICE-1`)

> **Testing Plansy: your data in one minute**
>
> Plansy is an early test run by Nucleus Cloud Limited (Jenga Labs), Kenya. Joining is your choice. If you say no, you just can't use the test.
>
> **What we keep:** your first name and phone number, your plans, votes and chat, your reviews, and anything else you type. We use it to run the test and fix the app.
>
> **Who sees it:** friends in your plan see your name, chat and suggestions. In a small group they may work out your vote. **Reviews can be seen by anyone with the link.** Our small team can see everything while we fix problems. We don't sell it. The test server is in [country], run by [host].
>
> **Please don't add** allergies, health or faith details, or anything secret. Bookings are pretend: no real table is held.
>
> **How it is protected:** you need your own code to get in, and your phone number is stored locked. But this is a test, so things can go wrong. If your data leaks, we will tell you.
>
> **How long:** until you ask us to delete it, or [30] days after the test ends.
>
> **Your rights:** see it, get a copy, fix it, object, or have it deleted. Tap Privacy → Delete my account, or write to support@nucleus.business. You can also complain to the Data Commissioner at odpc.go.ke.

### Kiswahili (`T-NOTICE-1-sw`)

*Draft translation. A fluent Kenyan speaker must read it before use.*

> **Kujaribu Plansy: data yako kwa dakika moja**
>
> Plansy ni jaribio la mapema linaloendeshwa na Nucleus Cloud Limited (Jenga Labs), Kenya. Kushiriki ni hiari yako. Ukikataa, hutaweza tu kutumia jaribio hili.
>
> **Tunachohifadhi:** jina lako la kwanza na nambari ya simu, mipango yako, kura na mazungumzo, maoni yako kuhusu maeneo, na chochote kingine utakachoandika. Tunaitumia kuendesha jaribio na kurekebisha programu.
>
> **Nani anaiona:** marafiki walio kwenye mpango wako wanaona jina lako, mazungumzo na mapendekezo yako. Katika kikundi kidogo wanaweza kukisia kura yako. **Maoni yako kuhusu maeneo yanaweza kuonekana na yeyote mwenye kiungo.** Timu yetu ndogo inaweza kuona kila kitu tunaporekebisha matatizo. Hatuuzi data yako. Seva ya jaribio iko [nchi], inaendeshwa na [mtoa huduma].
>
> **Tafadhali usiandike** mizio (allergy), habari za afya au dini, wala siri yoyote. Uhifadhi wa meza ni wa kuigiza: hakuna meza halisi inayowekwa.
>
> **Jinsi inavyolindwa:** unahitaji msimbo wako mwenyewe ili kuingia, na nambari yako ya simu huhifadhiwa ikiwa imefungwa. Lakini hili ni jaribio, kwa hivyo hitilafu zinaweza kutokea. Data yako ikivuja, tutakuambia.
>
> **Kwa muda gani:** hadi utuombe tuifute, au siku [30] baada ya jaribio kuisha.
>
> **Haki zako:** kuiona, kupata nakala, kuirekebisha, kupinga matumizi yake, au kufutwa kwake. Gusa Privacy → Delete my account, au andika kwa support@nucleus.business. Unaweza pia kulalamika kwa Kamishna wa Data kupitia odpc.go.ke.

### Consent words

| ID | English | Kiswahili (draft) |
|---|---|---|
| `C-TEST-1` (new) | ☐ I am 18 or over. I have read the notice and I agree that Plansy can use my data for this test. I can stop at any time. | ☐ Nina umri wa miaka 18 au zaidi. Nimesoma ilani na ninakubali Plansy itumie data yangu kwa jaribio hili. Ninaweza kuacha wakati wowote. |
| `C-TEST-FRIEND-1` (new; for anyone who types a friend's name into a plan) | Only add friends who said yes. | Ongeza tu marafiki waliokubali. |

- The box starts empty. "No" ends the sign-up.
- **Keep proof of each yes.** The company must be able to show it (s.32(1), [Act][act]). The `consents` table does not accept a tester type today, and the phone app keeps the terms tick only on the phone (`apps/mobile/src/features/onboarding/terms.ts`). Until PT1 stores it, Nilay keeps a dated list **outside git**; this repository is public.
- Saying stop is a right (s.32(2), [Act][act]). Treat it as a deletion request.
- The other asks keep the exact words of `07-consent-wording.md`: `C-LOC` (location), `C-NOT` (notifications), `C-PER` (personal picks) and `C-AI` (Tilly). For the test, `C-PER` and `C-LOC` each have a line the code does not match (section 6, lines 6 and 7).
- Do not ask `C-SEN` (allergies, diet, faith) or `C-CON` (contacts) in this test.

## 3. What is off for the test

| Thing | State | Where, and what to check |
|---|---|---|
| Open test sign-in | **Must be turned off** | `STAGING_SEED_SIGNIN` in the staging settings. With it off, the stand-in SMS sender only reaches made-up numbers, so PT1 must land first **[check on server]** |
| Real SMS, Google and Apple sign-in | Off unless set | `infra/staging/compose.yaml` **[check on server]** |
| Photo and voice uploads | Off while storage settings are empty | `apps/api/src/modules/system/uploads.ts` answers "not switched on here yet" **[check on server]** |
| WhatsApp messages | Off: its worker is not in the staging set-up | `infra/staging/compose.yaml` |
| Real bookings | Must stay on made-up venues | Row PT4. The booking helper refuses any venue not on the demo list (`demo_venues`) **[tested]** |
| Payments | Off: nothing takes money | Bill split only does sums |
| Contacts matching | Off: nothing is sent | `apps/mobile/src/features/plan/logic/contacts.ts` |
| Live location sharing | Not built | Consent `C-LIVE` is not in the code |
| Outside AI for Tilly | Off while the keys are empty | `infra/staging/compose.yaml`. **Row PF28 plans to turn it on.** Then the notice needs one more line and web testers need the `C-AI` ask |
| App use events | Not received | Row 30 above |
| **Allergies, diet and faith** | **Still on in the code** | There is no switch. We ask testers not to fill them in. See the health rule in section 5 |

## 4. If someone asks to be deleted

**Our promise: answer and finish within 14 days.** The General Regulations give 14 days to respond to a deletion request, free of charge (reg. 12(3) and 12(5), [LN 263 of 2021][gen]). For the advocate to confirm: whether every kept record in rows 27 to 34 fits the exceptions in reg. 12(4).

**Set up before the first invite**

- Name one person to do this, and one back-up. Watch the inbox daily.
- Confirm on the server that the nightly sweep runs.
- Delete every old pre-deploy backup that holds tester data after 14 days.

**Before the deletion runs** (while the account still exists)

1. Write down the date asked. Check it is really them: reply through the number or chat used to invite them.
2. Ask if they want a copy. They can download it in Privacy → Download my data. The limit for a copy is 7 days (reg. 9(4), [LN 263][gen]).
3. Settle or cancel any open bill split they made. That clears the M-Pesa number.
4. In plans they run with other people, they tap "Can't make it", which passes the plan to someone else, or they cancel it. Ask the new organiser to take their name out of the title and notes.
5. They tap Delete my account and choose whether their Takes go. If they want everything gone, leave "Keep my Takes public" off.

**After 7 days**

6. The nightly sweep deletes the account. Check `audit_log` for `account_deleted`. A failure is only written there as `account_deletion_failed`; **nobody is alerted**. An account that drew a staff hand-check sample cannot be deleted until that link is moved, so do not give testers staff roles.
7. Clear by hand what the code leaves: rows 13, 16, 19, 21, 22, 25, 26, 29 and 33. No tool does this today, so it means a careful change in the staging database, with a second person checking. The fix in section 6, line 2 removes this step.
8. Delete the pre-deploy backups made before the deletion. Let the nightly ones age out, about 7 days.
9. If a backup is ever put back, delete the person again first. `deploy.sh rollback --restore-db` brings deleted people back. Keep the list of deletions outside the database.
10. Tell the person what was deleted, what was kept and why.

**A friend with no account** has no delete button. Ask the plan's organiser to remove them; that deletes the name, votes and limits. A suggestion they made stays, without the name.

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

We found no rule in the texts we read that says an advocate must approve a test first. Our own plan sets the review for "Beta" (row LB2), and `docs/product/12-privacy-safety-compliance.md` says before public launch. **Our recommendation:** ask five short questions now and leave the full review for the beta.

1. Is Plansy a "hospitality industry firm" or a "transport services firm" under the Third Schedule?
2. Does the household exemption cover any part of a 20-friend test?
3. **Allergies.** The Act treats health status as sensitive (s.2). Section 46 says health data may be processed only by or under a health care provider, or by someone bound to secrecy. Can Plansy hold allergies at all, even with consent? ([Act][act], ss.2, 44 to 46)
4. **Where the server is.** Our documents do not name the country. Sending data abroad needs one of the grounds in s.48, and sensitive data also needs consent and confirmed safeguards (s.49, [Act][act]). Which ground fits?
5. Is an impact assessment needed before this test? The Act asks for one before high-risk processing (s.31, [Act][act]). The regulations count sensitive data, and new uses of technology, as high-risk (reg. 49(1)(e) and (i), [LN 263][gen]). The drafts in `dpia/` are not signed. This is one more reason to keep allergies, diet and faith out.

**If data leaks:** the Commissioner must be told within 72 hours of us knowing, where there is a real risk of harm, and the people affected in writing (s.43(1), [Act][act]). `15-breach-plan.md` still has blank names. Fill them in first.

## 6. Where the existing notices do not match the code

"Notice" is `docs/legal/01-privacy-notice.md`. "Web page" is `apps/web/app/(consumer)/privacy/page.tsx`. "App page" is `apps/site/src/pages/privacy/app.astro`. No code was changed for this check.

**Fix before testers**

| # | What it says | What the code does | Fix, and the file |
|---|---|---|---|
| 1 | Notice: "We are registered" with the ODPC, certificate [number] | No registration exists (row LB3) | Remove the line until there is a certificate. Notice |
| 2 | Notice, web and app pages: deletion removes your data; only records the law needs are kept | Notes, plan titles, history lines, Tilly runs and an open split's M-Pesa number stay **[tested]** | Clear them in a new migration that replaces `private.delete_account`; until then use section 4 |
| 3 | Notice: "plans you organised (members are told)" are deleted | Plans with other members stay with no organiser. We found no message to them | Notice: use the web delete screen's words. Or hand the plan over first with `apps/api/src/modules/plans/handover.ts` |
| 4 | Notice: backups clear in [35] days and are never put back into use | Kept by count, not days; the rollback command does put one back | Add an age limit in `infra/staging/deploy.sh` and `infra/monitoring/nightly-backup.sh`; repeat deletions after a restore |
| 5 | Notice: you can delete your data at any time in Settings, or by asking | A friend on a plan link has no way to delete themselves | Add a "Remove me" route in `apps/api/src/modules/guests/routes.ts` |
| 6 | `C-PER` and phone settings: turning picks off deletes the taste profile in 24 hours | It only flips a switch (also U23 in `docs/quality/SCREEN-CLAIMS-2026-12-22.md`) | Delete the rows in `apps/api/src/modules/consents/switch.ts` |
| 7 | App page: visit checks are kept 7 days. `C-LOC`: no history of where you've been | The clean-up exists but nothing runs it (also U24) | Schedule `runTakesNightly` in the worker |
| 8 | Web privacy settings: your allergies and votes are never shown to your crew | Allergies: true. Votes: small totals can reveal one | Say so in `apps/web/app/(consumer)/me/privacy/_parts/PrivacyScreen.tsx` |
| 9 | Notice: Takes and profile. It says the profile is hidden during the 7 days | The name goes, but the Take stays public until the account is deleted | Hide Takes of leaving accounts in `apps/api/src/modules/takes/views.ts`, or say so |
| 10 | Phone, food needs: "we never suggest a place that won't work for you" | Places with unknown allergy facts are still suggested (U1) | Change the words in `apps/mobile/src/features/onboarding/screens/Needs.tsx`. This is a safety risk |

**Fix before the beta**

| # | What it says | What the code does | Fix, and the file |
|---|---|---|---|
| 11 | Notice: we ask for your date of birth | Never asked; only an "18 or older" tick | Notice, and row P1 of `08-record-of-processing.md` |
| 12 | Notice: everyone sees live vote totals | Totals show after your own vote, or once decided | Notice |
| 13 | Notice: exact location points are not stored; `dpia/01-location.md` expects rounding | A start point would be stored exactly as sent. No screen sends one yet | Round it in `apps/api/src/modules/plans/routes.ts` before a screen uses it |
| 14 | Notice: deletion cuts any Apple or Google sign-in link | We found no code that does this. Both are off | Add it in `apps/api/src/modules/privacy/routes.ts` before turning them on |
| 15 | Notice and app page: app use events are collected and kept 30 days | The API has no address to receive them | Build the route, or turn events off in `apps/mobile/src/shell/config.ts` and drop the line |
| 16 | Notice: places are read "without logging in", and from "data we buy". Web page repeats the second | DECISIONS #46: no paid data, and one logged-in Instagram job | Notice and web page |
| 17 | `06-cookie-note.md`: cookies `tn_session`, `tn_csrf`, `tn_guest`, `tn_prefs` | One cookie per plan link, `pgt_<code>`; the sign-in is kept in browser storage | `06-cookie-note.md` |
| 18 | `C-AI`: we ask before the first question to Tilly | The phone asks. The web does not, and the server does not check | Add the ask on the web and a check in `apps/api/src/modules/ask/` before PF28 |
| 19 | `C-CON`: your phone scrambles each number | True, but with a plain method that can be guessed. `dpia/02-contacts.md` promises a stronger one | Fix in `apps/mobile/src/features/plan/logic/contacts.ts` before matching is turned on |
| 20 | `07-consent-wording.md`: the app shows exactly these words | Web privacy settings use their own words, version `web-2026-11-30` | `PrivacyScreen.tsx`, or add the web words to `07` |
| 21 | Notice and `07`: we keep proof of what you agreed to | A guest's yes to saving limits has a time but no wording version. The phone's terms tick never reaches the server | `apps/api/src/modules/guests/routes.ts`; `apps/mobile/src/features/onboarding/terms.ts` |
| 22 | Staging guide: "Use made-up numbers only" | Real testers will use real numbers | `docs/ops/STAGING.md`, once PT1 and PT3 land |

## Sources

Official copies on the Data Commissioner's site, read 22 Dec 2026.

- [Data Protection Act, No. 24 of 2019][act]: ss.2, 18, 29, 31, 32, 43 to 46, 48, 49, 51, 73.
- [Data Protection (General) Regulations 2021, LN 263][gen]: regs 9, 12 and 49.
- [Data Protection (Registration of Data Controllers and Data Processors) Regulations 2021, LN 265][reg]: regs 8, 9, 13, 18, Second and Third Schedules. In force from 14 July 2022 according to `00-kenyan-rules-register.md`; we did not check that date again.
- [ODPC guidance note on registration][guide]: section 3.

[act]: https://www.odpc.go.ke/wp-content/uploads/2024/02/TheDataProtectionAct__No24of2019.pdf
[gen]: https://www.odpc.go.ke/wp-content/uploads/2024/03/THE-DATA-PROTECTION-GENERAL-REGULATIONS-2021-1.pdf
[reg]: https://www.odpc.go.ke/wp-content/uploads/2024/03/THE-DATA-PROTECTION-REGISTRATION-OF-DATA-CONTROLLERS-AND-DATA-PROCESSORS-REGULATIONS-2021.pdf
[guide]: https://www.odpc.go.ke/wp-content/uploads/2024/02/ODPC-Guidance-Note-on-Registration-of-Data-Controllers-and-Data-Processors.pdf

## Yes or no, Nilay

1. Hold all real testers until PT1 (personal codes) is live and the open sign-in is off? **We suggest yes.** Yes / No
2. Register with the Data Commissioner now, for KES 4,000, before the first tester? **We suggest yes.** Yes / No
3. Send the advocate the five questions in section 5 before the first tester (their fee to be asked first)? **We suggest yes.** Yes / No
4. Use the notice and `C-TEST-1` words, once a Swahili speaker has read them and the country and host are filled in? **We suggest yes.** Yes / No
5. Keep allergies, diet, faith, photos and outside AI out of this test? **We suggest yes.** Yes / No
6. Fix lines 2, 4, 5, 6, 7 and 10 of section 6 before the first tester? **We suggest yes.** Yes / No
7. Will you be the person who handles deletion requests within 14 days? Yes / No
8. Delete all tester data 30 days after the test ends? **We suggest yes.** Yes / No
