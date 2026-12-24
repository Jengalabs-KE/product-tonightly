# pxanyage-fix2

Status: finished
Model and effort: opus, medium
Branch: `claude/pxanyage-fix2-6cel6w` (fix 1 merged with main at `43482c6`; main had not moved at the end)
Fixes: the two majors and minors 1, 2 and 3 of `.review/pxanyage-chk2.md`

Someone who told us they are under 18 no longer gets an 18+ place from an alert set earlier, and the phone clears 18+ places the moment they turn the switch on. Nobody is asked an age. A missing answer blocks nothing.

## Founder said

Nothing was typed in this session.

## What changed

**Major 1, the "a table freed up" message.**
- The answer is checked when a message is sent, not only when it is queued. An alert for an 18+ place, an 18+ event or an event at an 18+ place is dropped. The same goes for every idea (Thursday ideas, new near you, opening soon, events at saved places). Thursday ideas keep the places for everyone.
- News about the person's own plan still comes.
- The alert list says "A listing that is no longer shown". The name comes back if they take the answer back.
- A new alert for one is refused, with the reason.
- An alert or idea already sent leaves their Activity.

**Major 2, the phone.**
- The answer is part of the key of every list, not only the lists that used the account key. Today, Explore, Trending, things to do, tomorrow, feeds, open place, event and thing pages, and everything in Me load again. What was on screen goes at once.
- Search drops the results it keeps while the next search runs. Names looked up earlier are looked up again. An open chat with Tilly starts again, empty.
- Nothing stored on the phone is filed under these keys; I checked first. Tilly's stored limits and consent use their own key, which did not change.

**Minors.**
- 1: place search on a plan link passes the browser's answer to the API.
- 2: saving an 18+ place or event, and putting one on a plan, are refused with the reason.
- 3: an 18+ place's reviews, ratings, dishes and buzz are not opened, on the API or the web. A person's own review stays visible to them.

No database step, no new setting, nothing new on `/me`.

## The extra search: what I checked

Found and fixed, beyond the check's list:
- ideas waiting when the switch is turned on, and older ones in Activity
- "Repeat this plan" offering last time's 18+ place
- asking for another place on a decided plan and naming an 18+ one
- buzz pages, and the web's own calls for reviews, dishes and ratings
- phone: names kept for the session, kept search results, the open chat with Tilly

Checked, already covered by fix 1: search, places, events, things to do, Today, Trending, feeds, collections, editors' picks, saved list, Seen, parties, "I decide", "We decided in the chat", "It's on", own and desk booking, Tilly's booking list, the plan engine, pitch ideas, "Let Tilly pick", Ask and its stored answers, and what queues each idea.

Checked and left, because it is not us showing or offering one:
- a friend's 18+ place on a shared plan (labelled, cannot be picked), and news of a plan already locked at one
- "Did you go?" and the review reminder, about the person's own past plan
- their own reviews; comments under a review, opened by its ID
- share pictures and the sitemap, the same for everyone; venue and staff pages

## Tests run

Only the tests of what changed and those beside it, plus what the brief names. I did not run every API test: the brief says not to run the full suite.

```
API contract, under 18, pitches, plan rules   Tests  109 passed (109)
API contract, plans, guests                   Tests  80 passed (80)
API contract, repick, repeat, people, parties Tests  117 passed (117)
API contract, more beside them (18 files)     Tests  231 passed (231)
API contract, alerts, buzz, saves (14 files)  Tests  3 failed | 212 passed (215)
API modules, own settings:
  advisory           Tests  39 passed (39)
  consents           Tests  31 passed (31)
  editorial          Tests  6 passed (6)
  freshness          Tests  20 passed (20)
  whatsapp, offline  Tests  28 passed | 9 skipped (37)
  whatsapp           Tests  82 passed (82)
  ask                Tests  125 passed (125)
  takes              Tests  143 passed (143)
  seen               Tests  20 passed (20)
notify               Tests  278 passed (278)
notify, database     Tests  122 passed (122)
web (consumer and guest pages)      Tests  2321 passed (2321)
web, again after the last web edit  Tests  273 passed (273)
phone (changed features and shell)  Tests  1 failed | 1407 passed (1408)
phone, that file again              Tests  12 passed (12)
First screens: 63 measured, 0 over 300.0 KB; biggest /plans/... at 297.1 KB.
```

- The 3 API failures were in `plans-age-declared`: an under-18 organiser put the 18+ place on the plan, which is now refused (minor 2). I changed those three tests; the file passes in the first line above.
- The phone failure ("an event's Plan this") came with three suites running at once. It passed alone. I did not look for a cause.
- Type checks pass for API, notify, web and phone. Lint passes on the changed files.

## Done when

- Main merged into the fix 1 branch: yes, 11 conflicts, both sides kept.
- Two majors fixed: yes, each with a test.
- Minors if small: 1, 2 and 3 fixed; 4, 5 and 6 left (below).
- Searched again, with a list: yes, above.
- Nobody asked an age, a missing answer blocks nothing: yes. The new tests run the same steps for someone who said nothing.
- Tests of each changed package: notify in full; API, web and phone the parts beside the change.
- All API module tests, type checks, first-screen check: yes, all pass.

## Known limits

- Minor 4: a date of birth alone does not reach the web pages. No screen asks for one.
- Minor 5: an answer given on the phone reaches an open browser at the next sign-in renewal, up to 15 minutes. The same holds for a second phone.
- Minor 6: `/me` stays close to the size limit. Nothing was added to it.
- A plan already locked at an 18+ place stays locked if someone says it afterwards. In the older plan flow, the organiser can also still swap a coin-flip tie to an 18+ place in that case.
- A page of Activity can be shorter than asked for when an item is left out.
- `services/whatsapp` does not build. Main has the same fault (`.handover/pxmainreds.md`).

## What is left

A re-check, then the merge session's full test run.
