# pxparty1: a host lets a guest in, and guests are told

Status: finished
Ran as: opus, effort medium. Branch `claude/product-tonightly-build-2d1hfk`, from main 00cdd2d45. Parties stay switched off; the tests switch them on for themselves.

B1 and M2 are closed on the phone and the server. M1 is closed on the server. **Parties must stay off: the web still lacks its part (below).** No database step was needed.

## What changed

**B1, the phone.** The host's party page lists each guest: name, answer, plus-ones, and the answers to the host's questions. Each guest who waits has "Let in" and "Not this time".
- A tap shows at once, in the row and in the numbers. If it fails it is taken back, with a word under that guest.
- If the answer was lost on the way but the server took it, the list shows it as taken.
- Two hosts' phones: a tap never turns round a decision this phone had not seen. The host reads what happened.
- A guest who changed the answer, can't come any more, or left: the row says so, or goes with a line about it.
- The server allows a decision to be turned round both ways until the party is over. Taking off somebody already let in asks first, and says they may have seen the address already.
- Deleted accounts and people across a block with the host are not in the list or the numbers.

**M1, the notices.** All seven types the server writes are in `services/notify/src/catalogue.ts` with their words: wants to come, answered, accepted, refused, changed, message, called off. None carries an address, a door code, the host's words or an answer. Quiet hours, the person's own settings and blocks hold as for plans. A notice that no longer fits (let in, then refused) is not sent. A type that is missing from the list turns `api-written-types.test.ts` red.

**M2, calling it off.** One way: `cancelParty`, which the phone page now calls. It tells the guests who were let in, who wait, and who said maybe. The plan's own route for calling off, and the host leaving the plan, now refuse a party, because they told no guest. The page has no Undo, because it does not work for a party. The words after it name the guests who get no notice (they answered on the web). A guest's open page on the phone reads itself again every 15 seconds and when the person comes back to the app, so the address goes.

## Tests at the end

| What | Count lines |
| --- | --- |
| Whole phone app, once | `Test Files 195 passed (195)` · `Tests 3106 passed \| 2 skipped (3108)` (the 2 skips are older: screenshots and store graphics) |
| API: parties, plans-cancel, plans-restore, plans-late-close, plans-closed-place, plans-handover, plans-alone, guests/called-off; fresh database | `Test Files 12 passed (12)` · `Tests 208 passed (208)` |
| services/notify, database tests, fresh database | `Test Files 11 passed (11)` · `Tests 142 passed (142)` |
| services/notify, the rest | `Test Files 19 passed (19)` · `Tests 324 passed (324)` |
| services/notify, SQL tests | `total 27 checks, 0 failed, 0 files with problems` |
| Types (contracts, API, notify, phone) and lint of the changed files | clean |

Not run: the web app's tests, and the rest of the API's.

**Red without the change.** With the old source put back: phone `16 failed | 5 passed (21)`, API `9 failed | 21 passed (30)`, notify `34 failed | 9 passed (43)`, notify database `9 failed | 1 passed (10)`.
- Four new tests stayed green there, because they guard what already held: who may read the guest list, no address by any route, older news not sent, a guest's phone never asks for the list. Each was shown red by breaking its rule on purpose.
- Four tests of words and numbers test a new file (`logic/guests.ts`), so they cannot run without it.
- Not shown red one by one: single cases in the older files `policy.test.ts` and `every-notice-opens.test.ts` that passed before and after.

**Older tests changed, none weaker:**
- `off.test.ts`: with parties off, no party type may show at all (before, only the reminder was checked).
- `api-written-types.test.ts`: the listed gaps for parties are gone.
- `every-notice-opens.test.ts`: the seven types are listed exactly as having no web page yet.
- `policy.test.ts`: the helper gives the new party fact.
- `screens.test.tsx`: the page now asks for the party and then for its guests; both calls are checked.

## Done when

- B1 closed on the phone and the server, with tests: yes.
- M1 closed, with tests: yes on the server and the phone. On the web a party notice opens no page yet.
- M2 closed on the phone and the server, with tests: yes.
- Nobody who was not let in gets the address, by route, notice, link card or open page: tested on the server and the phone. The web page is the exception below.
- What the web still needs is listed: yes.
- Counts are here, it is pushed, no test runs any more: yes.

## What the web still needs

1. **Privacy, first:** `apps/web/app/(guest)/party/_components/GuestParty.tsx` reads again only while the guest waits. The open page of a guest who was let in keeps the address after a call-off until a reload. The server no longer gives it out.
2. The host's guest list, the decisions and calling the party off. Send `was` with each decision, as the phone does.
3. `webHref` in `apps/web/src/consumer/activity/model.ts`: a page for `party/<id>`. Then empty `NO_WEB_PAGE_YET` in `services/notify/test/every-notice-opens.test.ts`.
4. The web's plan page, if a party is opened there: calling off now answers 409 with "This is a party. Call it off on the party's own page, so your guests are told."

These are in one new row in `docs/OPEN-ITEMS.md`; the rows B1, M1 and M2 are gone.

## Known limits

- A guest who answered on the web without the app gets no notice. The host is told their names and tells them.
- A guest who switched these notices off gets none, though the host reads "Everyone who said Going or Maybe gets a notice."
- With no connection, an open page keeps showing what it last read, the address too.
- No page writes or shows the host's messages yet (M5), so the message notice leads to a page without the message.
- Seen, not changed: `party_reminder` still opens the plan page, which guests cannot open; it is queued in two places; and it does not reach guests who said maybe.
- `scripts/db-start.sh` stopped on this machine's Docker version, because a missing network prints an empty line. The network was made by hand; the script is unchanged.
- `STATUS.md` is not updated: it is not one of this session's files.

## Changed words, for the owner

**Notices** (title: text)
- Someone wants to come: "Otieno wants to come to [party]. Let them in?"
- A guest answered: "Otieno answered for [party]. See the guest list."
- You're in: "You're on the list for [party]. Open it to see where and when."
- Not this time: "The host couldn't fit you in for [party]."
- The party changed: "There's a new time / There's a new place / There's a new time and place / How many you can bring changed / Something changed for [party]. Open it to see."
- From the host: "There's a message for the guests of [party]. Open it to read."
- Party called off: "[Party] [day] is called off."

**Names in the notice settings:** Someone wants to come to your party · A guest answers your party · You're let in to a party · A host can't fit you in · A party changes · A host writes to the guests · A party is called off

**From the server**
- "That person isn't on the guest list any more." (was "That person hasn't answered this invite.")
- "They were already let in from another phone." · "They were already told no from another phone." · "They answered again. Have another look."
- "They can't come any more, so there is nobody to let in." · "This party is over."
- "The party is full." (was "The party is full. Raise the guest limit first."; no page can raise it)
- "This is a party. Call it off on the party's own page, so your guests are told."
- "A party that was called off stays off. Start a new one." (was "A party is brought back from its own page.")

**On the phone, the host**
- Guests · Let in · Not this time · Waiting for you · On the list · You said not this time · You had let them in
- "Nobody has answered yet. Share the link to invite people." · "Getting your guests…" · "We can't show your guests."
- "That didn't go through for Otieno." · "Otieno changed the answer: Maybe + 2." · "Otieno is no longer on the guest list."
- "Take Otieno off the list?" "They're told you can't fit them in. The address goes from their page, but they may have seen it already." Take off the list · Keep on the list
- "Call the party off?" "Guests with the app who said Going or Maybe get a notice, also those still waiting for you. The address goes from every guest's page. You can't undo this." Call it off · Keep the party
- "You called this party off. Everyone who said Going or Maybe gets a notice. The link no longer takes RSVPs."
- With web guests: "You called this party off. The guests with the app get a notice. Grace answered on the web and gets no notice. Tell this guest yourself."
- With nobody to tell: "You called this party off. Nobody had said Going or Maybe, so there was nobody to tell."

**On the phone, a guest:** "[Host] called this party off." · "No address for this one"

## What is left

The web part above, then M3 to M6. The switch stays off until then.
