# pt2 review, round 1

Round: 1
Branch: `origin/claude/product-tonightly-docs-pt2-aczmb3` at `2be18888c`, on a local merge with `origin/main` at `c50e0578c`. No conflicts. The merge was not pushed.
File reviewed: `docs/legal/19-tester-privacy-check.md` ("the document"). Line numbers without a file name are in it.
Findings: 19
Blockers: 0
Majors: 10

The document is careful, and most of it is right. It never says the test is cleared. Every section and regulation it cites says what it claims. Its main faults are in the notice, which is the part testers would read, and in a few stored items it misses.

## Majors

1. **[major] The notice leaves out people who can see a plan. Lines 96 and 116.** It says "friends in your plan" see your name, chat and suggestions. The document's own rows 13 and 14 (lines 47 and 48) say anyone with the plan link can see more. The code agrees: with the link alone, the page shows the title or occasion, the date, the area, the options, the organiser's first name and the names the organiser typed that nobody has claimed yet (`apps/api/src/modules/guests/routes.ts`, `buildCard`). Reviews need no special link either: they show on the place page without sign-in.
   Smallest fix: add to both languages "Anyone with the plan link can see the plan and some first names", and say reviews can be read by "anyone who opens the test site".

2. **[major] The notice promises full deletion, and the product keeps records. Lines 102 and 122.** It says data stays "until you ask us to delete it". Row 34 (line 78) keeps consent answers and the action log for 7 years and data requests for 3 years, on purpose. Reports, claims and accepted event tips stay too (rows 25 and 26). Backups lag behind as well (rows 27 and 28).
   Smallest fix: add to both languages "We keep a few records after that, such as proof of your yes and of your request, for up to 7 years. Backup copies go within 14 days."

3. **[major] Outside services that receive tester data are missing, from the table and from the notice. Lines 21 to 80, 96 and 116.**
   - Map: the web map loads from `tiles.openfreemap.org` (`apps/web/src/consumer/components/ExploreMap.tsx:10`). That service gets the tester's internet address and the area they look at.
   - Link: if the public test link runs through the Cloudflare tunnel in `infra/staging/compose.yaml`, all traffic passes through Cloudflare. **[check on server]**
   - Push: the table names Expo, Apple and Google (row 5). The notice does not.
   - Section 29(d) of the Act asks the notice to name third parties. Regulation 4(1) of LN 263 adds sharing with third parties, transfer risks and automated decisions when the basis is consent. The document does not cite regulation 4.

   Smallest fix: one table row for outside services, one notice line naming them, and regulation 4(1) added to section 2 as a point for the advocate to confirm.

4. **[major] "Bookings are pretend: no real table is held" is not always true. Lines 98 and 118, and line 147.** Only the booking helper is limited to made-up venues. A decided plan also has "Book the table" with "Message on WhatsApp" and "Call them", using the venue's listed number (`apps/web/src/consumer/plan/Decided.tsx`; the "I decide" plan has the same). `STATUS.md` says staging holds real Nairobi places. A tester who taps these can hold a real table.
   Smallest fix: say "Tilly's bookings are pretend. If you call or message a place yourself, that is real." Add the self-booking buttons to section 3 and to row PT4's check.

5. **[major] The table misses items the database stores. Lines 21 to 80, and the hand-clear list at line 177.** Shown by a made-up deletion run, or read in the code:
   - **Crews** (`crews`, `crew_members`, `crew_removals`, `crew_invite_links`): the group's name and who is in it. There is no end date unless the crew is deleted. The name stays after account deletion if anyone else is in the crew.
   - **Approval taps** (`user_approvals`): what the person approved for a booking, with their account ID. Kept 7 years, and staff roles ops and founder can read them. They stay after account deletion.
   - **Review fingerprints** (`take_signals`): a scrambled device code and network code for each review. If the person keeps their Takes as "former user", these codes stay with them. The delete screen says "no link to you".
   - **Names of friends the person typed into a plan** (`plan_guests`) stay after that person's account goes. So does the helper action log (`agent_actions`, 7 years) and any moderation reason (`moderation_actions`, 3 years).

   Smallest fix: add one row for each. Add `crews` and `take_signals` to the hand-clear list in step 7 and to section 6, line 2. Name `user_approvals` and `agent_actions` in row 34 as kept on purpose, for the advocate to confirm.

6. **[major] What the phone app keeps on the phone is missing. Lines 21 to 80.** `apps/mobile/src/features/night/data/store.ts` keeps the **trusted contact's name and phone number** (someone who never agreed to anything), saved night cards with booking codes, home-safe settings and Square ups with the pay-to number. The function that clears them, `forgetNightData`, is never called. Sign-out runs only `forgetAccount` (`apps/mobile/src/shell/prefs.ts:40`), which clears onboarding answers. So these stay on the phone after sign-out and after account deletion. `forgetPlanData`, for unsent plan answers, is not called either.
   Smallest fix: add a row "Kept on the phone", add a line in section 6 ("call both at sign-out in `Shell.tsx`"), and until then tell phone testers to remove the trusted contact and delete the app. An app delete may not clear an iPhone's keychain, so the code fix matters.

7. **[major] Step 4 of the deletion steps does not do what it says. Line 170.** "Can't make it" does not pass the plan on. On web and phone it only marks the person as out (`setMyState`; `apps/web/src/consumer/plan/PlanHeader.tsx`, `apps/mobile/src/features/plan/ui/parts.tsx`). They stay the organiser, and the plan is left with none when the account goes. The hand-over runs on "Leave this plan" (`apps/web/src/consumer/plan/PlanHome.tsx`, `removeMember`). That button is on the web only.
   Smallest fix: write "On the web, they tap Leave this plan". Say that the phone has no such button.

8. **[major] The notice is not true for a friend who joins by link, although line 84 says to show it to them. Lines 94, 100 and 104, and 114, 120 and 124.** We hold no phone number for that friend. They need the plan link, not their own code. They have no "Delete my account" button, as row 20 says.
   Smallest fix: a short second notice for link friends: what we keep (first name, votes, limits, suggestions), who sees it, how long, and "ask the organiser or write to us to be removed".

9. **[major] The 60-day rule for impact assessments is missing. Line 212, and the lists at lines 5 to 11 and 266 to 275.** The document says the regulations count sensitive data and new technology as high-risk, and that the assessments are not signed. It does not say that section 31(5) of the Act reads: "The data impact assessment reports shall be submitted sixty days prior to the processing of data." Regulation 52(3) of LN 263 lets processing start if the Commissioner has not answered within 60 days. If this applies, it sets the date of the first tester. `docs/legal/00-kenyan-rules-register.md` (K9) and `dpia/README.md` explain the 60 days from regulation 51 only, so they miss it too.
   Smallest fix: add section 31(5) and regulations 51 and 52 to question 5, for the advocate to confirm. Add "does the 60-day wait apply?" to the five things that come first. Correct K9 in a later change.

10. **[major] The delete screens make the same untrue promise, and the document does not list them. Lines 225 and 226.** Web and phone both say "We keep only what the law needs: booking and payment records, proof of your consents, and reports of abuse" (`apps/web/app/(consumer)/me/privacy/_parts/DataRights.tsx`, `apps/mobile/src/features/settings/Data.tsx`). Plan titles, notes, suggestion notes, history lines, Tilly runs and event tips stay as well. Line 225 names only the notice, the web page and the app page. Line 226 tells the notice to use the web delete screen's words, which would copy the promise.
    Smallest fix: add both screens to line 225. In line 226, take only the sentence about plans.

## Minors

11. **[minor] "Nobody in the app" is wrong for Tilly's rows. Line 73.** The database lets the founder role read `ask_texts`, and ops and founder read `agent_runs` and `demand_signals`. The admin console blocks the words and does not show what Tilly understood. Row 1 counts staff database rights, so this row should too. Fix: "Staff roles ops and founder; the words only the founder".

12. **[minor] A failed deletion is noticed later than "nobody is alerted" suggests. Line 176.** A daily job (`system.overdue_promises`, 07:00) writes a warning to the server log and a line to `audit_log` once an account is 36 hours late. Nobody is messaged, so the advice stands. Fix: add "check for `overdue_promises` too".

13. **[minor] Legal points outside section 5 are not marked for the advocate. Lines 84, 134, 135, 157 and 168.** The hand-over says each one is. Fix: one sentence at the top: "Every legal point in this document is for the advocate to confirm."

14. **[minor] One box covers age, the notice and consent. Lines 130 and 133.** Regulation 4(4) of LN 263 says consent is not free when it merges several purposes, or is a non-negotiable part of the terms. Fix: add to the advocate's questions: "Is one box enough, and is consent the right basis for the test?"

15. **[minor] The terms tick is lost on the web too. Lines 134 and 249.** Both lines name only the phone. The web keeps it only in the browser (`apps/web/src/consumer/session/SignIn.tsx`), under the account ID, and sign-out does not remove it. That also makes "the browser copy goes at sign-out" (line 28) true of the session only. Fix: name the web in both lines and in row 4.

16. **[minor] The plan setting `openVoting` is not mentioned. Lines 49, 96, 116 and 231.** The API accepts it, and with it on plan members can see each vote with its owner. No screen offers it today. Fix: in row 15 write "private, unless a plan has open voting; no screen offers that today".

17. **[minor] The first point says more about an open sign-in risk than a public file needs. Line 7.** Fix: "The test sign-in is not safe for real people. Personal codes come first (DECISIONS #44)."

18. **[minor] Lines that go out of date when PF37a lands. Lines 55, 63, 169, 177 and 225.** Fix: update them at landing, from the table below.

19. **[minor] Wrong file named for the consent clean-up. Lines 36, 38 and 41.** Turning a consent off deletes allergies, contact matches and start points in `apps/api/src/modules/consents/routes.ts` (lines 49 to 55), not in `switch.ts`. The behaviour is as the document says. Row 7 also leaves out the most a person will spend, areas they can't travel to and usual start areas, which sit in the same table. The table has a date-of-birth field too; no screen asks for it. Fix: name `routes.ts` and complete row 7.

## Which listed gaps does unlanded work fix?

Checked by running the same made-up deletion on two throwaway databases: `main`, and `main` plus the PF37a migration.

| Gap in the document | PF37a (`origin/oracle/pf37a` `0f6436e4c`; built from `pf37a-fix1`, same migration) | PF37b |
|---|---|---|
| Row 21, step 3, section 6 line 2: M-Pesa number on an open split | **Fixed.** The split is closed, and the number and the person's ID go. Also when the person leaves the plan | No |
| Row 24: stray files with no row | **Partly.** Review photos that were uploaded but never posted go at deletion, and after 2 days for everyone. Other folders are not covered | No |
| Row 13: plan title and notes | Not fixed | No |
| Row 16: suggestion notes | Not fixed | No |
| Row 19: plan history lines | Not fixed | No |
| Row 20: no "delete me" for link friends | Not fixed | No |
| Row 22: `agent_memory`, booking message words | Not fixed: the migration does not touch them | No |
| Row 25: report notes | Not fixed | No |
| Row 26: accepted event tips, claimant's name | Not fixed | No |
| Row 29: `agent_runs`, `demand_signals` | Not fixed | No |
| Row 33: messages to friends that name the person | Not fixed | No |
| Rows 8 and 11, 27 and 28, 32: taste data, visit checks, backups, logs | Not fixed | No |

PF37b is already on `main` (it is `c50e0578c`). `origin/oracle/pf37b` holds nothing newer, and there is no separate `pf37b-fix1` branch. It changes how sign-in attempts are counted and closes none of these gaps. PF37a's number in the plan chat stays when a payer leaves, as its hand-over says; account deletion removes that chat.

## The law, against the official pages

Read on 22 Dec 2026 in the Data Commissioner's own copies, linked in the document. All four links open.

| Cited | Result |
|---|---|
| Act ss.2, 18, 29, 32, 43, 44 to 46, 48, 49, 51(2)(a), 73 | Right |
| Act s.31 | Right as far as it goes. Section 31(5) is missing (finding 9) |
| LN 263 regs 9(4), 12(3) to (5), 49(1)(e) and (i) | Right |
| LN 263 regs 4, 51 and 52 | Not cited, and they matter (findings 3, 9 and 14) |
| LN 265 regs 8, 9, 13(2) to (4), 18, Second and Third Schedules | Right, including "Hospitality industry firms" and "Transport services firms" |
| Guidance note | Right. It repeats the hospitality rule. It also says a company moves up a fee tier only when both its turnover and its staff are above the line |

No line claims anything is cleared. The Kenya Law pages could not be read from here either, so later changes to these texts are still unchecked. A web search found no amendment to LN 265; that is not proof there is none.

## The notice in English and Swahili

- The Swahili says the same as the English, line by line, and so does the consent box. Findings 1 to 4 and 8 therefore apply to both. This is a reading by the reviewer, not by a fluent Kenyan speaker, who must still read it.
- True today: reviews are public by default, votes can be guessed in a small group, the phone number is stored sealed, and a copy can be downloaded.
- True only after other work, as line 86 says: "you need your own code" (PT1).
- Not checked: whether anyone reads support@nucleus.business.

## What was checked and is right

The other rows: the tables, times and deletion results that were checked match the code, apart from the findings above. The nightly sweep runs at 03:00, sign-in clean-up every hour and file deletion every 15 minutes. The 7-day visit-check clean-up has no schedule. Turning personal picks off deletes nothing. Backups are kept by count. Every repository path in the document exists.

## Tests

Tests: pass

- Database built from all 129 migrations with the real search, map and text extensions: `applied 129`, no errors. PF37a's migration applied on top: no errors.
- Made-up deletion run, before and after, on both databases, rolled back each time. Also once with "Keep my Takes public" on. Also the removal of a link friend: their votes went and their suggestion note stayed, as line 181 says.
- `main`: 006 `ok=70`, 009 `ok=15`, 012 `ok=49`, b30 `ok=52`, pf23 `ok=18`, ps11 `ok=28`; `not_ok=0` in all.
- With PF37a: 006 `ok=70`, 012 `ok=49`, b30 `ok=52`, pf37a `ok=35`; `not_ok=0` in all.

Not run: the API, web and phone test suites, because only a document changed. The live staging server was not looked at. Findings 4, 6, 7, 10 and 15 were read in the code, not tapped in a browser or on a phone.

Verdict: not ready to land. No blockers, ten majors. All can be fixed in the document; findings 6 and 10 also need a later code fix. The document's own advice, not to invite real people yet, is right and should stand.
