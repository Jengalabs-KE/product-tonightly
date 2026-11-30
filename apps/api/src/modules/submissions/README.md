# submissions (B31)

**Status (30 Nov 2026): built and tested on `oracle/tonightly-parties`; in review.** Anyone signed in
can send us an event or a missing place: by form, link, pasted text, or (events) a poster photo.
Tonightly reads what it can, the person checks the fields, and a person on our team checks it
before anyone sees it.

## The flow (screen 46)

1. Optional, events only: `startPosterUpload` returns a one-time upload link and a `posterPath`.
   The app PUTs the photo there (JPEG, PNG or WebP, 5 MB at most).
2. `createSubmission` with `kind` (`event` or `place`) and a link, text, the poster, or nothing.
   It returns a **draft** with the fields read and a `missing` list.
3. `confirmSubmission` with the checked fields and `hasRights: true`. Events need a title,
   category, start and venue; places need a name, category and an address or area. The submission
   becomes a **candidate** in the verification queue, filed under the human-only `submissions`
   source. Its status goes to `in_review`.
4. The curator decides in the console (B21). A trigger copies the decision back (`accepted` or
   `rejected`; "hold" stays in review) and the person gets a `submission_decided` notification.

Also `listMySubmissions`, `getSubmission`, and `withdrawSubmission` (until decided; it leaves the
queue too).

## Rules

- **Reading needs the model provider, which has no key yet.** The default reader reads nothing and
  the person fills the form in. B28 plugs in the real reader with `setSubmissionReader()` from
  `reader.ts` at start-up. Whatever a reader returns is checked against the contract **field by
  field**; anything else is dropped, and reader flags are kept only if they are queue reason codes.
  A reader that fails or takes over 20 s reads nothing.
- **Every submission goes to a person.** Reason codes come from plan/03's "always human" list:
  `new_venue` (every place), `age_18_imagery` (18+ with a poster), `children`, `private_party_like`,
  `payment_to_personal_number`, `government_or_brand_claim`, `free_at_new_venue`,
  `paid_business_event_unknown_organiser`; otherwise `mid_confidence`.
- **Urgency:** an event starting within 48 hours is urgent and due within 2 hours; others are due by
  23:00 Nairobi time the same day (the next day after 21:00).
- **Candidate fields** use the names the console expects (`apps/admin/src/lib/queue.ts` on B21's
  branch). Evidence holds the text, link and poster path, never the person's ID.
- **Posters** live in the private `posters` bucket (migration `b31_02`) under
  `<user id>/<random>.<ext>`. Only the API (service key) reads them. A poster is deleted 30 days
  after the decision unless the person allowed reuse (B08's sweep), with the submission if it is
  withdrawn or the draft expires, and the next day if it was never sent.
- **Drafts** nobody sends are deleted after 7 days (`submissions.expire_draft` jobs).
- **Limits:** 8 submissions an hour and 20 a day per person; 10 poster uploads an hour.
- **Places** are kept in `place_submissions` (new in `b31_02`), events in `event_submissions` (B08).
  A place with the same name as one we list is matched (`candidates.match_id`) so the curator can
  merge it.

## Settings

Poster uploads use the API's existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (`apps/api/.env.example`).
Without them, `startPosterUpload` says uploads aren't on yet (503) and the rest works.

## Tests

`apps/api/test/submissions/submissions.test.ts`, with a fixture reader and a memory store.
pgTAP: `supabase/tests/b31_parties_submissions_test.sql`.
