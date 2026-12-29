# pxterms: the apps ask our server once whether the terms are agreed, check round 1 of 2

Reviewed commit: `4dda6246a`, against `origin/main` `db6d0bc89`. It sits straight on `main` (looked up again at the end).
Blockers: 0
Majors: 0
Minors: 6 (4 from this work, 2 that `main` has too)
Tests: pass
Verdict: may it land: **yes**

The checker did not write the code. Made-up data only, on a local throw-away database built from all 169 migrations.

## 1. Is a yes ever invented?

No case found. A yes is noted only when our server says `agreed: true` for the person who is signed in. The read itself records nothing.

| Case | Noted on the device | Recorded | Drawn |
| --- | --- | --- | --- |
| No connection, a refusal, a server that is down, an answer that is not ours | Nothing. A note from before stays | Nothing | As before. Somebody who left the terms step is still asked |
| Slower than 3 seconds | Nothing, also when the answer comes later | Nothing | As before |
| An older server without the read | Nothing (it says "no such endpoint", without looking at the sign-in) | Nothing | As before |
| Somebody else signed in meanwhile | Nothing for either from that answer. The next person gets a question of their own | Nothing | The next person's own answer |
| Two tabs: a tick in one while the other asks | The tick stands | The tick, once | No question |
| Two devices: agreed on the other one | "Has a record" | Nothing new | No question |
| Two devices: a tick that has not reached the server yet | "Ask" on the second device | Nothing | Asked there. Right: there is no record |
| A device that can keep nothing new | An old "ask" is taken away after a yes | Nothing | No question |

Our server marks every answer "do not store", so one person's answer cannot be served to the next one from a cache.

## 2. Is anybody locked out, or asked again and again?

| Who | What happens |
| --- | --- |
| Signed in from before, with a record | Noted at the first opening with an answer. Not asked, and the server is not asked again |
| Signed in from before, without one | Asked at the first opening with an answer. The tick works with no connection |
| No connection for days, or a read that fails every time | Goes on as before. Nobody is stopped. See finding 1 |
| An account that waits to be deleted | Not asked about, on the phone, the web and the links. After "Keep my account" the server is asked first |
| A guest | Not asked. The server refuses a guest too |
| Signed out | Not asked |
| Halfway through sign-up | The name step comes as before. Its box is left out only when there is a record |

## 3. The new read

- **Only your own record:** it takes no input, looks up the signed-in person only, and runs under the database's own-rows rule. Naming somebody else in the address changes nothing.
- **Only yes or no, and which words.** Nothing more in the answer.
- **Refused:** signed out, a sign-in that has ended, an account that waits to be deleted (401); a guest (403).
- **Lists:** it is in the contract, which is the list of calls and of who may use them. The coverage, route table and "nobody sees somebody else's data" tests hold it there. The cost map lists paid calls only. This one is free, and the cost map test is green.
- **How often, at most, for one person:**

| Person | Phone | Web and links |
| --- | --- | --- |
| Record noted, or ticked on this device | Never | Never |
| No note, or "ask", until the tick | Once for each start of the app | Once for each full page load, in each tab |

  One call more if the first is refused because the sign-in had to be renewed. The read took about 9 ms here. The usual limit for reads holds for it.

## 4. When the words change to a new version

As on `main`, not better: a yes to any version counts, so nobody with a yes to older words is asked again. The new read already says which version, but the apps do not look at it. Finding 3. There is one version today, so nobody is affected now.

## 5. Older and newer together

- **Older app, new server:** as today. Sign-in and the write are unchanged; one call is added and none is changed.
- **New app, older server:** as today. The real server from `main` was asked: 404. The app notes nothing and goes on. The older gate tests run against such a server and are green.

## 6. Findings

**1. Minor. A connection that is always slow is never asked.**
`apps/mobile/src/features/onboarding/terms.ts:100-101`; `apps/web/src/consumer/session/termsCheck.ts:28-29`.
When: somebody with no record whose sign-in must be renewed at the opening. The renewal and the question share the 3 seconds. Measured on the phone's start screen: at 1.4 seconds a call the person is asked; at 1.6 seconds a call they are not, at none of three openings, and each start waits the full 3 seconds. A sign-in goes on for 60 days after each use, so "at the next sign-in" may never come.
Why it is not a major: one faster opening is enough, and `main` asks none of these people at all.
Smallest fix, tried on the phone: note a late answer, and let it count from the next opening. The second opening then asked. The phone's terms tests stayed green, but for the one that fixes today's rule ("does not count when it comes"), which must change with it. The web needs the same.
`main`: has it, for more people.

**2. Minor. A web page can be taken away up to 3 seconds after it was drawn.**
`apps/web/src/consumer/session/NameGate.tsx:22`; `RequireSignIn.tsx:37`.
When: no record, on a page that needs an account. The page is drawn and can be used while the server is asked; then the person is moved to the terms step, and what they had typed is gone. An account with no name now waits as well; on `main` it is moved at once. The hand-over says that the web shows a loading page: that is so on the sign-in page only. A phone page that opens without the start screen behaves the same way.
Smallest fix: move an account with no name at once, as the sign-in page asks the same question; and show the loading page while a named person with no note is being checked.
`main`: no.

**3. Minor, before the words change. The apps drop the version.**
`terms.ts:107`; `termsCheck.ts:33`; `apps/api/src/modules/auth/sessions.ts` (`askTerms`).
When: a new version of the terms that needs a new yes (`docs/legal/07`, rule 9). The note says only "has", and a device with that note never asks the server again. So it would not hear about new words until the next sign-in, and there any version counts as well.
Smallest fix: keep the version in the note, and count a note only for the version the app shows. The server's rule at sign-in must change with it.
`main`: has it.

**4. Minor. "Newest version" means the one recorded last.**
`apps/api/src/modules/terms/routes.ts:16`.
When: a yes to older words that reaches the server after a yes to newer ones. The read then names the older version. Nothing uses it today. Close it together with 3.
Smallest fix: order by the number of the version, then by time.
`main`: no, the read is new.

**5. Minor. The web page for a friend's invite does not ask the server.**
`apps/web/app/(consumer)/seen/_components/SeenPages.tsx:315`.
When: somebody signed in from before, with no note, who opens such a page first. They can follow a friend before they are asked; the next page that needs an account asks them. `pxrows3` stops this for somebody with an open "ask", not for somebody with no note.
Smallest fix: after both have landed, ask there too, before Follow is offered.
`main`: has it.

**6. Minor. On a plan or party link the wait has no limit of its own while the step is fetched.**
`apps/web/app/(guest)/_components/useLinkTerms.tsx:22`.
When: a full account with no note, on a poor connection. The 3 seconds start only when the code of the step has arrived. On `main` this was so only for somebody who had left the step; now it is for every full account with no note. If the code cannot load, the link opens.
Smallest fix: one limit around both.
`main`: in part.

## 7. Tests

| What | Count |
| --- | --- |
| Whole phone app, once, with nothing beside it | `Test Files  193 passed (193)`, `Tests  3060 passed \| 2 skipped (3062)`, 546 s |
| Whole web app | `Test Files  232 passed (232)`, `Tests  3099 passed (3099)` |
| Web page size | `67 measured, 0 over 300.0 KB; biggest ... at 299.6 KB` (the plan page; 0.4 KB left) |
| API, fresh database: terms, people, privacy, consents, auth, no-leak, coverage, route table, cost map | `Test Files  18 passed (18)`, `Tests  260 passed (260)` |
| Contracts | `Test Files  30 passed (30)`, `Tests  378 passed (378)` |
| Types: contracts, API, web, phone | exit 0 |
| Lint of the 18 changed code files | exit 0 |

- **No red test on the reviewed commit**, so nothing had to be compared with `main`. The builder's one red phone test is green here.
- A first start of the phone tests does not count: the shared packages were not built yet, so 132 files could not load. After the build the whole run above was made. That was the checker's set-up, not the code.
- The web and API tests ran at the same time in part. The phone run was alone, with the database paused.

**New tests red without their change: 29 of 29 tried.**

| Taken out | Red |
| --- | --- |
| Phone: the 3 seconds / only a plain yes or no counts / a tick meanwhile stands | 1 / 1 / 1 |
| Phone: one question an opening / it goes with the person / a phone that keeps nothing new | 3 / 18 / 1 |
| Phone: not for a leaving account / asked after "Keep my account" / the start screen asks / other pages ask | 1 / 1 / 14 / 3 |
| Phone: every answer made a yes / every failure made a yes | 12 / 3 |
| Web: the 3 seconds / only a plain yes or no / a tick meanwhile / the person who was signed in | 1 / 2 / 1 / 1 |
| Web: one question an opening / a browser that keeps nothing new / pages ask / the sign-in page asks | 1 / 1 / 14 / 3 |
| Links: not for a guest / not for a leaving account / a refusal ends nothing / the server is asked | 1 / 1 / 2 / 16 |
| API: the terms only, not the notice / the newest / not always yes / no guests / not signed out | 1 / 1 / 2 / 1 / 1 |

**Older tests: none weaker.** No expected result was changed or taken out. The made-up servers got the new read, and answer like an older server unless a test says otherwise.

## 8. Trial join with pxrows3

`pxrows3` is finished (`bba0c5f7a`). It joins with no clash. Only `docs/OPEN-ITEMS.md` was changed by both, and git joins it by itself.

    joined, phone: shell and onboarding               Test Files  51 passed (51)     Tests  781 passed (781)
    joined, web: consumer, links, invite and Me       Test Files  132 passed (132)   Tests  1848 passed (1848)
    joined, types: phone, web, API                    exit 0

In meaning they fit too. What is left between them is finding 5.

Not checked: how any of it looks in a browser. The older phone build itself, only the calls it makes. The joined tree's whole phone and web runs, and its API tests. The slow-connection fix on the web.

Needs a real phone: the first opening after the update on a slow connection (an empty page for up to 3 seconds); an opening from a tapped notification by somebody who was never asked; the terms step with a screen reader.

To know when landing: the builder's order is right (API, web, then a new phone build). The branch name does not follow decision 146, so join it under another name.

## Ready rows for `docs/OPEN-ITEMS.md`

The two rows that the builder took out are rightly closed. "pxneeds round 2, #3" can go as well: a link now knows that an account waits to be deleted and does not ask it; one that is kept is asked at the opening after its next renewal. In "pxagreed check, #6", the largest page is now at 299.6 KB, so 0.4 KB is left.

```
| pxterms3 round 1, #1 | `.review/pxterms3-r1.md`; apps/mobile/src/features/onboarding/terms.ts (`askApi`); apps/web/src/consumer/session/termsCheck.ts | Somebody with no record of the terms whose connection is slow at every opening is never asked: renewing the sign-in and the question share 3 seconds. Fix, tried on the phone: note a late answer, and let it count from the next opening. | minor |
| pxterms3 round 1, #2 | `.review/pxterms3-r1.md`; apps/web/src/consumer/session/NameGate.tsx; RequireSignIn.tsx | A web page can be used for up to 3 seconds before somebody with no record is moved to the terms step, so what they typed is lost. An account with no name waits too. Fix: move that one at once, and show the loading page while a named person is checked. | minor |
| pxterms3 round 1, #3 and #4 | `.review/pxterms3-r1.md`; terms.ts; termsCheck.ts; apps/api/src/modules/terms/routes.ts; apps/api/src/modules/auth/sessions.ts (`askTerms`) | Before the terms get a new version: a yes to any version counts, at sign-in and on the device, so nobody is asked for the new words. The read names the version recorded last, not the highest. Fix: keep the version in the note, compare it with the one shown, and order by its number. | before a new version |
| pxterms3 round 1, #5 | `.review/pxterms3-r1.md`; apps/web/app/(consumer)/seen/_components/SeenPages.tsx (`InvitePage`) | Somebody signed in from before with no note can follow a friend from an invite page before they are asked for the terms. Fix: ask the server there too, before Follow is offered. | minor |
| pxterms3 round 1, #6 | `.review/pxterms3-r1.md`; apps/web/app/(guest)/_components/useLinkTerms.tsx | On a plan or party link the 3 seconds start only once the code of the terms step has arrived, so a poor connection can wait longer. Fix: one limit around both. | minor |
```
