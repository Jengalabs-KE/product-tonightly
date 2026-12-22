# pfgaps: gaps before the test group

Status: finished

Run as: the model named on the brief's Model line, effort medium as briefed (model names are not written into repo files). No helpers or sub-sessions.

## What changed

1. **Booking page link (web).** A decided plan now shows the organiser "Booked it? Save it here", or "See the booking" once the plan is booking or booked (`apps/web/src/consumer/plan/Decided.tsx`). Members see no link, because the web booking screen is built for the organiser. No other branch added this link (PF25 changes the booking screen itself).
2. **"Report a problem" (web): not redone, covered by `claude/product-tonightly-build-bkrujm` (PF22, commits `95e96317` and `2378efed`).** It stores reports in `public.reports`, the app's own table, limits each account to 10 a day, sends no email, and has tests (`apps/api/test/contract/listings.test.ts`, `apps/mobile/src/features/place/__tests__/reportClaim.test.tsx`). I read the code and did not run its tests. Its hand-over still said "started" when I last looked. **One difference from this brief:** only signed-in members can report. A link-only or signed-out visitor is asked to sign in, so there is no per-visitor limit for them. If testers without accounts must report, that is a further piece of work.
3. **Vote totals: one rule** (`packages/contracts/src/vote-totals.ts`), used by the app, the signed-in web, the member vote card on the plan link, the guest page and its API. Totals show after your own vote, or to everyone in the plan once it is decided; votes the organiser hid stay hidden until then. Why this rule: it is GD-10, accepted in DECISIONS #38 and written into `docs/product/04-group-decision.md`. Before, the app waited for 3 voters, the web showed totals at once, and the guest page waited for the guest's vote.
4. **Delete-account words (web).** Now: account, profile, plans you alone are in, votes, messages, saves, private answers and contact matches go after 7 days; plans other people are in stay.

## For Nilay

- The message guide (branch of row PL13, not on main) says totals show "from 3 voters". Under the rule above they show after your own vote. If you want 3 voters instead, it is one function.
- A guest who has not voted now sees totals once the plan is decided (before, never).

## Gaps between the code and the draft privacy notice (`docs/legal/01-privacy-notice.md`, not edited)

1. Section 8 says "plans you organised (members are told)" are deleted. The code deletes only plans with nobody left in them. Shared plans stay, with no organiser, and nobody is told.
2. Section 8 says you are signed out at once. Other devices are; the one asking stays for a short undo window.
3. Section 8 says Apple or Google sign-in links are revoked. I found no code that calls Apple or Google to revoke.
4. Line 115 says "everyone in the plan sees live vote totals". Now: after your own vote.
5. The notice says nothing about what a link-only guest leaves behind, or how long it is kept.
6. Not checked: "your profile is hidden", the statistics store, backups.

## Link-only testers and deletion (not built)

1. Stored: a `plan_guests` row: first name, a hash of their link token, in or out, approval, dates.
2. Tied to it: votes, time answers, "Can't" reasons, still-coming answers, seat-line place, album photos.
3. Also: places they suggested (kept, unnamed) and a first name copied into a Square up share.
4. In their browser: the guest token and small settings, which only they can clear.
5. Missing: no button for the guest, none for the organiser either (the remove route has no screen).
6. Missing: no retention rule of their own; the rows last as long as the plan.
7. Smallest safe way: "Remove me from this plan" on the guest page, sent with the guest's own token.
8. It deletes their `plan_guests` row (votes and answers cascade), after deleting their album photos and queuing the files.
9. It must also blank their copied Square up name, and say that suggested places stay without their name.
10. Test it on a database: every table above is empty for that guest, and the old token is refused. A cleared browser means a by-hand removal.

## Tests

Run for changed files and those beside them. Each fix's new test was seen failing first.

```
contracts   vote-totals + guests                      Tests  15 passed (15)
mobile      src/features/plan                         Tests  138 passed | 2 skipped (140)
web         app/(guest), consumer/plan, lib           Test Files 34 passed (34)  Tests 658 passed (658)
web         consumer/plan views (plan-views project)  Tests  391 passed (391)
web         me/privacy, _lib consumer                 Test Files 3 passed (3)    Tests 152 passed (152)
typecheck   contracts, mobile, web, api               no errors
eslint      changed files                             no errors
```

Database tests were **not run** (no Docker or Supabase here). That includes the new one in `apps/api/test/contract/plans-guests.test.ts` for the guest page's totals. Run it on the server.

The booking link was also looked at in screenshots at 390 and 1440 wide, light and dark (phone dark and laptop light opened). The other screen changes are words and hidden totals, not looked at in screenshots. Nothing was run on a phone or a live site. No GitHub Actions.

## Done when

| Item | Met? |
| --- | --- |
| 1. Booking page linked, with a test | Yes |
| 2. Report a problem sends | Shown covered by `claude/product-tonightly-build-bkrujm`, members only (above) |
| 3. One vote rule, with a test | Yes. The guest API part's test is written but not run |
| 4. Deletion words match the code, gaps listed, with a test | Yes |
| Ten lines on link-only testers | Yes |

## Known limits

- The saved plan-page snapshots changed: the new link and the new totals note.
- `apps/web/app/(guest)/_lib/guest/mock.ts` (made-up test server) keeps its old totals behaviour.
- The WhatsApp side's own tallies were not checked against the rule.
- `claude/guest-plan-persistence-5yjh9g` also edits `GuestApp.tsx`; check the merge.
- The branch assigned to this session has the AI vendor's name in it, which `CLAUDE.md` does not allow. I pushed only to it, as told. Land the commits without that name.

## What is left

- Land this branch and PF22.
- Run the database tests.
- Nilay or the advocate: fix the privacy notice (gaps above).
- Someone: build guest self-removal before the invite goes out.
