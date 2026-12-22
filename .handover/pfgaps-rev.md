# pfgaps-rev: independent review of the pfgaps branch

Status: finished

Run as: the model and effort on the brief's lines (effort high as briefed; the session cannot confirm its own effort setting). The model name is left out because repo files name no vendor. No helpers or sub-sessions.

## Result

`.review/pfgaps-r1.md`: 0 blockers, 2 majors, 10 minors. Not clean.

1. **Delete-account words.** "Plans other people are in stay for them" is false when the others joined by the link: the plan is deleted and their page stops working. Shown on a local database.
2. **Vote totals.** The members' API still sends totals to a member who has not voted. Only the screens hold them back, so an old phone app still shows them. The gap is older than this branch, but the branch says one rule now holds.

No guest saw a total, name or choice that the rule forbids, in any plan state. Removed guests and old tokens are refused.

## What changed

Two files on this branch: `.review/pfgaps-r1.md` and this one. No code was changed.

## Tests

Clean reruns at `c4b35fbb`, on a local database built from all the migrations:

```
api, database   guests (with the new totals test)       Tests  98 passed (98)
api, database   votes, hidden votes, plans, slots        Tests  70 passed (70)
api, database   privacy, bookings, album                 Tests  72 passed (72)
contracts       all                                      Tests  282 passed (282)
mobile          src/features/plan                        Tests  138 passed | 2 skipped (140)
web             (guest), me/privacy, consumer            Tests  502 passed (502)
web             consumer/plan views                      Tests  391 passed (391)
review probe    not committed                            Tests  8 passed (8)
typecheck and eslint on the changed parts                no errors
```

## Done when

| Item | Met? |
| --- | --- |
| Hand-over of the branch read, diff reviewed | Yes |
| Guest cases: votes, open and decided plans, hidden votes, API and screen | Yes. The API was run; screens were checked by reading and by the view tests |
| Removed guest and old token | Yes, refused with 401 |
| Member against organiser on the booking link, every plan state | Yes. API run in 7 states; the link's own rule checked by reading |
| Old phone app with new API, and the reverse | By reading only, no old build was run |
| Each delete-account sentence against the code | Yes, one is false (finding 1) |
| Database and contract tests for the guest routes | Yes, all pass, with the new one |
| `.review/pfgaps-r1.md` written | Yes |

## Known limits

- Not run: the rest of the API suite, browser tests, a real phone, a live site. No screenshots.
- The live broadcast sending full counts to members was read in the migration, not watched on a socket.
- `scripts/db-start.sh` failed at first here: with this Docker version it tries to remove a network that does not exist. Making the network by hand first got past it. Not part of this branch.

## What is left

- Fix or decide the two majors, then a second review round.
- Nilay's call on finding 1: change the words, or keep plans that link guests are in.
- The branch assigned to this session has a vendor's name in it, which `CLAUDE.md` does not allow. I pushed only to it, as told. Land the commits without that name.
