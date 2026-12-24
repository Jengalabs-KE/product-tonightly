# takes (owned by B30): Takes, trust and moderation

People post Takes (reviews) that others can trust. This module holds every rule-carrying write for
Takes, reactions, comments, venue replies, reports, the moderation queue, notices and appeals, and
custom tags. The rules themselves (limits, criteria, weights, trust score, fake-review patterns,
phone-number checks) live in `services/trust`, a pure TypeScript package with its own tests.

Specs: `docs/product/06-reviews-and-trust.md`, `plan/02-data-model.md` section 8,
`plan/03-ai-and-agents.md` section 10.3, `docs/product/12` (privacy).

## Run the tests

```bash
cd apps/api
npx vitest run --config src/modules/takes/vitest.config.ts        # 94 tests, own database tonightly_b30 (built first, about 20 s)
TEST_DB_REUSE=1 npx vitest run --config src/modules/takes/vitest.config.ts   # reuse it
pnpm --filter @tonightly/trust test                               # 59 rule tests, no database
supabase test db --db-url postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b30   # pgTAP, incl. b30_takes_test.sql
```

`TAKES_DEBUG=1` prints server errors the tests hit. The shared `postgres` database is never touched.

## What it does

| Rule (docs/product/06) | Where | How |
| --- | --- | --- |
| 5 Takes a day | `takes.ts` createTake | Rolling 24 hours, deleted Takes counted, the author's row locked so two posts at once cannot slip past. 429 with the wait in `retryAfterSeconds`. Live value: `app_config` `takes.limits`. |
| 1 per place or event per 30 days, edits allowed | createTake | 409 "Edit that one, or post a new one from <date>". Takes the author deleted (Undo, Delete) do not count, except one deleted while hidden or removed (its 30 days still run), or while a person's or a venue's report on it is open or being reviewed (until the report is closed); each has its own message. Reports the system files do not count. |
| Criteria by venue type | `services/trust` criteria | Restaurant: Food, Service, Vibe, Value. Bar, lounge, club: Drinks, Service, Vibe, Value. Event: Performance, Crowd, Venue, Value. Anything else: Experience, Service, Vibe, Value (assumption). Authenticity optional for all. Half steps 1 to 5. `GET /criteria` tells the composer. |
| Owners and staff cannot review their own venue or close competitors within 1 km | `shared.ts` venueConflict | `venue_staff`, the claimant (`places.claimed_by`), a verified `venue_claims` row. Competitor: same top-level category within 1 km. Events at their venue count too. |
| Verification V1 location, V2 booking | `takes.ts` bestEvidence | V2: a booking at the venue confirmed by the venue or the desk (never "confirmed by you"), not cancelled, its time passed, in the last 30 days, made by the author or by a Plan they joined and said "in" to before the booked time, and backing no more Takes than the party had seats. V1: a passed location check at the venue in the last 7 days (for an event: during the event), while the location consent stands. Evidence holds the booking ID or the check result only. An edit can lift the level, never lower it. V3 (receipt) is V1 scope. |
| Location check stores only the result | `POST /location-checks` | Needs the location consent. Within 150 m plus the phone's accuracy (at most 100 m), while open. Unknown hours pass (most listings have none yet; `takes.location_check.unknown_hours_pass`). Only a passed result is kept, for 7 days; a failed one is not stored; the position never is. |
| Weights | `services/trust` weight | Stored on the Take: unverified 1×, location 2×, booking 3×, receipt 3×; × 0.25 for accounts under 30 days. Trust is never stored on a public Take (Takes are public; the trust score is internal): the rating applies a trust share instead, 1 at trust 0.5 or more, less below, 0 under the trust line (0.2, `ranking.quality.min_author_trust`), so a Take counts at most 3×. Low-trust Takes still show. |
| Place stats | migration trigger | `place_stats` refreshes on every Take write, whichever path writes: weighted rating (null under 5 live Takes = "New on Plansy"), criteria averages, counts by level, the 1–5 spread, tags from Takes into `place_tags`, removals for fraud in 90 days. |
| Ratings shown | `GET /places/:id/ratings` | Separate rows: Friends (people you follow) and Plansy with count, verified share, spread and criteria. "New on Plansy" under 5. "We removed X reviews for breaking our rules" for 90 days. Plus `outside` (plan/19 row 2.7, `outside.ts`): the one outside rating from `private.place_vendor_ratings`, which applies every switch (vendor sources off by default, source paused or opted out, market off, place not live). It carries source label, number, count, "via", checked date, an https link and up to 5 excerpts, only while the review-text switch is on, each with text, stars and date and the fixed credit "A Google Maps reviewer", never a name. Null when switched off. And `reviewsLink`: "Read reviews on Google Maps" from a Google place ID stored as `place_external_ids.system = 'google'` while the `google` source is not paused or opted out; no other ID is sent to Google, and no Google API is called. Clients show it when there is no outside row. Both fields are optional to clients. Outside numbers never change the Plansy or Friends rows. |
| Tags and custom tags | `takes.ts` resolveTags | Shared slugs must be on the list. Typed tags are cleaned (no digits runs, emails or odd characters); one matching a shared tag counts as it; the rest wait in `takes.custom_tags`. A moderator can add one to the shared list once 10 different people used it; it then moves into `takes.tags` everywhere. Rejected ones are dropped. |
| Photos | createTake, updateTake | Uploaded by a one-time signed link (`POST /me/uploads`, system module). Paths must be in the author's own folder of the `takes` bucket (`<user id>/<file>.jpg|png|webp`). Up to 6. They show in the order the author sent them, also after an edit. Readers get a short-lived signed read link per photo (`url`); only the author also gets its `path`. A photo on a Take kept after its author's account went has a new random name (migration `pxeight_01`); the worker moves the file (`kept-photos.ts`), and until then it has no link. |
| "Did you go?" | `didyougo.ts` | `GET /me/did-you-go` gives the one Plan to ask about now: you said "in", it is decided, its time started 3 hours to 7 days ago, you have not answered, posted a Take from it, or opened the push "How was it?" for it. `POST /me/did-you-go/:planId/seen` once the app showed it: never asked again. The answer itself goes to `PUT /plans/:planId/night/went`. "Shown" is an in-app `notifications` row (`did_you_go:<plan>`, state `opened`, no content): not in Activity, not counted towards push caps. |
| Dishes and "Popular here" (T31) | `takes.ts` cleanDishes, getPopularDishes; migration `pt31_01` | A Take names up to 3 dishes or drinks (`dishes`), tidied, each once, no phone numbers, emails or listed words (400 without repeating them). `GET /places/:placeId/dishes` ranks dishes by how many Takes name them (a photo's dish tag on the same Take counts once), from `private.place_popular_dishes`: a live place with no takedown, live Takes not under a takedown, authors whose Takes are for everyone and who are not suspended, and only dishes two different people named. Names and counts only, never who. |
| Reactions | `social.ts` | Yummy, Helpful, Found it for anyone; Want to go, Happy you went, Love your writing for mutual follows. Not on your own Take. |
| Comments | `social.ts` | Anyone may comment; only the Take's author replies, one level deep. Up and down votes by others (counts kept by a trigger). The author can switch comments off. |
| Venue replies | `social.ts` | The claimed venue's owner or manager, one per Take, editable for 48 hours from the first reply (deleting and posting again keeps that window; `takes.venue_reply_until`). No phone numbers or emails, nothing offered for a changed review. The author is notified. |
| Phone numbers hidden until checked | `shared.ts` autoHide | A Take or comment with a phone number (also spaced out digit by digit, or with o, l or I for 0 and 1) is `hidden_pending` at once, with a system report and a notice. The author edits the number out and it comes back, but only while the system report is still open and no moderator has acted on it: a report a moderator hid or picked up stays, and so does the hide. A moderator who dismisses the report brings it back too. Emails are reported, not hidden. |
| Abusive and sexual words hidden until checked (pp46, Apple 1.2) | `shared.ts` autoHide | The same hold for listed abusive or sexual words (`services/trust/src/abuse.ts`): a Take, comment or author's reply with one is `hidden_pending` at once, with an `auto_abusive_text` report (harm) and a notice that gives the true reason (`private.pp46_auto_notice_text`, migration `pp46_01`), never the words. A held comment or reply sends no "new comment" notification. The author edits the words out of a Take and it comes back; a comment is deleted and posted again. Each automatic hold (phone number, words) has its own report and notice, and the item comes back only when every hold is cleared. A custom tag or dish name with a listed word is refused with a 400 that does not repeat it. A user report for hate, sexual content or a threat on an older post with listed words hides it at once. |
| Fake-review patterns v0 | `services/trust` patterns | Bursts from new accounts, two accounts on one device, three on one network, copied text, mentions of rewards. A flag files one report for a person; it never hides. Device and network are stored only as keyed hashes in `take_signals`, 90 days. |
| Reports and the queue | `moderation.ts` | Report a Take, comment, reply or person. Category and due time from the reason: harm 24 h with a first look within 1 h, fraud 72 h, spam 48 h, venue disputes 7 days, safety 24 h, legal 24 h (founder only). One open report per person and item: anything they add later goes into its note, and nothing is dropped or cut. A full report (about 3,800 characters; 6,000 for words about harm) is answered 409, so the person knows the last message was not added. |
| Decisions | staffDecideReport | Moderator or founder. The decision carries the queue item's `version`; it is refused (409) if the report changed since it was read. It settles another report on the item only when the decision lists it in `alsoRead` with the version that was on screen, and it has not changed since. A removal or suspension settles every listed report except legal, safety, phone-number and listed-words ones; a dismissal or warning settles only listed reports of the same kind. A hide is not the end of a case: its reports stay in the queue as "reviewing" (and the author cannot delete the Take) until someone removes, restores or dismisses. Nothing is put back live while its text holds a phone number or listed words, unless a person ruled on that automatic report itself (now, or earlier for the same text). A moderator cannot decide a report they filed, or judge the appeal on it. A dismissal brings a hidden item back once no case holds it. A removal supersedes an earlier hide (its appeal closes; the author appeals the removal). A hide is refused on a removed Take. Removed comments, and comments under review, cannot be deleted by their author. Every decision keeps whose post it was about (`moderation_actions.target_author`, no foreign key so it stays out of the person's data export; cleared when the account is deleted), so the trust record survives a deleted comment or reply. Nothing is put back on its own while a moderator holds it: a hide under review, or a hide or removal decided (also in the admin console) and not undone (`private.b30_held`). Legal reports are the founder's, also when a moderator tries another category. Reports on a deleted item close by dismissing them. A moderator cannot decide about their own post; only the founder suspends staff or lifts a staff suspension. Removed Takes cannot be deleted by their author. Logged in `moderation_actions` and `audit_log`. Fraud removals, warnings and suspensions lower the author's trust at once. |
| Notices and one appeal | migration trigger, appealNotice | Every hide, removal, warning or suspension tells the author why in plain words and offers one appeal for 30 days. Notices come from a trigger on `moderation_actions`, so a decision made in the admin console (B21) tells the author too, and is linked to its report so the appeal reaches it. Suspended people can still read their notices and appeal. Another moderator judges the appeal (the founder may judge any). Overturned puts the item back unless a later decision stands against it. The author never sees which staff member judged. |
| Trust score v0 | `trust-sweep.ts` | Account age, verified Takes, history, helpful marks from others, upheld reports, fraud removals, open pattern flags, report accuracy. Nightly for everyone (`runTakesNightly`), and at once after a decision. Weights follow. |
| Safety reports | createTake | `isSafetyReport` keeps the Take live, marked, and queues a 24-hour check. |

## Hand-over to B09 (one line each)

1. **Route table** (`src/app.ts`): until the routes move, add `mountTakes(app, deps)` from
   `./modules/takes` in `buildApp`, after `mountRoutes(...)`. Or, the final form: move `contract.ts`
   to `packages/contracts/src/takes.ts` unchanged, spread `takeRoutes` into `routes`, add the five
   limit classes in `TakeLimitClass` to `LimitClass` and `TAKE_CLASS_LIMITS` to `CLASS_LIMITS`,
   spread `takeHandlers` into `allHandlers` (replace `takeHandler` with `handler`), and delete
   `binder.ts` and `test/helpers.ts`'s client in favour of the typed client.
2. **Dependency** (`apps/api/package.json`): `"@tonightly/trust": "workspace:*"`; then the imports
   `../../../../../services/trust/src` become `@tonightly/trust`.
3. **Worker schedule**: run `runTakesNightly(deps)` (exported from `./modules/takes`) once a night,
   after the retention sweep (03:30 Nairobi).
4. **Tests**: add `src/modules/*/test/**/*.test.ts` to the API's vitest `include`, or keep this
   folder's own config; B09's `coverage.test.ts` then needs the Takes routes in `routes` (step 1).

## Decisions made here (for review)

1. Rolling 24 hours for "5 a day", not the calendar day: simpler and fair across midnight.
2. Unknown opening hours pass the location check (a switch in `app_config`), because most listings
   have no hours yet. Closed hours fail.
3. The "general" criteria set (Experience, Service, Vibe, Value) for places that are not food,
   drinks or nightlife.
4. Fraud removals count in the trust score once (not also as an upheld report).
5. A removed venue reply is deleted; the venue may post again inside the first reply's 48 hours.
   An overturned appeal cannot bring the old text back.
8. Under the trust line (0.2) a Take counts for nothing in the rating, as in B25's ranking; above it,
   less than full weight up to trust 0.5.
9. A report again by the same person with a more serious kind of reason moves the report up the queue, however old the first one is (dispute, fraud, spam or other, safety, harm, legal). The other reason and its words stay in the note, and due times only get earlier. A legal notice stays the founder's whatever is added.
6. Comments go one level deep: the author replies to a comment; nobody replies to a reply.
7. "Reviews from people with no location history near the venue" is not checked in v0: we keep no
   location history by design.
