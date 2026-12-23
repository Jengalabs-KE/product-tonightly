# pt2 check of the fix, round 2

Round: 2
Branch: the pt2 fix branch (ends `pt2-fix1-swrhbj`) at `ef8c6748b`, on a local merge with `origin/main` at `f086470a8`. No conflicts. The merge was not pushed.
File reviewed: `docs/legal/19-tester-privacy-check.md` ("the document"). Line numbers without a file name are in it.
Findings: 7
Blockers: 0
Majors: 2

Nine of the ten round 1 majors are closed. Number 6 is closed only in part. The fix also added one new wrong claim, in the notice for a friend who joins by link. Both are small text changes.

## Majors

1. **[major] Removing a link friend does not remove their name from the bill split. Lines 164, 184 and 249.** New in this fix. The notice says "To be removed, ask the organiser", and names only a suggestion as something that can stay. Line 249 says removal "deletes the name, votes and limits". If the friend is in a bill split, their first name and what they owe stay there, and people in the plan can still see them. This is on purpose: "The share outlives the guest row" (`supabase/migrations/20261212240200_ps34_squareup_cash_guests.sql:7`; the copy is made in `apps/api/src/modules/squareup/routes.ts:222`). The name goes only when the plan itself is deleted. Shown by a small run of that migration, below. "What we keep" (lines 154 and 174) does not mention the bill split either.
   Smallest fix:
   - Lines 154 and 174: add "your part of a bill split" to what we keep.
   - Lines 164 and 184: add "If you were in a bill split, your first name and amount stay there until the plan is deleted. Write to us if you want your name gone sooner." Draft Swahili: "Ikiwa ulikuwa kwenye mgao wa bili, jina lako la kwanza na kiasi chako hubaki hapo hadi mpango ufutwe. Tuandikie ukitaka jina lako liondolewe mapema."
   - Line 249: say the same, and add "clear the name in `square_up_guest_shares` by hand". Row 20 (line 55): add this to the last column.

2. **[major] The browser keeps things that row 41 and the link friend's notice miss. Lines 91, 154 and 174.** Round 1 major 6 is therefore closed only in part.
   - **Usual spend and usual areas** (`tonightly.web.answers`, `apps/web/src/consumer/session/SignIn.tsx:74` and `:196`). Saved at sign-up. Nothing clears it: not sign-out, not account deletion. It is not tied to an account, so it stays for the next person at that browser. It was there before this fix too.
   - **A list of plan links opened** (`tonightly.browser.linkPlans`, `apps/web/app/(guest)/_lib/linkPlans.ts`): the link code, the plan's title and its day, up to 20. It has no end date. It is saved when the page opens, before the friend types a name. The notice tells the friend only about a cookie that lasts 30 days. This came to `main` with PF27, after the fix was written.
   - **Plans made without an account**, with the title typed, in the browser and on the phone (`tonightly.browser.plans`, `tonightly.phone.plan.*`). Also PF27. They go when moved into an account or at sign-out.

   Smallest fix: add the three to row 41. Add `tonightly.web.answers` to the web part of section 6, line 23 (line 308). After the cookie sentence in both languages of the link friend's notice, add: "This browser also keeps a list of the plan links you opened, until you clear it." Draft Swahili: "Kivinjari hiki pia huhifadhi orodha ya viungo vya mipango ulivyofungua, hadi uifute." The tester notice already says some things stay in the browser, and step 7 clears them, so neither needs a change.

## Minors

3. **[minor] What sign-out clears is out of date. Lines 3, 29 and 91.** Since PF27, web sign-out also clears places saved before sign-in, kept plans, the list of plan links and those links' guest cookies (`apps/web/src/consumer/session/SessionProvider.tsx`, `forgetBrowser`). Phone sign-out also clears kept plans and saves (`apps/mobile/src/shell/Shell.tsx`, `onSignedOut`). The document says sign-out removes "the session and the device code only", and on the phone "only the onboarding answers". The errors are on the safe side: less stays than it says. The main point still holds. The trusted contact, night cards and terms tick do stay.
   Fix: update rows 4 and 41, and the commit named in line 3.

4. **[minor] "Who sees it" leaves out some of what plan members see. Lines 112, 132, 156 and 176.** Members also see whether you are coming, "we're here" and "home safe", and your part of a bill split. If you paid the bill, they see your M-Pesa number while it is open. Rows 14 and 21 say so; the notices do not.
   Fix: in the tester notice add "whether you're coming, and any bill split, with your M-Pesa number if you paid". In the friend's notice add "whether you're coming, and your part of a bill split". Both languages.

5. **[minor] The branch history still holds the sign-in detail that finding 17 took out.** The first PT2 commit, `2be18888c`, has the longer text. The repository is public and the branch is already pushed, so this does not hide it. It does keep it out of `main`.
   Fix: land the files as one new commit, not by fast-forward of the branch. The orchestrator decides.

6. **[minor] `.handover/pt2.md` still says "eight" yes or no questions. Lines 9, 40, 52 and 61.** There are now eleven. Line 61 is the text meant for `STATUS.md`, so the wrong number would be copied.
   Fix: change "eight" to "eleven" in lines 9, 52 and 61. The eight questions for the advocate (lines 274 and 346 of the document) are right.

7. **[minor] A few stored items have no row. Section 1.** Read in the table definitions: the private reason someone gives for "can't" (`plan_cants`), lists of saved places with a title (`collections`), hidden and followed places (`item_hides`, `place_follows`), and moderation notices with the person's appeal (`moderation_notices`). Round 1 did not list them, and the fix did not touch them. Each is tied to the account or the plan member, so it goes at account deletion and breaks no promise. That is why this is a minor. By the letter of the brief a missed item is a major; the orchestrator can raise it.
   Fix: one row, "Other items tied to the account", naming them.

## The ten round 1 majors

| # | Closed? | Checked against |
|---|---|---|
| 1 Who can see a plan | Yes | `buildCard` in `apps/api/src/modules/guests/routes.ts`. The link alone shows the title or occasion, date, area, options, organiser's first name and unclaimed names |
| 2 Full deletion promised | Yes | The records kept and the 14 days match rows 25 to 40 and section 4. True only after the backup steps, as line 100 says |
| 3 Outside services | Yes | Besides our own API and file store, OpenFreeMap is the only address the web page may load data from (`apps/web/next.config.ts`). The Cloudflare tunnel is off unless started |
| 4 Real bookings | Yes | `Decided.tsx`, `IDecideHome.tsx`, the place page and the phone's booking sheet |
| 5 Missing stored items | Yes | Rows 35 to 40 match the tables, access rules and times. See finding 7 |
| 6 Kept on the phone | **In part** | The phone side is right. The browser side misses items (finding 2) |
| 7 Handing a plan over | Yes | `PlanHome.tsx`, `IDecideHome.tsx`, `handover.ts`. The phone has no such button |
| 8 Notice for link friends | Yes, but | The notice exists, with one new wrong claim (finding 1) and one gap (finding 2) |
| 9 The 60-day rule | Yes | Section 31(5) and regulations 51(1) and 52(3), read again in the official copies |
| 10 Delete screens | Yes | Both screens are in section 6, line 2. Line 3 takes only the plans sentence |

Minors 11 to 19 of round 1 are closed, apart from the leftovers in findings 5 and 6.

## English and Swahili

They say the same, line by line, in both notices and both consent lines. Each pair has the same paragraphs, brackets and numbers. So findings 1, 2 and 4 apply to both languages. This is a reviewer's reading. A fluent Kenyan speaker must still read them.

## Anything that helps an attacker?

No. The document, the hand-overs and the round 1 review say only that the test sign-in is not safe for real people. They name no switch and no way in. Backups, logs and missing alerts are described, but using them needs access to the server first. The one leftover is in the history (finding 5).

The project instructions file calls this repository private. GitHub says it is public. The document is right.

## The law

Read in the official copies on 23 Dec 2026: section 29(d) and 31(5) of the Act; regulations 4(1), 4(4), 49(1)(e) and (i), 51(1) and 52(3) of LN 263. Each says what the document says it does. Nothing in the document claims the test is legal or cleared.

## Tests

Tests: pass

- Document: `paths 46 missing []`, `bad table rows []`, section 1 rows 1 to 42 and section 6 rows 1 to 24 complete.
- Notices: tester 9 and 9 paragraphs, 5 and 5 brackets; link friend 8 and 8 paragraphs, 4 and 4 brackets; numbers the same in each pair.
- Finding 1, made-up data: the real `ps34` migration run on four small stand-in tables in a throwaway Postgres 16. After the friend is removed: name still there, amount 50000. After the plan is deleted: no name, amount 50000.
- PF27 changed nothing in `apps/api` or `supabase`, so the server facts checked for the fix still hold on `main`.

Not run: the API, web, phone and full database suites, because only documents changed. This machine has no Docker and no map extension for Postgres. The live staging server was not looked at. Screens were read in the code, not tapped.

Verdict: not ready to land. No blockers, two majors, five minors. All seven can be fixed in the documents or at landing. The advice not to invite real people yet is right and should stand.
