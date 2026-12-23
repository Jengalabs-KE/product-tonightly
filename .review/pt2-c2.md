# pt2 check of the second fix, round 3

Round: 3
Branch: the pt2 second fix branch (ends `fixes-pt2-0y4i36`) at `84d2454b4`, on a local merge with `origin/main` at `f086470a8`. No conflicts. The merge was not pushed.
File reviewed: `docs/legal/19-tester-privacy-check.md` ("the document"). Line numbers without a file name are in it.
Findings: 3
Blockers: 0
Majors: 0
Minors: 3

**Both round 2 majors are closed. The fix added no wrong claim that we could find.** The three minors are small text changes. None of them blocks landing.

## Are the two majors closed?

### Major 1, a removed friend's name in the bill split: closed

| What the document now says | Checked against | True? |
|---|---|---|
| Removing the friend leaves their first name and amount in the split (row 20) | `removeGuest` in `apps/api/src/modules/plans/guests-admin.ts` deletes only the friend's row. `supabase/migrations/20261212240200_ps34_squareup_cash_guests.sql` keeps the share | Yes, shown |
| The name also stays in the split message in the plan chat (row 20) | `messageFromView` and `postToChat` on the web (`SquareUpView.tsx`, `SquareUpPage.tsx`), `splitMessage` on the phone (`SquareUp.tsx`). It is saved as the payer's own chat message (`apps/api/src/modules/chat/routes.ts`) | Yes, shown |
| Both names go when the plan is deleted; the amount alone can stay 24 months (rows 20 and 21) | The `ps34` trigger; chat goes with the plan; the nightly sweep deletes splits after 24 months | Yes, shown |
| If someone else in the split deletes their account, the message still names them (row 21) | `private.delete_account` deletes only messages that person wrote | Yes, shown |
| The number clears when the split is settled or cancelled, or the payer leaves (row 21) | `settleIfDone` and `discardSquareUp` in `apps/api/src/modules/squareup/routes.ts`; the `pf37a` triggers | Yes; "payer leaves" shown |
| Link friends in the split see it, with the number while it is open (row 21) | `getGuestSquareUp`: only a friend with a part gets an answer | Yes |
| By hand: clear `square_up_guest_shares` and the chat message (section 4) | These are the two places on our server that hold the name after removal. Chat lines written by the system, plan history and notifications do not name link friends | Yes |

The friend's notice says this in both languages, and "What we keep" names the bill split.

### Major 2, what the browser keeps: closed

| What the document now says | Checked against | True? |
|---|---|---|
| Usual spend and areas stay, with no account tied to them (row 41, section 6 line 23) | `tonightly.web.answers` in `SignIn.tsx`. One place writes it, and nothing clears it | Yes |
| The list of plan links: code, title, day, up to 20, saved when a group plan's page opens | `linkPlans.ts`; called on load in `GuestApp.tsx`, before a name is typed. An "I decide" page does not save it, and the row says "group plan" | Yes |
| Up to 5 plans made without an account, browser and phone | `KEPT_PLANS_MAX = 5`; `browserPlans.ts`, `phonePlans.ts` | Yes |
| Web sign-out clears the session, device code, saved places, kept plans, the link list and those links' cookies (row 4) | `signOut` and `forgetBrowser` in `SessionProvider.tsx` | Yes |
| Phone sign-out clears onboarding answers, saved places and kept plans | `onSignedOut` in `Shell.tsx`, `forgetAccount` in `prefs.ts` | Yes |
| The party page and the fallback link page keep their own sign-in, device code and joined list, and web sign-out does not clear them | `store.ts` and `prompt.ts` under `apps/web/app/(guest)/_lib`. `forgetBrowser` touches neither | Yes |
| A plan link or kept plan can be removed on the Plans page | `KeptPlans.tsx`. Someone signed in can do it too | Yes |

The friend's notice has the sentence about the list in both languages. "Until you clear it" is right.

## The round 2 minors

| # | State |
|---|---|
| 3 What sign-out clears | Closed. Rows 4 and 41 and the commit in line 3 are right |
| 4 Who sees it | Closed. Plan members do see "we're here", "home safe" and the time of each (`apps/api/src/modules/night/routes.ts`) |
| 5 Branch history | Open on purpose, and not counted here. **Land the files as one new commit, not by fast-forward** |
| 6 "Eight" questions | Closed. "Eight" is left only for the advocate's questions and in notes on the past |
| 7 Items with no row | Closed. Row 43 matches the tables and access rules. Only the moderation notices are written today. We found no app code that saves to the other five tables |

## Minors

1. **[minor] Row 41 still leaves out a few small items. Line 92.**
   - **Phone: the area picked in Explore** (`tonightly.hub.area.*`, `apps/mobile/src/features/explore/hub/location.ts`), one name from our list of areas for each account. Phone: the trip time for each plan. Phone: the yes or no to Tilly and to the microphone. All stay after sign-out. These were there before this fix.
   - **Browser: the trip time picked** is listed as kept, but the row does not say how long it stays. It has no end date, and sign-out does not clear it (`tn.night.travel.v1`, `load.ts`).

   This breaks no promise. The tester notice says some things stay on the phone or browser, and section 4, step 7 clears them. That is why it is a minor.
   Fix: add the area, trip time and yes or no answers to the phone list, and "the trip time" to both "no limit" and "stay after sign-out".

2. **[minor] The bill split reads as if it were a limit. Lines 155 and 175.** "Any limits you save, such as budget, your part of a bill split, anything else you type" can be read as one list of limits. The Swahili has the same order.
   Fix: put "your part of a bill split" / "sehemu yako ya mgao wa bili" straight after "votes and suggestions" / "kura na mapendekezo yako".

3. **[minor] The Swahili tester notice names buttons that are in English. Line 135.** It says "tumefika" and "nimefika nyumbani salama". The buttons say "We're here" and "I'm home safe", and we found no Swahili version in the app. The same notice keeps "Privacy → Delete my account" in English for this reason. The meaning is the same in both languages.
   Fix: add the English button words in brackets. Leave the choice to the fluent speaker who reads it.

## English and Swahili

They say the same, sentence by sentence, in both notices and both consent lines. All the sentences this fix added are in both languages, in the same place. The counts below agree. This is a reviewer's reading. A fluent Kenyan speaker must still read them.

## Legal words, and anything that helps an attacker

- Nothing says the test is legal or cleared. Line 3 says the opposite, and each legal point is left for the advocate. This fix changed no legal point, so we did not read the law again.
- The new text says what is kept and where. It names no switch and no way in.

## Tests

Tests: pass

Document check, run on the local merge:

```
bad table rows []
s1 rows True 43
s6 rows True 24
paras 9 9 brackets 5 5 numbers same True
paras 8 8 brackets 4 4 numbers same True
```

Sentence counts are also the same in each pair, paragraph by paragraph. Every file path named in full exists. The only names not found are two patterns for backup files on the server and three `dpia/` files that are written without their `docs/legal/` folder.

Bill split, made-up data. The real `ps34` migration and the bill split part of the real `pf37a` migration, on small stand-in tables in a throwaway Postgres 16:

```
friend removed                split name: Linkfriend  amount: 50000  chat names friend: yes  open, number there
other member account deleted  split name: Linkfriend  amount: 50000  chat names member: yes
payer leaves plan             split name: Linkfriend  amount: 50000  cancelled, number cleared
plan deleted                  split name: none        amount: 50000  chat gone
```

The account deletion step there copied only the lines that touch messages and the person's row, not the whole function.

Not run: the API, web, phone and full database suites, because only documents changed. This machine has no Docker and no map extension for Postgres. The live staging server was not looked at. Screens were read in the code, not tapped.

Verdict: ready to land as one new commit. No blockers, no majors, three minors. The advice not to invite real people yet is right and should stand.
