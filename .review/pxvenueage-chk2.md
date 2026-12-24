Round: 2
Findings: 4
Blockers: 0
Majors: 0
Minors: 4 (2 old ones already on main, 1 in a note, 1 about landing)
Tests: fail (2 old advisory tests, the same on plain main; everything else passes)

Checked: branch `pxvenueage-fix1-dolg8i` at `fdb2a9d02`, merged with `origin/main` at `1c6f4ed8b`. **No clash in any file.** The merge is pushed on this review's own branch as `2063f4e13`.
Reviewer: a session that did not write the code. Made-up data on throwaway local databases only. No product code was changed.
"Seen" means I ran it through the server. "Read" means from the code only.

**The major is closed and nothing blocks landing.** Land it as one squashed commit (finding 4).

## Is the major closed?

Yes. The first review found that, landed alone, the branch made a missing age answer block more plans.

- pxanyage is on main now, and the branch holds it. A missing answer blocks nothing (seen, below).
- The test and the `STATUS.md` line now follow decision 60. All 8 pairs of limits are also tested with two people who said nothing: the event can be picked.
- The new tests catch the faults. With main's `places/routes.ts`: 1 of 21 fails. With the venue's limit taken out of the plan rule: 6 of 21 fail.
- The first review's minors 2, 3 and 5 are closed too. Minor 4 is finding 4 here.

## Does the venue's limit hold on every path?

An event with no limit of its own, at an 18+ venue (21+ for the event page and list):

| Path | Nobody said anything | Someone said they are under 18 | |
|---|---|---|---|
| Organiser picks | Allowed | Refused, "doesn't fit everyone's needs" | Seen, venue listed and hidden |
| The vote decides at the deadline, simple and older flow | The event wins | The other place wins | Seen, venue listed and hidden |
| Change of place after the decision | Allowed | Refused | Seen |
| "We decided in the chat" | Allowed | Refused | Seen |
| "It's on" on an "I decide" plan | Allowed | Refused | Seen, venue listed and hidden |
| Booking the event's venue, when someone says it after the decision | Allowed | Refused | Seen |
| Event page and event list, signed in and through our web server | Shown, 21 on the page | Not opened, left out | Seen, venue listed and hidden |
| Event's buzz, its Takes list, saved list | Shown | Not opened, left out | Seen, venue listed and hidden |
| A Take on the event, opened alone or in a person's list | Shown | Left out when the venue is listed. **Shown when it is hidden** | Seen, finding 1 |
| Thing to do at the venue | Shown, 18 | Not opened | Seen. Nobody sees it when the venue is hidden |
| Search, feeds, Ask | Shown with the flag | Left out | Read, and covered by existing tests. An event at a hidden venue is not in them |
| Trending, alerts, pushes, parties, repeat | Shown | Left out or refused | Read, and covered by existing tests |

Nobody is asked an age on any of these paths. In every refusal I saw, the group is not told whose answer it was or that it was about age.

## Findings

1. **[minor, old] A Take on an event at a hidden 18+ venue is still shown to someone who said they are under 18.** `apps/api/src/modules/takes/views.ts:39`
   - Seen, the same on plain main. It is the gap this branch closed for the event page and list: the limit is read as the visitor, who cannot read a hidden venue.
   - Small: the event itself stays closed to them, and they cannot plan or book it. With the venue listed, the rule holds.
   - Fix: look the limit up on the service connection, as this branch does with `adultIds`.
2. **[minor, old] A plan option loses its "18+, bring ID" label when the event's venue is hidden after it was suggested.** `apps/api/src/modules/pitches/routes.ts:93` and `apps/api/src/modules/guests/routes.ts:217`
   - Seen in the app's list of options and on the guest page, the same on plain main. Only the label is lost: the plan rule still refuses the pick when someone said they are under 18.
   - Today's trending events can lose the label in the same way (`apps/api/src/modules/places/today.ts:227`, read). Someone who said they are under 18 is still not shown them.
3. **[minor] One known limit in the fix's hand-over is wrong.** `.handover/pxvenueage-fix1.md`, "Things to do at a hidden venue".
   - Seen: a thing to do at a hidden venue is not listed for anyone, so there is no gap there and nothing for Nilay to decide.
4. **[minor] Land as one squashed commit.** Old commit `ee88c297f` holds ignored files (package links and a database log). The next commit takes them out. The first review searched the log and found no secrets.

## The new code

`apps/api/src/modules/places/routes.ts`, the only product file changed:

- The event page reads the event as the visitor first, then only the limit on the service connection. An event the visitor may not see still answers "not listed".
- The limit can only get stricter: the higher of the two counts, and a missing one is skipped.
- The event list does the extra look-up only for someone who said they are under 18. Their list can come back a few short, as the hand-over says.

## Tests

On the merge. The API is the only package this branch changes.

```
API, all tests, part 1 of 3   Test Files  57 passed (57)   Tests  798 passed (798)
API, all tests, part 2 of 3   Test Files  57 passed (57)   Tests  822 passed | 9 expected fail (831)
API, all tests, part 3 of 3   Test Files  57 passed (57)   Tests  780 passed (780)

API modules, each with its own settings
advisory           Tests  2 failed | 37 passed (39)
ask                Tests  145 passed (145)
consents           Tests  31 passed (31)
editorial          Tests  6 passed (6)
freshness          Tests  20 passed (20)
seen               Tests  20 passed (20)
takes              Tests  154 passed (154)
whatsapp           Tests  101 passed (101)
whatsapp offline   Tests  39 passed (39)

huddle engine      Test Files  20 passed (20)   Tests  275 passed (275)
```

- **The 2 failures are old.** Plain main at `1c6f4ed8b` gives the same `Tests  2 failed | 37 passed (39)`. Both are "Let Tilly pick" tests in `src/modules/advisory/test/tilly.test.ts`. They need a small fix on main, apart from this branch.
- Type checks: API clean, huddle engine clean. Lint of the two changed code files: clean.
- These ran at about 06:00 in Nairobi. The old evening failure in `plans-late-close.test.ts` did not show and was not looked into.
- Not run: web and phone tests, as no code changed there.
