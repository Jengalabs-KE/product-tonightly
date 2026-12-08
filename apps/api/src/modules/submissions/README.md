# submissions (B31)

**Status (30 Nov 2026): built and tested on `oracle/tonightly-parties`; in review.** Anyone signed in
can send us an event or a missing place: by form, link, pasted text, or (events) a poster photo.
Plansy reads what it can, the person checks the fields, and a person on our team checks it
before anyone sees it.

## The flow (screen 46)

1. Optional, events only: `startPosterUpload` returns a one-time upload link and a `posterPath`.
   The app PUTs the photo there (JPEG, PNG or WebP, 5 MB at most).
2. `createSubmission` with `kind` (`event` or `place`) and a link, text, the poster, or nothing.
   It returns a **draft** with the fields read and a `missing` list.
3. `confirmSubmission` with the checked fields and `hasRights: true`. Events need a title,
   category, start and venue; places need a name, category, an address or area, and the map pin
   (`lat`, `lng`), which the console needs to publish. The submission
   becomes a **candidate** in the verification queue, filed under the human-only `submissions`
   source. Its status goes to `in_review`.
4. The curator decides in the console (B21). Triggers copy the decision back (`accepted` or
   `rejected`) and the person gets a `submission_decided` notification. "Hold" stays in review; when
   the nightly sweep drops the held candidate after 7 days, the submission is closed as rejected and
   the person told; a rejected poster loses its reuse consent, so the 30-day deletion applies. A
   published event (B21's `event_sources` row, URL `candidate:<id>` or the ticket link, for
   submissions still in review) or a merge (`candidates.match_id`) is linked back to the submission
   (`event_id`, `place_id`). A published place is not linked yet (open item).

Also `listMySubmissions`, `getSubmission`, and `withdrawSubmission` (until decided; it leaves the
queue too).

## Rules

- **Reading needs the model provider, which has no key yet.** The default reader reads nothing and
  the person fills the form in. B28 plugs in the real reader with `setSubmissionReader()` from
  `reader.ts` at start-up. Whatever a reader returns is checked against the contract **field by
  field**; anything else is dropped, and reader flags are kept only if they are queue reason codes.
  A reader that fails or takes over 20 s reads nothing. **A reader never fetches the user's link
  from the API host** (that would be a server-side request to any address a user types); page
  reading belongs to Tilly's page reader with its own allow-list and network rules.
- **A user's word never outranks other data.** The `submissions` source is filed as `public_page`,
  so when a curator merges a submission into a listing, open data, partners and claimed venues keep
  winning each field (B08 `licence_rank`). Candidates carry no `status` and carry the person's city.
- **Every submission goes to a person.** Reason codes come from plan/03's "always human" list:
  `new_venue` (every place), `age_18_imagery` (18+ with a poster), `children`, `private_party_like`,
  `payment_to_personal_number`, `government_or_brand_claim`, `free_at_new_venue`,
  `paid_business_event_unknown_organiser`; otherwise `mid_confidence`.
- **Official ticket links only, and no personal pay route (T51, plan/18 section 2c).** A ticket link is
  kept only if it is an official event page (`officialTicketUrl`): WhatsApp, Telegram, phone, shortener,
  link-in-bio, social and number-carrying links are dropped and the queue row gets
  `payment_to_personal_number`. Asking to pay a person ("M-Pesa 07..", "send money to", "tuma kwa",
  "lipa kwa simu", "Till: 07..") gets the same code; a Paybill or business Till does not. Phone numbers
  are taken out of every event field kept on the candidate and the submission row (`safeEventFields`), and
  a link carrying a number is not kept in the evidence. Same rule as discovery's `privacy.py`
  (spaces, dashes, dots, brackets and slashes between digits). A draft stores no number either:
  `cleanDraftForStorage` works out `payload.personalPayment` from the raw words, then stores `text`, `link`
  and `extracted` with numbers removed; confirm reads that flag (`cleanConfirmedFields`).
- **Urgency:** an event starting within 48 hours is urgent and due within 2 working hours
  (09:00-23:00 Nairobi); others are due by 23:00 the same day (the next day after 21:00).
- **Candidate fields** use the names the console expects (`apps/admin/src/lib/queue.ts` on B21's
  branch); the area goes in `locality`. Evidence holds the text and each field quote (phone numbers
  removed, at most 600 characters, since publishing copies it to the listing's source), the link, and
  `poster_submission_id`, never the person's ID. Staff open the poster with
  `GET /staff/submissions/:id/poster` (a 10-minute link; each view is in `audit_log`).
- **Posters** live in the private `posters` bucket (migration `b31_02`) under
  `<user id>/<random>.<ext>`. Only the API (service key) reads them. A poster is deleted 30 days
  after the decision unless the person allowed reuse (B08's sweep), with the submission if it is
  withdrawn or its unsent draft expires (7 days), and the next day if it was uploaded but never
  attached to a submission. One poster can be in one submission only.
- **Drafts** nobody sends are deleted after 7 days (`submissions.expire_draft` jobs).
- **Limits:** 8 submissions an hour and 20 a day per person; 10 poster uploads an hour.
- **Places** are kept in `place_submissions` (new in `b31_02`), events in `event_submissions` (B08).
  A place with the same name as one we list in the person's city is matched (`candidates.match_id`) so the curator can
  merge it.

## Settings

Poster uploads use the API's existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (`apps/api/.env.example`).
Without them, `startPosterUpload` says uploads aren't on yet (503) and the rest works.

## Tests

`apps/api/test/submissions/submissions.test.ts`, with a fixture reader and a memory store.
pgTAP: `supabase/tests/b31_parties_submissions_test.sql`.
