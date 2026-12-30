# parties (B31)

**Status (30 Nov 2026): built and tested on `oracle/tonightly-parties`; in review.** A host makes a
private party in the app and shares the link. Guests answer on the web without the app. The
address and the venue stay hidden until the host accepts them.

## The setting

`PARTIES=on` switches parties on. Empty or anything else is off, everywhere. Off (`off.ts`): every address under
`/parties` answers 404 "No such endpoint.", a party's ID given to a plan route answers 404 "No such Plan.", `listPlans`
leaves parties out, and no party notice is written, sent or listed. Nothing is deleted. Tests: `test/parties/off.test.ts`.

## What a person sees

| Who | Sees |
| --- | --- |
| Anyone with the link (`partyPreview`) | Title, type, host's first name, date and time, the area only, cover, 18+, plus-ones, questions, RSVP deadline, how many are going. Never the address, the venue or a guest's name. |
| A guest before answering (`getMyParty?linkCode=`) | The same, as a signed-in guest. |
| A guest waiting for the host | Their own answer. Nothing else. |
| An accepted guest, going or maybe | The address, the venue, the host's messages, and first names of who is going if the host shows the guest list. |
| A guest who said "can't go", or was declined | Their own answer only. A declined guest cannot answer again. |
| The host | Everything: the link code, the guest list with every answer, counts, accept or decline. |

After a party is called off, guests no longer see the address or the venue (accepted guests can
still read the host's messages, so they can read why). Anyone the host has blocked, or who blocked
the host, sees nothing and hears nothing, whether or not they answered, and no longer takes a seat or
shows in "who's going".

## Routes (packages/contracts/src/parties.ts)

`createParty`, `listMyParties`, `partyPreview`, `getMyParty`, `updateParty`, `cancelParty`,
`rsvpParty`, `listPartyGuests`, `decidePartyGuest`, `listPartyMessages`, `postPartyMessage`,
`reportParty` (saved with a category and due times like every other report; a safety worry or harassment
added to an open report moves it up, and earlier words stay in the note, harassment gets its one-hour first look, and due times only get earlier).

## How it is built

- **A party is a Plan of kind `party`.** The host is the Plan's organiser. **Guests are rows in
  `party_rsvps` only, never `plan_members`.** So B09's Plan routes, Plan chat, votes and the member
  list can never show one guest to another. B09's `planPreview` and `joinPlan` already refuse party
  link codes.
- **The address is sealed** with the Vault contact key (`private.seal_party_address`) and read only
  through `private.party_address_for(plan, user)`, which applies the rule above in the database. The
  apps can never read the column. The venue follows the same rule in `read.ts`.
- **The first answer needs the link code.** Plan IDs are not secret enough on their own.
- **Approval:** with "approval needed" off, a going or maybe answer is accepted at once. "Accepted"
  is the host's decision and stays when the guest changes their answer. Switching approval off lets
  everyone waiting in, oldest first, inside the guest limit.
- **Changing the rules:** fewer plus-ones allowed trims answers above the new limit; turning 18+ on
  tells everyone coming (`what: ["age"]`). An unchanged date, time, address or RSVP deadline is not checked
  again and tells nobody. A changed deadline must be ahead and before the start; a new start must not
  come before the deadline. Guests whose plus-ones were trimmed are told (`what: ["plus_ones"]`).
  The answer of a guest told no is left as it is; it is trimmed, and they are told, when a host lets them in after all.
- **18+:** the invite says "18+, bring ID" and asks nothing. The host checks at the door (docs/product/09,
  J10). Someone who told us they are under 18 cannot say they are coming. `party_rsvps.confirmed_18_plus_at`
  holds ticks from older versions of the app; nothing needs it.
- **Capacity:** `maxGuests` counts accepted going guests plus their plus-ones, behind the party's lock. A guest whose
  account waits to be deleted keeps their places and their row until the day it goes (`stillHere` in `read.ts`), so
  nothing moves for anybody else and there is room if they keep it. What had not reached them (a no, fewer plus-ones,
  a call-off, whenever the host did it) goes out after they keep the account, and also when staff give a paused account
  back (`sendHeldPartyNews`). After the party only a no or a call-off still does. A block takes the answer away for good.
  Every way places come and go: `test/parties/places-stay.test.ts`.
- **Still waiting when approval is switched off** (there was no room): the guest's next answer counts as a first answer.
- **Answers close** at the RSVP deadline, or at the start if there is none.
- **Host messages** are `plan_messages` rows of kind `party_update`, not Plan chat. At most 10 a day
  per party.
- **Notifications** (rows in `notifications`, sent by B24): `party_rsvp`, `party_join_request`
  (host); `party_accepted`, `party_declined`, `party_message`, `party_updated` (time or place),
  `party_cancelled`, `party_reminder` (guests). Payloads hold IDs only.
  A new type needs its row in `services/notify/src/catalogue.ts`; `services/notify/test/api-written-types.test.ts` is red without it.
- **One way to call it off: `cancelParty`.** The plan route for calling off, and the host leaving, answer 409 for a
  party (`CALL_OFF_ON_ITS_PAGE` in `off.ts`; for the host leaving, inside `removeMember`, after who asks is known), because they would tell no guest. A party that is off stays off.
- **Deciding on a guest:** `was` is how the guest stood on the host's screen. If they stand differently now, the answer
  is 409 with what happened, and nothing changes. The same answer twice tells the guest once. A new decision drops
  the guest's earlier "You're in" or "Not this time" if it has not gone out yet (`dropOldDecision`). A no to somebody
  who had been let in carries `wasLetIn`, so it stays a line in their Activity also when they turned the notice off.
- **Called off before that no went out:** the no is dropped, because the party is off, so the guest gets the call-off
  instead (`letInAndNotToldNo`; `noNotSent` in the payload). Somebody who has the no, as a notice or as a line, does not.
- **The guest list** leaves out accounts that are gone (not those that wait to be deleted) and anybody across a block with the host.
- **Reminders:** `party.reminder` jobs, queued for the day before and 3 hours before, to the host and
  every accepted guest who is coming. A new time bumps `plans.state_version`, so old reminders do
  nothing.
- **Web guests' sessions** follow B09's rule, which counts Plans only: a party guest's session
  lasts 7 days from their last visit. B09 is asked to count party answers too (STATUS.md).
- **A host who deletes their account** calls off a party still to come (trigger in `b31_01`);
  everyone coming is told. A past party is left as it was.
- **Deletion:** B08's nightly sweep deletes guest answers, and clears the address and questions, 90
  days after the party. A guest's answer goes with their account, on the day it is deleted.
- **Out of search, feeds, Ask and the warehouse:** search and feeds read only places and events
  (B25). Migration `b31_01` narrows B32's export views: no party Plan, member, pitch, vote, result or
  `party_*` notification is exported, and a tracked event loses a party's Plan ID. Views of modules
  not built yet (bookings, payments, agent runs, Takes, visits) also carry Plan IDs: their owners are
  asked to keep party Plans out (STATUS.md). Tests: `apps/api/test/parties/privacy.test.ts`.
- **Visibility:** every party is invite-only at MVP. A public party goes through "Submit an event"
  (`modules/submissions`), so a person checks it like any event. "Friends of guests" is V1.

## Not built (V1, docs/product/09)

Co-hosts (the role exists; no route to add one yet), hidden guest of honour, waitlist when full,
chip-in, saving the guest list as a Crew, cover uploads.

## Tests

`apps/api/test/parties/`: `parties.test.ts` (every rule above, and the review round fixes), `privacy.test.ts` (no leak through
the API or the database; never in search, feeds or the warehouse; 90-day deletion), `f8-flow.test.ts`
(flow F-8, checked against B19's page types). pgTAP: `supabase/tests/b31_parties_submissions_test.sql`.
