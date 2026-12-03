# 02. Data model

Version 1, 29 Nov 2026. This is schema v1. It extends B01's schema v0 (`places`, `place_sources`, `events`, `users`, `crews`, `crew_members`, `plans`, `pitches`, `votes`, `takes`, `saves`) and takes in B02's queue and history SQL and B05's `waitlist`. B08 turns this file into migrations.

**G0 update, 2 Dec 2026.** Section 5 and 6 follow the group loop (`plan/12`, `docs/product/04`): Simple mode and shapes on `plans`, light and named guests, Can't, re-pick asks, the change log, crew links, the In / Maybe / Pass vote (decision 17), holds and standing approvals, and the desk-confirmed venue number (GD-18). G2 writes these as new migrations.

## Conventions

| Rule | Detail |
| --- | --- |
| Names | Tables use the brand words: Crew, Plan, Pitch, Take. Snake case, plural. |
| Keys | `id uuid` primary key (time-ordered where the database offers it). Outside IDs are cross-references, never keys. |
| Time | `timestamptz` in UTC. Each place and city has a time zone (`Africa/Nairobi` first). |
| Money | Whole minor units in `amount_minor bigint` plus `currency char(3)`. KES has no cents in practice; we still store minor units so other markets work. |
| City and market | Every listing and user has `city_id`. Flags and weights hang off city or country. Nothing is hard-coded to Nairobi. |
| Soft delete | `deleted_at` on user content. Hard delete by the data-rights jobs. |
| Common columns | `created_at`, `updated_at` on every table. Not repeated below. |
| History | Tables marked **H** have a twin `<table>_history` with the old row, `valid_from`, `valid_to`, and who changed it. A trigger writes it. |
| Row-level security | On for every table. Policies are in `01`, section 6.2. |
| Sensitive | Tables marked **S** hold sensitive personal data: owner-only access, encrypted columns where noted, never exported to the warehouse except as yes/no filter flags. |
| Status words | Listings: `candidate`, `live`, `hidden`, `removed`. Hidden rows keep their page with a notice where the product says so (Closed, Cancelled). |

## 1. Reference and configuration

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `cities` | City | name, country, time zone, currency, bounding box, centre | — | Forever |
| `areas` | Neighbourhood | city, name, polygon (`geography`) | GiST on polygon | Forever |
| `categories` | Taxonomy node | slug, parent, the 10 top-level categories, launch flag per city | unique slug | Forever |
| `tags` | Tag | slug, group (vibe, safety, diet, time...), status (`shared`, `pending`), use count | unique slug | Forever |
| `app_config` **H** | Setting | scope (`global`, country, city), key, JSON value. Holds scoring weights, caps, thresholds and feature flags (vendor review text, vendor sources, WhatsApp booking, STK Push, deep search) | unique (scope, key) | Forever; history kept |
| `waitlist` (B05) | Sign-up from the landing site | contact (phone or email, encrypted), area, persona, referral code, referred by, consent time and version | unique contact hash | Deleted 90 days after public launch unless converted to an account |

## 2. Places and their sources

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `places` **H** | Place | name, category, subcategory, `location geography(Point)`, address, area, city, phone, WhatsApp number, website, Instagram handle, hours (JSON by weekday plus special days), status (`open`, `closed_temporarily`, `closed_permanently`, `opening_soon`, `unverified`), opens_on, price band, price per head (minor units), booking method (`whatsapp`, `call`, `walk_in`, `partner`, `tickets`), capacity for groups, age limit, description (ours), listing status, confidence, claimed_by, first_seen, last_seen, last_verified, search text (`tsvector`), embedding (`vector`) | GiST on location; GIN on search text; trigram on name; vector index on embedding; btree on (city, category, listing status); unique on each outside ID in `place_external_ids` | Forever. Closed places keep their page. |
| `place_external_ids` | Place × outside system | system (`google`, `overture`, `osm`, `fsq`, vendor name), external ID | unique (system, external ID); btree on place | Forever. Google place IDs may be kept. |
| `sources` **H** | A source (site, account, feed, vendor, form) | type, name, URL or handle, risk tier, reliability score, licence class (`open`, `ours`, `venue`, `vendor`, `partner`, `public_page`), schedule, opt-out flag, paused flag, market switches | unique (type, URL or handle) | Forever |
| `place_field_values` | Place × field × source | field name, value (JSON), source, licence class, fetched_at, confidence, is_current | btree on (place, field); btree on source | All versions kept. **Purge by source** deletes every row from that source and recomputes the winning value. |
| `place_sources` (B01) | Place × source record | source, source ID, licence, fetched_at, raw facts (JSON, facts only) | unique (source, source ID) | Raw facts 24 months, then dropped; the link row stays |
| `place_ratings_external` | Place × rating source | source (`google_vendor`, `google_live` is never stored, `tripadvisor`), rating, count, spread, as-of date | unique (place, source) | Replaced on refresh; history in the warehouse. Purged with the source. |
| `place_review_excerpts` | Vendor review excerpt | place, source, text (max 300 characters), rating, review date, market. **No reviewer name, photo, ID or link.** | btree on place | Shown only where the market switch is on. Purged with the source. Planned end of life: 12 months after launch. |
| `place_photos` | Photo | place, storage path or outside link, origin (`venue`, `user`, `partner`, `link_only`), credit, licence | btree on place | Removed with a takedown or with the uploader's account |
| `menus` **H** | Menu version | place, source (`venue_upload`, `venue_site`), fetched_at, page hash, confirmed_by_venue_at | btree on place | Latest 5 versions |
| `menu_items` | Dish or drink | menu, name, section, price (minor units), diet labels, allergens (**venue-confirmed only**), `allergens_confirmed bool` | btree on menu; GIN on diet labels | With the menu |
| `place_tags` | Place × tag | weight, origin (`takes`, `venue`, `extraction`), count | unique (place, tag) | Recomputed |
| `place_stats` | Place | Plansy rating, criteria averages, Take counts by verification level, save count, plan wins, reply-time median, confirm rate, bookability | primary key place | Recomputed nightly and on write |
| `venue_claims` | Claim | place, user, method (`code`, `site_link`, `documents`), status, verified_at, terms version accepted | btree on place | 7 years after the claim ends [A] |
| `venue_staff` | Place × user | role (`owner`, `manager`, `host`) | unique (place, user) | While active |
| `venue_messaging_optins` | Place × channel | WhatsApp number, opt-in time, how it was given (`claim_flow`, `inbound_message`, `desk_call`), **desk-confirmed time** (GD-18: the agent sends only when set), contact note (name and role of the person who said yes; source; the call is not recorded), evidence reference, opt-out time, paused flag, wrong-number flag | unique (place, channel) | Kept 7 years after opt-out as proof [A]. The contact note may be a manager's own mobile: personal data, kept with its source and deleted on request |
| `deals` **H** | Deal or offer | place, terms, days, valid from and to, source, labelled as offer | btree on (place, valid to) | 12 months after expiry |

Per-field provenance is the heart of the data plan (`docs/product/08`). The value shown on a place page is the winner among `place_field_values` by this order: venue claim, our own checks, open data, partner, public page, vendor. The loser values stay, so a purge never leaves a hole where another source exists.

## 3. Events

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `event_series` | Recurring series or annual event | title, organiser, usual month, usual venue, recurrence rule, next expected window | btree on city | Forever |
| `events` **H** | Event (one dated instance) | series, title (ours), category, subcategories, place (venue) or free-text venue and location, starts_at, ends_at, time zone, price tiers (JSON), price from (minor units), currency, ticket URL, affiliate tag, organiser (business name only), performers, age limit, dress code, status (`scheduled`, `sold_out`, `cancelled`, `postponed`, `moved`, `expected`), listing status, label (`verified`, `found`, `unconfirmed`), confidence, description (ours), first_seen, last_checked, search text, embedding | btree on (city, starts_at); btree on place; GIN on search text; vector index; partial index on live events in the next 14 days; unique on normalised ticket URL where present | Forever (history is a moat). Cancelled pages show for 7 days then leave feeds. |
| `event_sources` | Event × source sighting | source, URL, first seen, last checked, evidence per field (short quote or location), confidence, poster link (link only unless supplied by the organiser) | unique (event, URL) | All kept; purged with the source |
| `event_sessions` | Session of a multi-day event | event, starts_at, ends_at, title | btree on event | With the event |
| `venue_changes` | Change to a place | place, type (`opening`, `opening_soon`, `pop_up`, `new_menu`, `chef_move`, `closure_temporary`, `closure_permanent`, `moved`, `renovation`), effective date, source, evidence, confidence, checked_by | btree on (city, effective date) | Append-only, forever |
| `event_submissions` | Form or poster sent to us | submitter (user or contact), channel (`app`, `web`, `whatsapp`, `site`), payload, poster storage path, extracted fields, linked event, consent to reuse the poster | btree on status | Poster deleted 30 days after a decision unless reuse was agreed |

## 4. Users, profiles and consent

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `users` | Account | auth ID, kind (`member`, `guest`), first name, photo path, city, phone (encrypted), phone hash (salted), email (optional), declared 18+ flag, language, trust score (internal), status | unique phone hash; unique auth ID | Until deletion. Deletion completes within 14 days (reg. 12, 2021 regulations). |
| `user_profiles` | Account (public part) | bio, favourite cuisine, home area (area level), persona, privacy settings (who sees visits, Takes, plans; hide from search) | primary key user | With the account |
| `user_sensitive` **S** | Account | allergies, intolerances, diet, faith rules, date of birth, usual start areas, usual spend per head. Encrypted at rest. | primary key user | With the account; consent withdrawal clears the field at once |
| `taste_profiles` | Account | taste vector, category weights, top tags, source (`onboarding`, `learned`), personalisation on/off | primary key user | Current row here; daily snapshots in the warehouse for 12 months |
| `consents` | Consent event | user, type (`location`, `contacts`, `microphone`, `notifications`, `sensitive_profile`, `personalisation`, `marketing`, `whatsapp_reminders`), granted or withdrawn, wording version, time, surface | btree on (user, type, time) | 7 years [A] (proof of consent) |
| `devices` | Device | user, push token, platform, app version, last seen | unique push token | Removed 90 days after last seen |
| `follows` | Follower × followed | follower, followed (user or creator), created | unique pair; btree on followed | With either account |
| `blocks` | Blocker × blocked | — | unique pair | With the blocker's account |
| `contact_matches` | Matched contact | user, matched user. **Unmatched hashes are never stored.** | unique pair | With the account |
| `staff_roles` | Staff member × role | user, role (`curator`, `moderator`, `ops`, `founder`) | unique pair | While employed; changes logged |
| `data_requests` | Data-rights request | user, type (`export`, `delete`, `correct`, `withdraw`), status, due date, done date | btree on status | 3 years [A] |

## 5. Crews, Plans, Pitches and the Huddle

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `crews` | Crew | name, created_by, city, repeat rule (V1), usual day (for the weekly prompt K23), crew link code, link reset at | unique crew link code | Until deleted by its members |
| `crew_members` | Crew × user | role, joined, fairness credit (V1, 0–0.2) | unique pair; btree on user | With the Crew |
| `plans` | Plan | crew (optional), organiser, co-organiser (optional), parent plan (a fork, T14), kind (`plan`, `party`), **mode** (`simple` default, `open`; decision 36), **shape** (`pick_place` default, `pick_time`, `pick_both`, `rsvp`), occasion, city, area, date, time, cutoff (`plan_deadline`, K1), RSVP by (shape D, K4), head count (set by hand, else everyone in), status (`draft`, `gathering`, `voting`, `locked`, `booking`, `booked`, `happened`, `cancelled`, `expired`), lock reason (`early_agree`, `deadline`, `default_pick`, `organiser_pick`, `concierge_pick`, `outside`, `repick_swap`, `repick_vote`), re-pick close at (K16), re-pick asks on, "then:" line, settings (Tilly picks on, "Suggest another" on in Simple mode, anyone-with-link, approval needed), link code, link reset at, keycode, max members 40 | unique link code; btree on (organiser, status); btree on deadline for the timer sweep | 12 months after the date, then deleted unless saved as a memory. Old rows read back as `simple` / `pick_place` |
| `plan_members` | Plan × person | person: a user, a **light guest** (first name and a hashed browser token, GD-3) or a **named guest** (a name the organiser typed; "they know" flag); role (`organiser`, `co_organiser`, `member`), state (`invited`, `in`, `out`), joined_via (`app`, `link`, `whatsapp`, `keycode`, `crew_link`, `added_by_organiser`, `name_chip`), reachable (push, or WhatsApp after "Get updates on WhatsApp"), join approved, answered_at | unique pair; btree on user | With the Plan. Light-guest tokens die with the plan |
| `plan_availability` | Plan × member | answer (`works`, `other_time`, `cant`), ranges (array of time ranges). Kept for plans made before G3; new plans use slots | unique pair | With the Plan |
| `plan_slots` | Slot (shapes B, C) | plan, start time; up to 3 per plan | btree on plan | With the Plan |
| `plan_slot_answers` | Slot × member | works (yes) | unique pair | With the Plan |
| `plan_private_needs` **S** | Plan × member | budget cap (minor units), "not tonight" items, start area or point (rounded to about 500 m) | unique pair | Deleted 30 days after the Plan date |
| `pitches` | Pitch | plan, target (place or event), pitched_by (user or `tilly`), source (`search`, `feed`, `saved`, `right_now`, `link_paste`, `tilly`), reason (for Tilly picks), hard-limit flags (JSON, no names), status (`active`, `replaced`, `withdrawn`) | unique (plan, target) where active; btree on plan | With the Plan |
| `votes` | Plan × member × pitch | value (`in`, `maybe`, `pass`; `love` kept in the type, never offered), kind (`pick` in Simple mode, `vote` in the open vote, `repick` in a quick re-pick), via (`list`, `swipe`, `whatsapp`, `guest_page`), cast_at | unique (pitch, member) among kinds `pick` and `vote` (one In per friend per place); unique (pitch, member, kind) for `repick`; in Simple mode one `pick` per member per plan. When the organiser opens the vote, each `pick` row is updated to kind `vote` on the same pitch, same value, no new row (`docs/product/04` step 5) | With the Plan; copied without names to the warehouse |
| `plan_cants` | Plan × member | pitch, private reason, source (`member` removes, `guest` does not), organiser override (keep / remove) | unique (plan, member) | With the Plan. The reason is readable only by its author |
| `plan_vote_totals` (view) | Pitch | counts per value; names only for In, and only to people who have joined; readable by a person only after their own vote (GD-10) | — | — |
| `plan_repick_asks` | Re-pick ask | plan, asker, reason chip, preferred place, status (`open`, `kept`, `swapped`, `repicked`, `other`, `lapsed`), free (a late joiner's limit) | btree on plan | With the Plan. Visible to the organiser and co-organiser only |
| `plan_changes` | Change to a plan | plan, what changed (place, time, head count, lock, booking), by whom, when; the latest shows on the card | btree on (plan, created) | With the Plan |
| `plan_results` | Lock event | plan, winning pitch, runner-up pitches, counts per value, `why` (JSON: the step of the winner rule used, the line shown), fit score parts per pitch, lock reason (as on `plans`), engine version, weights version | btree on plan | With the Plan; the anonymous copy stays in the warehouse |
| `plan_messages` | Chat line | plan, author (user, `tilly`, `system`), kind, text, card reference | btree on (plan, created) | 12 months after the Plan |
| `party_details` | Party (a Plan of kind `party`) | host, type, visibility, private address (encrypted, shown after an accepted RSVP), plus-ones allowed, max guests, RSVP deadline, questions, 18+ flag | primary key plan | Guest answers deleted 90 days after the party |
| `party_rsvps` | Party × guest | answer (`going`, `maybe`, `cant`), accepted, answers (JSON), plus-ones | unique pair | 90 days after the party unless saved as a Crew |

**Vote values.** The open vote and a quick re-pick offer three votes, **In, Maybe and Pass** (decision 17; GD-16's drop of Maybe reversed in decision 38). The schema stores `in`, `maybe`, `pass` and keeps `love` in the type for later; the app never offers Love and the engine counts a stored Love as In. Simple mode stores a pick as an `in` of kind `pick`. Opening the vote turns each pick into an `in` of kind `vote` on the same place; a friend holds at most one In per place, so nobody is counted twice. The winner is decided by the counts (`docs/product/04` step 7: most In, then fewest Pass, then most Maybe); the fit score maps In 0.8, Maybe 0.55, Pass 0. Dropping Maybe later is a provision to revisit with pilot data; it would need no schema change. Can't is not a vote value; it lives in `plan_cants`.

**Privacy by structure.** Private needs and raw votes sit in their own tables so a policy mistake on `plans` cannot leak them. The engine reads them only inside the API.

## 6. Bookings

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `bookings` | Booking attempt for a Plan at one venue | plan, place, requested_by, attempt number (1–3), **intent** (`request`, `hold`), route (`whatsapp`, `self_whatsapp`, `call_self`, `walk_in`, `tickets`, `human`, `partner`), state (see `03`, section 8, including `handed_off`, `held`, `released`), requested slot, head count on the sheet, name for the table, notes, code (`TNL-XXXX`), **confirm by** (`confirm_by`, K7, holds only), confirmed slot, confirmed_by (`venue`, `user_reported`, `walk_in`, `human`), deposit asked (minor units), deposit paid flag (the organiser's "Deposit paid"; no money through Plansy), hard-stop time (requests only; a hold ends at K7), message count, state version | btree on plan; btree on (place, requested slot); partial btree on non-terminal states; unique code; **one active attempt per plan; one hold per plan and one per crew per night** (partial unique indexes) | Details 24 months; then only the anonymous warehouse row |
| `booking_events` | State change | booking, from state, to state, cause (`user`, `venue`, `timer`, `agent`, `staff`), detail, time | btree on (booking, time) | With the booking; audit copy 7 years |
| `booking_messages` | WhatsApp message in a booking | booking, direction, template name or `freeform`, WhatsApp message ID, status (`sent`, `delivered`, `read`, `failed`), parsed answer and confidence (inbound), text (inbound, for the organiser and staff) | unique WhatsApp message ID | Text 90 days; the row and parsed answer with the booking |
| `user_approvals` | A user's tap that allows an action | user, action (`booking_send`, `booking_change`, `booking_cancel`, `counter_accept`, `payment_start`, `venue_message`, and the **standing** actions `hold_send`, `hold_confirm`, `hold_release`, `hold_extend`, `booking_cancel_on_swap`), target, details shown (JSON; for standing actions the allowed range: place and slot exact, head count N−1 to N+1), details hash, standing (yes or no), expires_at (K19 for a single tap; per action for standing ones, `plan/12` 2.4), uses left, used_at, stopped_at | btree on (user, created); unique (id) used once | 7 years [A] |
| `job_timers` | A due action | kind (`plan_deadline` K1, `plan_lock_confirm` K2, `plan_suggestions_close` K3, `plan_rsvp_by` K4, `hold_confirm_by` K7, `organiser_silent` K9, `booking_followup` K10, `booking_noreply` K11, `booking_selfcheck` K12, `walkin_offer` K13, `still_on_check` K14, `repick_ask_lapse` K17, `repick_vote_end` K18, `did_you_go` K20, `booking_complete` K21, `plan_expire` K22, `weekly_prompt` K23, `booking_hardstop`, `counter_expiry`, `reminder`, `payment_status_check`, `home_safe`), target, due_at, state version expected, fired_at. Values come from `plan/12` 1.6 only | btree on due_at where not fired | 30 days after firing |

## 7. Payments

Built now for the sandbox and Square up; live money waits for V1 (`03`, section 9).

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `square_ups` | Bill split for a Plan | plan, created_by, total (minor units), tip, mode (`even`, `custom`, `by_item`), pay-to (`organiser`, `venue_till`), status | btree on plan | 24 months |
| `square_up_shares` | Split × member | member, amount, state (`owed`, `marked_paid`, `confirmed`, `waived`), reminders sent (max 2) | unique (split, member) | 24 months |
| `payment_intents` | One attempt to collect one amount from one payer | purpose (`deposit`, `bill_share`, `chip_in`, `venue_subscription`), payer, payee type and reference (venue till through the partner; never a Plansy account for customer money), amount, currency, provider (`daraja_sandbox`, partner name), approval ID, idempotency key, state (`created`, `prompt_sent`, `succeeded`, `failed`, `cancelled`, `timed_out`, `unknown`, `refund_requested`, `refunded`), provider references (merchant request ID, checkout request ID), result code, receipt hash, refund rule shown (JSON) | unique idempotency key; unique checkout request ID; partial unique (payer, purpose, target) where state is `prompt_sent` | 7 years (financial record) [A, confirm]. **No M-Pesa message text; no PIN; receipt code stored as a hash.** |
| `payment_events` | Callback, status query or state change | intent, kind, raw result code, digest of the payload, time | btree on (intent, time) | 7 years |
| `refunds` | Refund | intent, amount, reason (`venue_declined`, `venue_cancelled`, `guest_cancelled_in_time`, `shortfall`, `dispute`), state (`requested`, `sent`, `confirmed`, `failed`), who must act (`partner`, `venue`), due_by | btree on state | 7 years |
| `deposit_rules` **H** | Venue's deposit rule | place, per head or flat amount, applies from party size, refund bands, hold time | btree on place | History kept |

## 8. Takes, Seen and social

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `takes` **H** | Take (review) | author, target (place or event), plan (optional), overall (1–5, half steps), criteria (JSON of four scores), text, language, tags, verification level (`v0`–`v3`), verification evidence (booking ID or location-check result only), weight, status (`live`, `hidden_pending`, `removed`), is_safety_report | btree on (target, status, created); btree on author; unique (author, target) per 30 days enforced in the API | Until the author deletes it or the account is deleted (or kept as "former user" if they choose) |
| `take_media` | Photo on a Take | take, storage path, dish tag | btree on take | With the Take |
| `take_drafts` | Voice or text draft | author, transcript, draft text, suggested scores and tags, audio path | btree on author | Audio deleted on post, or after 7 days; the draft row with it |
| `take_reactions` | Take × user × kind | kind (`yummy`, `helpful`, `found_it`, `want_to_go`, `happy_you_went`, `love_your_writing`) | unique triple | With the Take |
| `take_comments` | Comment | take, author, parent (only the Take's author may reply), text, up and down counts | btree on take | With the Take |
| `venue_replies` | One reply per Take | take, place, staff user, text, edited_until | unique take | With the Take |
| `visits` | A visit ("Seen") | user, place or event, plan, date (day only), evidence (`booking`, `location_check`, `self`), shared (per privacy setting) | btree on (user, date); btree on place | 24 months, then only counts |
| `saves` | User × target | target (place, event, list), collection | unique (user, target) | With the account |
| `collections` | A user's or creator's list | owner, title, note per item, public flag, paid-partnership flag | btree on owner | With the account |
| `collection_items` | List × target | note, position | unique pair | With the list |
| `curated_collections` | Team collection | city, occasion, title, items | — | Forever |
| `reports` | Report | reporter, target (Take, comment, user, party, event, place field), reason, status, decided_by, decision, appeal state | btree on status | 3 years |
| `moderation_actions` | Decision | target, action, reason, staff, notice sent | btree on target | 3 years |

## 9. Notifications and messaging

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `notification_prefs` | User × type | push on/off, WhatsApp on/off, quiet hours | unique pair | With the account |
| `notifications` | Notification | user, type, payload, channel chosen, state (`queued`, `sent`, `delivered`, `opened`, `suppressed`), suppression reason (`limit`, `quiet_hours`, `no_consent`), cost (minor units) | btree on (user, created); btree on state where queued | 90 days, then counts only |
| `whatsapp_contacts` | A WhatsApp user who wrote to us | phone hash, user (if linked), last inbound time (the 24-hour window), opted out flag | unique phone hash | 12 months after last contact |
| `whatsapp_messages` | Message on the consumer number | direction, template or `freeform`, category, WhatsApp message ID, status, intent class from the scope guard, cost | unique WhatsApp message ID | Bodies 30 days; rows 12 months |
| `message_templates` | Approved template | name, language, category, body, status at Meta, version | unique (name, language, version) | Forever |

## 10. Verification, takedown and data operations

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `discovery_runs` | One adapter run | source, started, finished, fetched, new, changed, errors, cost | btree on (source, started) | 12 months |
| `candidates` | A raw find before publishing | kind (`place`, `event`, `venue_change`, `deal`), normalised fields, evidence, source, fetched_at, confidence, confidence parts, match (existing ID and score), decision (`auto_published`, `queued`, `held`, `rejected`, `merged`) | btree on (decision, created); btree on source | Held items dropped after 7 days; the rest 12 months |
| `verification_queue` | A candidate that needs a human | candidate, reason codes (`mid_confidence`, `new_venue`, `opening_soon`, `closure`, `new_source`, `payment_to_personal_number`, `age_18_imagery`, `private_party_like`, `children`, `free_at_new_venue`, `paid_business_event_unknown_organiser`, `government_or_brand_claim`, `finder_write_back`, `user_report`), urgency (starts within 48 h), due_by, assigned to, state, decision, decided_by, decided_at, edit diff | btree on (state, urgency, due_by) | 24 months (trains reliability) |
| `spot_checks` | Sampled auto-published item | item, sampled_at, checked_by, correct or not, error type | btree on source | 24 months |
| `merges` | A merge of two records | kind, kept ID, merged ID, score, by (`auto`, staff), undone_at | btree on kept ID | Forever (merges can be undone) |
| `field_reports` | "Report a problem" | user, target, field, claim (`closed`, `moved`, `wrong_hours`, `wrong_price`, `cancelled`, `safety`), trust weight | btree on target | 12 months |
| `takedown_requests` | A request to remove or correct | channel, requester contact (encrypted), requester verified flag, scope (`item`, `source`, `venue`, `all_from_domain`), targets, legal notice flag, received_at, due_at (received + 24 h), hidden_at, state (`received`, `hidden`, `removed`, `corrected`, `rejected`, `escalated`), decided_by, reply sent | btree on (state, due_at) | 7 years (proof we acted) |
| `source_optouts` | A domain, handle or venue that said "never read me" | pattern, scope, since, request | unique pattern | Forever. Every adapter checks it before a fetch and before a publish. |
| `demand_signals` | Area × category × week | unanswered Asks, saves without supply, booking failures, example intents (no raw text) | unique triple | Forever (anonymous, minimum 20 users per cell before any outside use) |

## 11. Agent runs and audit

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `agent_runs` | One Tilly task | agent (`finder`, `suggest`, `booking`, `plan_manager`, `take_helper`, `extraction`, `moderation`), user (if any), plan, trigger, level used (1–3), model tier(s), tokens in and out, tool calls, cost (micro-dollars), latency, outcome, prompt version, parsed intent (JSON) | btree on (user, started); btree on (agent, started) | 12 months. Raw Ask text sits in `ask_texts` and is dropped after 90 days. |
| `ask_texts` | Raw request text | run, text | primary key run | **90 days** |
| `agent_tool_calls` | One tool call | run, tool, arguments digest, result digest, result IDs, cost, latency, error | btree on run | 12 months |
| `agent_actions` | **Audit row** for any step that messages a venue, changes a booking or touches a payment | run, actor, on behalf of, action, target, approval ID, request digest, response digest, result, cost, previous-row hash, row hash | btree on (target); btree on (on behalf of, created). Insert only. | **7 years** [A] |
| `agent_pauses` | A pause switch | scope (`agent`, `venue`, `city`, `all`), target, set_by, reason, until | btree on scope | Forever |
| `usage_counters` | User × day × meter | asks, live searches, large-model turns, cost | unique triple | 13 months |
| `budget_days` | Day × service | spend, cap, breaker state (`ok`, `warn_70`, `tripped`) | unique pair | Forever |
| `answer_cache` | Cached answer | key (intent, area, date window, budget band), result IDs, expires_at | unique key | Until expiry (hours for events, days for venues) |
| `page_cache` | Fetched page | URL hash, content hash, extracted fields, fetched_at | unique URL hash | 6–24 hours |
| `eval_runs` | One evaluation run | suite, commit, provider and tier, pass rate, cost, failures (JSON) | btree on (suite, created) | Forever |

## 12. Analytics intake

| Table | One row per | Key fields | Indexes | Retention |
| --- | --- | --- | --- | --- |
| `events_raw` | Tracked event | pseudonymous user ID, session, name (from the tracking plan), time, platform, app version, city, area, screen, place, event, plan, properties (JSON). **No names, numbers or exact coordinates.** | Partitioned by day; btree on (name, time) | 30 days in Postgres (then only in the warehouse, 24 months, then aggregated) |
| `pseudonym_keys` **S** | User ↔ pseudonymous ID | Held in a separate schema with its own access | unique both ways | Deleted with the account |

## 13. Warehouse (facts and dimensions)

Stored as Parquet, queried with DuckDB, rebuilt nightly by `services/warehouse`. It keeps history forever unless stated. People appear only as pseudonymous IDs. Sensitive fields never enter, except yes/no filter flags in a restricted area.

### Dimensions

| Dimension | Grain | Notes |
| --- | --- | --- |
| `dim_date`, `dim_time_band` | Day; part of day (lunch, after work, evening, late) | Kenyan public holidays and school terms marked |
| `dim_city`, `dim_area` | City; neighbourhood | |
| `dim_category`, `dim_tag` | Taxonomy node; tag | |
| `dim_place` | Place **version** (slowly changing, with `valid_from`, `valid_to`) | From `places_history` |
| `dim_event` | Event version | From `events_history` |
| `dim_source` | Source version | Risk tier, reliability over time |
| `dim_user` | Pseudonymous user | Signup week, city, persona, consent flags. Removed within 14 days of account deletion. |
| `dim_crew` | Crew | Size band, age in weeks |
| `dim_occasion`, `dim_route`, `dim_model_tier` | Small lookups | |

### Facts

| Fact | One row per | Measures and keys | Kept |
| --- | --- | --- | --- |
| `fact_place_field_change` | Field change on a place | place, field, source, old and new value class, time | Forever |
| `fact_event_status_change` | Status change | event, from, to, detected by, time before start | Forever |
| `fact_venue_change` | Opening, closure, move, new menu | place, type, date | Forever |
| `fact_price_seen` | Price sighting | place or event, item, price, date | Forever |
| `fact_rating_snapshot` | Place × source × month | rating, count | Forever (purged with the source) |
| `fact_discovery_item` | Candidate | source, kind, confidence, decision, minutes to live, corrected later or not | Forever |
| `fact_verification` | Queue decision | reason, minutes waited, decision, staff (pseudonymous) | Forever |
| `fact_ask` | Finder request | parsed intent, category, area, level used, results shown, tapped, answered, cost, latency | Forever (no raw text) |
| `fact_interaction` | Tracked event | From `events_raw` | 24 months, then daily aggregates |
| `fact_plan` | Plan | occasion, size, minutes to lock, how it locked, Tilly pick won, any "pass" on the winner | Forever |
| `fact_pitch_vote` | Pitch × member (pseudonymous) | vote value, pitch source, hard-limit flag | Forever |
| `fact_booking` | Booking attempt | route, venue, minutes to reply, outcome, messages, re-plan used | Forever |
| `fact_payment` | Payment intent | purpose, amount band, outcome, seconds to result | 7 years |
| `fact_take` | Take | target, scores, verification level, voice or not | While the Take exists |
| `fact_notification` | Notification | type, channel, state, opened | 24 months |
| `fact_agent_run` | Agent run | agent, tier, tokens, cost, outcome | Forever |
| `fact_cost_daily` | Day × service | spend | Forever |
| `agg_demand_weekly` | Area × category × week | unanswered Asks, saves without supply | Forever |
| `snap_taste_daily` | User × day | taste vector | 12 months |

### Marts the product reads back

| Mart | Used by |
| --- | --- |
| `mart_quality_by_area` | Admin data-quality dashboard (coverage, freshness, duplicates) |
| `mart_cost_daily` | Admin cost dashboard and budget breakers |
| `mart_source_reliability` | Confidence scoring (weekly update of each source's score) |
| `mart_venue_reply_time` | Bookability in the Huddle score; booking timers (V1) |
| `mart_place_momentum` | Trending and "New this week" |
| `mart_funnel_weekly` | The metrics in `docs/product/13` |

## 14. Purge and deletion jobs (must exist before the beta)

| Job | What it does | Test |
| --- | --- | --- |
| Purge by source | Deletes every `place_field_values`, `place_ratings_external`, `place_review_excerpts`, `event_sources` and `place_sources` row from one source; recomputes winners; hides listings with no source left; rebuilds search columns; tombstones the warehouse rows | A drill on staging: purge the vendor source and show that no place page breaks |
| Review-text switch | Hides excerpts for a market at read time at once; a follow-up job deletes them | Flip the flag; no excerpt is served within 1 minute |
| Account deletion | Removes the account, sensitive rows, sessions, devices, drafts; removes or anonymises Takes by the user's choice; removes the pseudonym key so warehouse rows can no longer be linked; confirms within 14 days | Automated test on a fixture account |
| Data export | One file with everything held about the user | Automated test |
| Retention sweep | Applies every "kept for" rule in this file nightly | A report of rows removed per table |
