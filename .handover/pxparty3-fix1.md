# pxparty3-fix1: never more people let in than a party has places

Status: finished

Ran as: the model set in the brief, effort medium. Started from 9bb9297c1. Parties stay off. No database step, no new kind of notice, no new package.

## The way chosen, and why

The places of a guest whose account waits to be deleted stay counted, and the guest stays on the list, until the account is gone. This way nobody is ever let in too many, no guest loses a place they were told they have, and no number or name moves for anybody; the other way (take the place back when the guest returns) would break a "you're in" with no notice to say so, and the count would first drop and then rise, which is a hint.

## What changed

- `parties/read.ts`, `routes.ts`, `jobs.ts`: one rule, `stillHere`, for the count behind the limit, the number on every page, the host's list and numbers, who is going, and who hears news.
- `privacy/routes.ts`: keeping an account takes the locks of the parties the person answered first. Once its day has come it can not be kept any more (403, "This account has been deleted.", the words sign-in already uses).
- What the host did while the guest was away (a no, fewer plus-ones, a call-off, a yes, a message) was dropped before. Now it goes out when the guest keeps the account. These are the notices that exist, in their own words.
- `blocks/routes.ts`: a block now takes the party's lock before it removes an answer, and the end of a block removes an answer that slipped in beside it. Before, such an answer could count again after the block.
- `rsvpParty`: a guest still waiting when approval is no longer asked answers as if for the first time: let in, or told how many places are left. The host hears it when they get in.
- Web guest page: one sentence for that waiting guest. Delete-my-account pages (web, phone, website): one sentence, shown only with parties on.

## Every way places come or go

| What happens | The places | Test (`places-stay.test.ts`) |
| --- | --- | --- |
| A guest asks for their account to be deleted | stay theirs, still on the list | yes |
| The guest keeps the account | nothing changes; they hear what the host did meanwhile | yes |
| The account's day has come | free, and it can not be kept any more | yes |
| Kept in the very second its day comes, beside an answer | one of the two has the place | yes |
| The host's account waits to be deleted, and is kept | every guest keeps theirs | yes |
| The host's account is gone | the party is called off (as before) | older test |
| A block, by host or guest | free for good | yes |
| The block ends | nothing comes back; the guest answers again, if there is room | yes |
| A block beside an answer on its way | the answer goes | yes |
| The host lowers the limit | who is in stays in; nobody new past it | yes |
| The host removes or raises the limit | new guests up to the new limit | yes |
| The host allows fewer plus-ones | places go down; the guest is told | older test, and one for a guest who was away |
| Two hosts let in two guests at once | one gets the place | yes |
| A no | free | yes |
| A no taken back | only if there is room; else the no stands and the host hears how many are left | yes |
| "Can't go" or "Maybe" | free | yes |
| Going again after that | counted again; refused if there is no room | yes |
| Approval switched off | those waiting are let in, oldest first, while there is room | yes |
| An account paused by staff, and given back | places stay, still on the list | yes |

220 random orders of these, each with up to three things at the same moment through two copies of the API: never more let in than places, no server error, and the link's page, the host's page and the host's list say one number after each order. "Never more" means: when a host lowers the limit below who is in, nobody new is added.

## What can still be guessed

- While an account waits to be deleted: nothing. The host, a second host, a guest and the link see exactly what they saw before (one test compares all of it).
- When the account is gone, the row leaves the list and the count drops. A block looks the same. So the host can guess "one of these two", not which. It happens around the nightly clean-up, or on its day.
- A guest or a second host who shares a block with somebody on the list sees a count that is higher than the names they see. That was so before; the count has to be true for the places left.
- A guest who is away does not answer the host's messages. Nothing says why.

## Changed words, for the owner

| Who reads it | Before | Now |
| --- | --- | --- |
| Web, a guest still waiting after approval was switched off | The address is only for guests Amani lets in. | The address is only for guests on the list. |
| Delete my account (web, phone, website, privacy page), only with parties on | (nothing) | Your answer to a party, with your first name, stays on its guest list until your account is deleted. |
| Somebody who tries to keep an account after its day | (it was kept) | This account has been deleted. |

## Tests run

API, `test/parties`, fresh database (171 migrations):

    Test Files  6 passed (6)
          Tests  99 passed (99)

API, privacy and block tests (`test/privacy`, `contract/privacy`, `contract/plsblock`, `contract/pxblock-places`), fresh database:

    Test Files  4 passed (4)
          Tests  106 passed (106)

Web, party tests, with the delete page's words and the link terms:

    Test Files  10 passed (10)
          Tests  214 passed (214)

Web, privacy pages:

    Test Files  11 passed (11)
          Tests  47 passed (47)

Phone, `src/features/party` and `deleteWords`:

    Test Files  7 passed (7)
          Tests  94 passed (94)

Website, `tests/app-privacy.test.ts`: `tests 30`, `pass 30`, `fail 0`.

Types of api, web and phone: passed. Lint of the changed parts of the three: passed. Types and lint of the website were not run (two sentences changed).

Red without their change:

- One test, for an account paused by staff, was added after these runs, so they count 19 and not 20.
- All five server files as they were: `Tests  12 failed | 7 passed (19)`.
- The other 8 guard ways that were right already. Each is red with its guard taken out: the limit check for guests who answered before and for the host's yes (`Tests  6 failed | 13 passed (19)`); the whole limit check and the removal at a block (`Tests  2 failed | 17 skipped (19)`); the wait for the host, and paused accounts left out of the count (`Tests  2 failed | 18 skipped (20)`).
- The party's lock, the check of the day and the removal at the end of a block taken out: `Tests  5 failed | 14 passed (19)`. The random orders are among them.
- Web and phone words: web `Tests  5 failed | 115 passed (120)`, phone `Tests  1 failed | 2 passed (3)`.

Older tests: none weaker. Three check the longer sentence. In the web's two party tests, one state has the new sentence and must not show the old one. The stand-in database of the web test knows the new part of a question.

One older API test about reminders was red in one run: the new file had left hundreds of jobs waiting in the shared test database, and ran first. The new file now clears its own jobs. Two whole runs after that are green, one with each file first.

One older phone test ("creates a party on the real route and opens it") was red once while three other test runs shared the machine. Alone, and in the last run, it passed. This work does not touch it.

## Done when

- 1 closed with tests: yes.
- 2 closed with tests: yes.
- A table of all ways, and a test for each: yes.
- At least 200 random orders with answers at the same moment: yes, 220.
- Counts in this file: yes. Pushed: yes. No test runs any more: yes.

## Known limits

- An account that waits to be deleted holds its places for up to 7 days and a night. The host can free them with "Not this time".
- A guest still waiting after approval was switched off is let in when they answer again, or by the host; not by themselves when room comes.
- No browser or phone was opened.
- The branch this session was assigned does not follow the repository's naming rule. It was used as assigned.

## What is left

- Two rows in `docs/OPEN-ITEMS.md`: the owner's choice about the name that stays on the list, and one minor.
- Landing, by the orchestrator. The review's words "For landing" still hold.
