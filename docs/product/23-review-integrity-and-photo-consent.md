# 23. Review integrity and photo consent

Date: 8 Dec 2026. Draft for the founder's review. Task T32 (`plan/17`, Must), placed in `plan/19` stage P0 (this document) and P2 step 2.4 (the photo rule in code).

**What this gives people.** A guest can trust that the Takes and reviews they read were not bought, moved or hidden by anyone's money. A person who appears in a photo on Plansy agreed to be there, or can get it taken down within 24 hours. A venue knows its own photos are credited and come down when it asks.

This document is the one rule for both. It does not change earlier rules; it gathers them and fills the gaps. Where an earlier document says the same thing, this one cites it:

- `docs/business/06-tiers-and-pricing.md`: "Money never buys trust." No tier changes star ratings, review order, the organic list, "checked today" status or the AI's group pick. Paid placement is always marked "Promoted".
- `docs/product/03-feature-catalogue.md` H14 and K14: promoted cards are labelled and never in reviews or group scoring.
- `docs/product/07-ai-concierge-and-agents.md` and `docs/product/22-habit-loop.md` (paid placement row): never in Tilly's picks, a group's shortlist, a trending list, a good-for chip or an alert's ideas.
- `docs/product/05-feeds-and-ranking.md`: undisclosed paid lists lead to removal.
- `docs/product/06-reviews-and-trust.md`: how Takes, trust, venue replies and moderation work.
- `docs/product/08-places-data-plan.md`: photos come from venue uploads and our users; a venue's site only with consent; no re-hosting of Google photos; no reviewer names or photos from vendors.
- `docs/legal/00-kenyan-rules-register.md`: the ODPC order of 4 Feb 2026 (KES 50,000 for using a professional's photo and name without documented consent). Never use a person's photo or name from discovery or vendor data.
- `docs/legal/04-community-rules.md` (photos you took; no face without agreement) and `docs/legal/05-takedown-policy.md` (the takedown route, 24 hours).

---

## 1. Review integrity: money never changes Takes or reviews

**The rule.** No payment, plan, promotion, deal, gift or request changes **which** Takes or reviews show, their **order**, their **score** or whether they are **removed**. That covers our own Takes, vendor review excerpts and third-party ratings on a place page. Paid placement is a separate, labelled card. It never sits inside reviews and never feeds a rating.

What the rule means in each case:

| Who or what | What it may not do | What is allowed |
| --- | --- | --- |
| **Venue plans** (Pro, Premium, any later tier) and booking fees | Change star ratings, review order, which Takes show, "New on Plansy", the removed-reviews notice, or any badge. | Paid tools that do not touch reviews (`10-venue-side.md`). |
| **Promoted cards** (H14, K14, V2) | Appear inside the Takes list, a rating, group scoring, Tilly's picks, a shortlist, Trending, a good-for chip, a collection or an alert's ideas. | A labelled "Promoted" card in feed slots only, at most 1 in 10 cards (`05`). |
| **Deals and offers** | Be offered in return for a Take, a rating level, or a change or removal of a Take. | A venue may post a deal on its page. A deal is never linked to reviewing. |
| **Creator payments** | Stay hidden. A paid creator list without a "Paid partnership" label is removed (`05`). A Take written for money is removed whatever label it carries, and is never kept in a Takes list or a rating. | A creator **list** (`05`) with a clear "Paid partnership" label. There is no labelled paid Take. |
| **Gifts or free meals for a Take** | Count as a normal Take. A Take written in return for a gift, a free meal or money breaks the rules and is removed. | A guest who got something free and was **not** asked to review in return may post, and must say so in the Take ("I was invited to a tasting"). |
| **A venue asking to remove a bad Take** | Get a true negative Take removed or hidden because the venue asks or disagrees. | One public venue reply per Take, labelled as from the venue (`06` G11). A report through the community rules, decided by our moderators. A legal notice through the takedown policy (`docs/legal/05`), decided by the founder and the legal adviser. |
| **Our own staff** | Edit, hide, move or remove a Take for a commercial reason, or because a venue is a partner, a customer or a friend. Review a venue where they have a conflict. | Moderation under the community rules, logged with the rule and the reason, with one appeal to a different person (`04`). |
| **Plansy itself** | Write a review for anyone, or change a Take's words or stars (`06` principle 3). | Tidy the author's own words when the author asks, before they post. |

**The only reasons a Take is hidden or removed:** the author deletes it; it breaks the community rules (`docs/legal/04`), decided by a person; or a valid legal notice under `docs/legal/05`. Low-trust Takes still show and weigh less (`06` G12); that weight comes from trust signals, never from money.

**What the reader sees.** Venue replies carry a "From the venue" label. Promoted cards carry "Promoted". Paid creator lists carry "Paid partnership" (never a Take). When we remove Takes for fraud, the place page says so for 90 days with no names (`06`).

---

## 2. Photo consent

### 2.1 Where photos on Plansy come from

There are only four sources. Any other photo is not shown.

| Source | Stored where today | Who may give it | Credit line shown |
| --- | --- | --- | --- |
| **The venue's own photos** | `place_photos` with `origin = 'venue'` | The claimed venue (owner or staff added to the claim, venue terms section 1). They confirm the photo is theirs to share. | "Photo: [venue name]" |
| **A venue's website images** | `place_photos` with `origin = 'link_only'` or `'venue'` | Only with the venue's agreement (`08`). See open question 1. | "Photo: [venue name], from [site]" |
| **Takes photos** | `take_media` | The Take's author. They took it themselves (`04`). | "Photo: [author's handle]". (No credit line for a former user is defined: see open question 7.) |
| **Partner feeds** | `place_photos` with `origin = 'partner'` | A partner under a written licence (`credit`, `licence` columns). | The credit the licence asks for |

**Never shown, whatever the source:** a photo copied from Google or a vendor (we keep links only, recommended off, `08`); a reviewer's or any person's photo or name from discovery or vendor data (`00` ODPC lesson); a poster without the owner's agreement (C-POS).

### 2.2 Venue photos: credit and takedown

- **Who may give them:** only a verified claim holder for that venue. A photo added before a claim is verified does not show.
- **What they confirm:** the photo is theirs to share, and any person who can be recognised in it (staff or guests) agreed (venue terms, promise 3).
- **Credit:** every venue photo shows its credit line (table above). Licence and source are kept in `place_photos.credit` and `place_photos.licence`.
- **Takedown:** the venue removes its own photos at any time from its page. Anyone else (a person in the photo, a photographer, the venue for a photo it did not add) uses the takedown route in `docs/legal/05`. **We act within 24 hours** (repo rule 1): hide first, then decide.
- **When a claim ends,** the venue's photos stay only if the venue says so at unclaim; otherwise they are deleted with the claim.

### 2.3 No identifiable person without consent

**Identifiable** means a person someone who knows them could recognise. Any one of these is enough:

- the face is clear enough to recognise (not tiny, blurred, turned away or cut off);
- a name tag, a caption, a tag or the Take's text names them;
- a distinctive mark (tattoo, uniform with a name, unusual clothing) together with the place and time points to one person.

The rule for each case:

| Case | Rule |
| --- | --- |
| **Friends at the table** | Allowed only if every identifiable person agreed to be posted. The author confirms this (section 3). |
| **Children** (under 18) | **Never** an identifiable child, even with the author's say-so. Plansy is 18+ and cannot check a parent's consent (`00` K11). Any report of an identifiable child: the photo is hidden at once and removed. |
| **Venue staff** | Staff are people. A photo where a staff member can be recognised needs their agreement. In a Take, the author confirms it; in a venue photo, the venue confirms it. Staff may still be named by first name from a name badge, for praise or plain facts only (`04`). |
| **Crowd shots** (a dance floor, a concert) | Allowed when no one in it is identifiable, or the identifiable people agreed. A crowd where faces are clear counts as identifiable. When in doubt, the author picks a shot without clear faces. |
| **The author themself** | Allowed. The author's own face is their choice. |
| **People from discovery or vendor data** | Never. No photo or name of a reviewer, chef, owner, DJ or performer from scraped, discovered or vendor data (`08`, `00`). A promoter's or venue's own submission with C-POS consent is the only route for a performer's image. |

### 2.4 Removal

| What happens | Result |
| --- | --- |
| **A person in a photo asks for removal** (Report on the Take, reason "personal data", or the takedown form) | The photo is **hidden at once** while a person checks, and removed **within 24 hours** if they can be recognised. The rest of the Take stays. We do not ask the person to prove they did not agree. The author is told which rule and may appeal once (`04`). |
| **The author deletes a photo or the Take** | The photo stops showing at once. The file is queued for deletion from Storage (`storage_deletions`, today). |
| **The author deletes their account** | **Target:** every photo they posted is deleted, also when they choose to keep their Takes as "former user". A kept Take keeps its words and stars, not its photos. **Today this is not true:** with `keep_takes`, the `take_media` rows stay, nothing is queued for the `takes` bucket, and readers still get the photos. Test 012 checks that they stay. See section 4 row P7 for what must be built. |
| **A venue unclaims, or asks for removal of its photo** | Removed within 24 hours (section 2.2). |
| **A legal notice** (copyright, privacy, defamation) | `docs/legal/05`, within 24 hours. |

---

## 3. The consent field on Takes photos

**Status: the consent field is a specification only (default `unset`). Not built yet.** P2 step 2.4 builds it (`plan/19`). No code or migration is written here.

### 3.1 What exists today (checked 8 Dec 2026)

- Table `take_media` (`supabase/migrations/20261130100600_b08_07_takes_social_messaging.sql`): `id`, `take_id`, `storage_path`, `dish_tag`, `created_at`, `updated_at`. No consent column.
- Read policy `take_media_read`: anyone who may see the Take sees all its photos (`private.take_visible`).
- API `apps/api/src/modules/takes/contract.ts`: `PhotoInput` is `{ path, dishTag? }`, at most 6 per Take, on `createTake` and `updateTake`. The `Take` response lists `photos: { id, path, url, dishTag }`.
- `apps/api/src/modules/takes/takes.ts` checks the path is in the author's own folder and that a dish tag holds no phone number or email. `views.ts` returns every photo of a visible Take.
- Reports (`ReportReason`) already include `personal_data` and `doxxing`. `ReportTargetType` is `take`, `comment`, `reply`, `user`: there is no way to report or remove **one photo**.

### 3.2 The field

| Item | Value |
| --- | --- |
| **Name** | `people_consent` on `take_media` (API name `peopleConsent`) |
| **Values** | `no_people`: no identifiable person is in the photo (food, drinks, the room, the author alone). `people_agreed`: identifiable people are in it and every one of them agreed to it being posted. `unset`: not answered. |
| **Default** | `unset` |
| **Who sets it** | The Take's author only, per photo, when adding it, and again when editing it. Staff never change the author's answer. Venues and other users never set it. |
| **Moderation hide (own state)** | A separate flag on `take_media`, `hidden_by_report` (or a status column of the same meaning), kept apart from `people_consent`. Only staff set and clear it. The author's answer never lifts it, and `unset` is never used as a moderation hide. A photo with the flag set is shown to no reader (the author sees "Hidden while we check a report"). |
| **Flag survives edits** | `updateTake` rewrites the photo list (`takes.ts:312-321`). It must keep the flag: match photos by `storage_path`, and carry `hidden_by_report` over to a resent photo. If a photo is removed and added again with the same path, the flag still applies, because the hold is kept in its own record keyed by Take and `storage_path` (not on the `take_media` row, which `updateTake` deletes and inserts again). The file is not queued for deletion while a hold is open. A staff decision to restore clears it; nothing else does. Limit: a new upload at a new path is a new photo and starts without the flag; a report on it is a new report. |
| **Required** | For every **new** photo, `createTake` and `updateTake` refuse a photo without `no_people` or `people_agreed` (HTTP 400, "Tell us who is in this photo."). |
| **A photo at `unset`** | **Not shown to anyone but its author.** The Take itself still shows, without that photo. The author sees the photo with "Only you can see this photo. Tell us who is in it to share it." |
| **Existing photos** | The P2 migration adds the column with default `unset` for every existing row. So every photo posted before 2.4 is hidden from others until its author answers. The app asks the author once, on their next open of the Take or their profile. (Before launch these are test and pilot photos only; repo rule 2 keeps real people out of fixtures.) |
| **Record** | Each answer is stored with time and the wording version of C-PHO (`docs/legal/07`). It is the author's statement, not the depicted person's consent; see open question 3. |
| **Report** | A report against a photo (new target type `take_photo`) with reason `personal_data` sets `hidden_by_report` on that photo at once, pending a person's decision within 24 hours. The author's answer to the consent question cannot lift it. |
| **Children** | `people_agreed` does not cover children. The chooser says so, and a child report removes the photo whatever the field says. |

### 3.3 The words the author sees

The exact words are C-PHO v1 in `docs/legal/07-consent-wording.md`. In short: "Who's in this photo?" with two equal choices, **No one I could recognise** (`no_people`) and **People who agreed to be posted** (`people_agreed`), and a line that photos of children are never allowed.

---

## 4. Where each rule is enforced

"Not enforced yet" means no code or test checks it today. Checked against the code on 8 Dec 2026.

| # | Rule | Where it is enforced today | What P2 2.4 or a later row must build | The test that will prove it |
| --- | --- | --- | --- | --- |
| R1 | Money never changes which Takes show or their order | By design only: the Takes list orders by time (`apps/api/src/modules/takes/views.ts`, `order by k.created_at desc`) and no Takes table holds a payment or plan field. No test. | Keep it so when promoted cards come (V2, `pbp118`/`pbp120`). | An API test: give a venue a paid plan and a promoted card; the place's Takes list and rating are byte-for-byte the same as before. |
| R2 | Money never changes a rating or score | By design only: rating weights come from trust (`services/trust/src/weight.ts`). No test. | Same as R1. | A trust-service unit test: weight inputs carry no plan, promotion or payment field; the type refuses one. |
| R3 | A venue cannot remove a true negative Take | Partly: venues have no remove route; moderators decide reports (`apps/api/src/modules/takes/moderation.ts`). Reason `venue_dispute` exists. No test that a venue dispute alone never removes. | Nothing new to build. | A moderation test: a `venue_dispute` report with no other rule broken leaves the Take `live`. |
| R4 | One labelled venue reply per Take | Enforced: `venue_replies.take_id` is unique; 48-hour edit window (`editableUntil`). | Show the "From the venue" label in every client. | Existing reply tests; add a UI snapshot of the label. |
| R5 | No Takes for gifts, pay or pressure | Partly: report reason `incentivised` exists; owner and staff conflict check on create (`venueConflict` in `takes.ts`). Gift disclosure is not enforced yet. | A "I got something free" switch on the Take form that adds a visible note (later row, not 2.4). | An API test: a Take with the gift switch shows the note to readers. |
| R6 | Paid creator content is labelled | Not enforced yet (creator lists are not built). | With creator lists. | A test that an unlabelled paid list cannot be published. |
| P1 | Venue photos only from a verified claim, credited | Partly: `place_photos` has `origin`, `credit`, `licence`; the venue upload in the web app runs on a mock (`apps/web/app/(venue)/_mock`), and no API route exists yet. Credit display not enforced yet. | P2 2.4: the venue photo route checks a verified claim and writes `credit`; every client shows the credit line. | An API test: an unverified claim cannot add a photo; a verified one can, and the response carries the credit. |
| P2 | No re-hosted Google or vendor photos; no person's photo from discovery or vendor data | Partly: vendor import strips reviewer names and photos (`08`); `place_photos_read` hides rows from switched-off sources. | P2 2.4: venue-site images only with the venue's agreement (open question 1). | The existing vendor-import tests, plus a 2.4 test that a `link_only` photo needs a consent record. |
| P3 | Takes photos only from the author's own upload | Enforced: path must be in the author's own Storage folder (`checkPhotoPaths`, tested in `photos.test.ts`). | Nothing new. | Existing `photos.test.ts`. |
| P4 | No identifiable person without consent; the consent field | **Not enforced yet.** `take_media` has no consent column; every photo of a visible Take shows. | P2 2.4: add `people_consent` (section 3), require it on new photos, hide `unset` from others, migrate existing rows to `unset`, store the C-PHO version. | API tests: (a) a new photo without the field is refused; (b) an `unset` photo is returned to its author and not to another user or anon; (c) after the migration, an old photo is hidden from others. A database test for the read policy. |
| P5 | One photo can be reported and hidden at once | **Not enforced yet.** Reports target the whole Take. | P2 2.4: target type `take_photo`; a `personal_data` report sets `hidden_by_report` on the photo at once (today a `personal_data` report hides a Take only when its text holds a phone number, `moderation.ts:176-179`); a moderator removes or restores it within 24 hours. | A moderation test: reporting one photo hides that photo only and leaves the Take `live`. |
| P6 | Author deletes a photo or a Take | Enforced: removed rows queue the file in `storage_deletions` (trigger `take_media_storage_delete`). | Nothing new. | Existing deletion tests (`supabase/tests/012_deletion_test.sql`). |
| P7 | Account deletion removes all photos, even on kept Takes | **Not enforced: kept-Take photos stay public, and test 012 checks that they do.** With `keep_takes` the `take_media` rows stay and no trigger fires (`supabase/tests/012_deletion_test.sql:127-131` says they are "not deleted ... and not queued"). The folder is queued with `from_table 'users'` (`20261130101800_b08_19_review_deletion.sql:151-152`), which the worker maps to the `avatars` bucket (`apps/api/src/worker/handlers.ts:19`), so files in the `takes` bucket are never deleted. Readers get every photo with a fresh signed link (`views.ts:116,133,152`). | **Must build (P2 2.4 or a deletion fix):** (a) delete the `take_media` rows of kept Takes, or queue the folder in the `takes` bucket too; (b) change test 012 to match; (c) **stop returning the raw `path` to readers.** Each `path` starts with the deleted user's ID, so it links all of that person's former-user Takes. Return only the signed `url`. (c) is a code change, not made here. | A database test: after deletion with `keep_takes`, the kept Take has no photos and nothing is left in the `takes` bucket. An API test: a Take response to a reader has no `path` field. |
| P9 | A moderation hide cannot be lifted by the author | **Not enforced yet.** No moderation state exists on `take_media`. | P2 2.4: the `hidden_by_report` flag (section 3.2); `updateTake` keeps it across a resent photo list. | API tests: (a) report a photo, then the author answers `people_agreed`: the photo stays hidden from readers; (b) the author resends the photo list, or removes and re-adds the same path: still hidden; (c) only a staff action clears it. A database test for the read policy. |
| P8 | Takedown within 24 hours | Process only (`docs/legal/05` internal procedure). | The takedown drill (T21). | The drill's timed record. |

---

## 5. Open questions for Nilay or the advocate

1. **Venue website images (Nilay).** `plan/17` T2 says "venue websites' own images (credited, removed on request)", which reads as use first, remove on request. `08` says "venue site (with consent)". This document follows `08`: ask first. Should P2 2.4 copy site images before a venue agrees? Recommendation: no; use them only after a claim or a yes to a message. If Nilay wants the T2 reading, `08` needs a matching edit (another task owns it).
2. **Consent by the author (advocate).** Under the Data Protection Act s.32, can we rely on the author's statement that the people in a photo agreed, or must we hold each person's own consent? Our view: the author's statement plus fast removal on request is what similar apps do; the advocate should confirm against the ODPC recorded-media guidance (`00` G6).
3. **Legal basis for photos of people (advocate).** Is a guest's photo of friends in a Take "consent" or "legitimate interest" for Plansy as host? This decides the privacy notice wording.
4. **Staff in venue photos (advocate).** Is the venue's promise that staff agreed enough, or should the venue terms require written staff consent?
5. **Existing photos (Nilay).** Hide every pre-2.4 photo until its author answers (this document), or show them and ask? Recommendation: hide; there are only test and pilot photos today.
6. **Face detection (Nilay, later).** An on-device check that suggests "Looks like there are people in this photo" before the author picks. Free on-device tools exist; not in 2.4.
7. **Photos on kept Takes (Nilay).** When a person deletes their account but keeps their Takes, should the photos go too (this document's target, recommended), or stay? If Nilay chooses to keep them, the credit would be "Photo: a former Plansy user", the privacy notice line "no name or photo" (`docs/legal/01:143`) would be wrong and must change, and the raw `path` still must not be returned.
