# pxvenwords-chk: do the venue pages promise only what works?

Round: 1
Findings: 11
Blockers: 0
Majors: 3
Minors: 8
Tests: pass

Checked: `venue-web-copy-fixes-x62nvg` at `45c92ed59`, merged locally with `origin/main` at `9da3f1079`. The merge was clean and was not pushed.
Checker: a session that did not write the change. Report only, nothing fixed. The code was read and the page tests were run. No page was opened in a browser and no database was started.

**Verdict: fix needed.** The new words are nearer the truth than the old ones. Three promises still do not work on main: booking requests on WhatsApp, claiming in the web app, and what the website says happens after its form. All three can be fixed with words.

## What a venue can do on main today

| Thing | WhatsApp on (claims open) | WhatsApp off (claims closed) |
| --- | --- | --- |
| Claim a venue in the web app | **No.** The venue terms are a draft (`packages/contracts/src/listings.ts:75`, `final: false`), so the server refuses (`apps/api/src/modules/whatsapp/routes.ts:156`) | No, and no claim is offered |
| Turn on booking requests | **No.** Refused for the same reason (`routes.ts:241`) | No, and it is not offered |
| Get a booking request from Plansy | **No.** See major 1 | No |
| Fix hours and details | Yes, for someone already on the venue's team | The same |
| Reply to Takes | Yes, for the owner or manager of a claimed venue | The same |
| Menu, photos, bookings list | No | No |
| Ask for a removal without an account | Yes, by the site form or by email | The same |

"Claims open" follows one setting, `WA_WITH_API=1`. It does not look at the terms, so claims can be "open" while no claim can be sent.

## Majors

1. [major] **"Get booking requests on WhatsApp" does not work for any real venue, with WhatsApp on or off.**
   - New sentences: `apps/web/app/(venue)/_components/VenueHome.tsx:27` (claims open) and the page description in `apps/site/src/pages/venues/index.astro:13`.
   - Older sentences left in place: `venues/index.astro:17` and `:28`, `apps/site/src/components/sections/ForBusiness.astro:18`.
   - Why, first: nobody can turn requests on while the terms are a draft.
   - Why, second: final terms alone would not fix it. The worker can handle a `booking_request` job (`apps/api/src/modules/whatsapp/jobs.ts:327`), but only tests queue one. The booking agent that is wired in works with demo venues only (`apps/api/src/modules/bookings/agent/store.ts:134-138`).
   - This confirms the first known limit in the author's hand-over. The author followed the brief.
   - On `venues/index.astro`, lines 17 and 28 sit under "once we open", so they read as a plan. The description, `ForBusiness.astro:18` and the venue home have no such words.
   - `venue-home.test.tsx` checks that this promise is there when claims are open. It must change with the words.
   - Smallest fix: move booking requests into the "come later" sentence until something sends them.

2. [major] **With claims open, the venue home and claim pages offer a claim that cannot be sent.**
   - Where: `VenueHome.tsx:27` "Claim your listing free", `ClaimFlow.tsx:113` and `:331` "Claim it free to fix your hours and details, and to reply to Takes", `Shell.tsx:74` "Claim, fix your page and reply to Takes."
   - What happens: the person signs in, picks a proof and gives a name. The terms step then says the terms are not final and shows no send button.
   - The refusal itself is honest. The invitation before it is not. The offer to claim was there before; this branch rewrote the sentences and kept it.
   - With claims closed the same pages offer no claim. That is right.
   - Smallest fix: say on the first screen that claims cannot be sent yet, or offer claims only when the terms are final.

3. [major] **The website says its form leads to a WhatsApp code, a Claimed badge and an editable page. None of the three follows from that form.**
   - Where: `apps/site/src/pages/venues/index.astro:37` and `:38` (both rewritten here), `:29` (the badge in "What you get"), and the older thank-you line "Once Plansy is open, your page is yours to edit."
   - Code: a claim code is made only for a claim sent in the web app by a signed-in person (`routes.ts:138-147`, `:182`). Nothing makes one for a website claim.
   - Badge: a website claim has no account on it. Approving it sets the owner only when there is an account (`supabase/migrations/20261224060000_pwfix_claims_01_code_answer.sql:68-73`). The badge is on only when an owner is set (`20261130102000_b08_21_review_small_guards.sql:12`). So an approved website claim gets no badge.
   - Editing: the same step skips the team row, so nobody can edit.
   - Also: the staff page never shows the contact the person gave (`apps/admin/app/(console)/claims/[id]/page.tsx`). I found no other way for staff to read it. So "we'll contact you" may not work either.
   - Smallest fix: say only that a person checks the claim, and that the owner then signs in to Plansy to claim the page and edit it. The last part is true only once major 2 is settled.

## Minors

New or changed here:

4. [minor] `VenueHome.tsx:27`, claims closed. "Fix your hours and details, and reply to Takes" is true only for someone already on a venue's team. Anyone else signs in and reads "There is no venue on this account yet." The page does not say so before sign-in.
5. [minor] `ListingPage.tsx:31`. If the listing cannot load because its route is missing, the page now says photos and menu come later, then "You can fix your hours and details ... now". In that one case hours cannot be edited. It cannot show on main, because the route is there. The old words were right for this case.

Older promises, not made by this branch:

6. [minor] `BookingCard.tsx` (WhatsApp card intro), `_lib/labels.ts:55` and `BookingsPage.tsx` (intro) say Tilly sends requests to the venue's WhatsApp, and "Reply to requests on WhatsApp, as you do now." The same fault as major 1, on pages behind sign-in. The bookings intro shows above "The bookings list comes later."
7. [minor] The Listing tab still has an "Add photos" button that always ends in "comes later" (`PhotosCard.tsx`). "Get your page ready" still counts photos, menu and allergens (`_lib/checklist.ts`), so no venue can finish it.
8. [minor] Three places still offer documents as proof, but upload is closed: `VenueHome.tsx:117`, `VenueArea.tsx:159`, and the claim steps at `ClaimFlow.tsx:316`.
9. [minor] "Document upload opens soon" (`ClaimFlow.tsx`, two places) does not match the new "comes later". Nothing on main serves it.
10. [minor] The side bar says "Inbox and insights come with Pro, later in 2027." It matches the pricing plan, but nothing for it is built.
11. [minor] "usually within 1 working day" and "about 10 minutes" are still typed in with nothing behind them. They are U85 and U89 in the claims list.

## Sentence by sentence

| New sentence | True today? |
| --- | --- |
| Venue home, claims open | Hours, details, Takes: yes, once on the team. Claim: no (2). Booking requests: no (1) |
| Venue home, claims closed | Yes, for an existing team (4) |
| "Menu, photos and the bookings list come later." (all places) | Yes, they are closed. No date is given |
| "Is your venue's entry wrong, or should it come down?" with the form or email | Yes, in both cases, claims open or closed |
| "Menu upload and allergens", "The bookings list", "Remove-or-correct requests" come later | Yes |
| "You can fix your hours and details, and reply to Takes, now." | Yes, wherever it can show on main (5) |
| "Editing your photos and menu comes later." | True, but it cannot show on main (5) |
| Claim pages, two intros | What a claim gives: yes. That you can claim: no (2) |
| After a claim: "Next: fix your hours and details, and reply to Takes." | Yes |
| Side bar, claims open | Claim: no (2). The rest: yes |
| Side bar, claims closed | Yes |
| Website: "Fix your hours and details.", "Reply to Takes." | Yes, for a claimed venue with an account. Not by the website form alone (3) |
| Website description | Booking requests: no (1) |
| Website, how claiming works, steps 2 and 3 | "A person on our team checks": yes. Code, badge and editing: no (3) |

The website does not look at the WhatsApp setting. It says the same with WhatsApp on or off.

No legal words were changed by the branch, and none are written here.

## Tests

On the local merge:

```
web, all venue page tests and legal-links   Test Files  23 passed (23)   Tests  154 passed (154)
site, pnpm test                             # tests 39   # pass 39   # fail 0
web  tsc --noEmit                           exit 0
web  eslint "app/(venue)"                   exit 0
site astro check                            0 errors, 0 warnings, 0 hints
site eslint src tests                       exit 0
```

- The first web run failed in 16 files because the shared packages were not built. The build tool (turbo) does not start on this machine, so they were built with pnpm. The run above is after that.
- The tests pass because they check the words, not whether the words are true.
- Not run: the site build, the API and database tests (no such code changed), and any browser check.
