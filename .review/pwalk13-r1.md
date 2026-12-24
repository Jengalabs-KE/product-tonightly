# pwalk13, round 1: venue staff

Sha walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830`
Blockers: 0, Majors: 4, Minors: 17
Rows walked: 10 of 10
To walk again: 6

**This is not `origin/main`.** The brief says to walk this commit (from `origin/oracle/stack-1224a`) wherever it says main.
The stand-in (`VENUE_MOCK`) was off the whole time. The web app ran as a production build.

**"To walk again".** pxvenue2 and pxrep2 are not in this commit or on main. Every row of table B was walked all the same.
I found no branch or brief for pxvenue2, so I could not check what it covers. If it already covers a fault below, drop that fault.

## Every row

The result is the worst fault that touches the row. Pictures are in `.review/pwalk13/`.

| # | Page | Person | Result | Faults | Picture |
|---|---|---|---|---|---|
| A1 | `/venues/[placeId]/menu` | owner | minor | N2 | none |
| A2 | `/venues/[placeId]/bookings` | owner | minor | N2, N3 | none |
| A3 | `/venues/[placeId]/help` | owner | minor | N2 | none |
| A4 | `/venues/mock-api/[...path]` | nobody | right | none | none |
| B1 | `/venues` | venue owner, not signed in | AGAIN after pxvenue2 (today: minor) | N4, N5 | none |
| B2 | `/venues/claim/[placeId]` | owner | AGAIN after pxvenue2 (today: major) | M2, N1, N6, N7 | `m2-code-works-until.png` |
| B3 | `/venues/terms` | owner | AGAIN after pxvenue2 (today: major) | M3 | `m3-terms-blanks.png` |
| B4 | `/venues/[placeId]` | owner, manager, host | AGAIN after pxvenue2 (today: major) | M1, N8 to N13 | `m1-public-page-stale.png` |
| B5 | `/venues/[placeId]/takes` | owner | AGAIN after pxrep2 (today: major) | M1, M4, N14 to N16 | `m4-reply-not-shown.png` |
| B6 | `/venues/*` as a stranger | member not of the venue, signed out, refused claim | AGAIN after pxvenue2 (today: minor) | N17 | none |

## Majors

### M1. "It's live on your page now", but the public page stays old for 10 minutes
- **Does:** the owner changes the hours, or sets "Closed for now", and saves. Then they press "View your public page".
- **Sees:** "Saved. It's live on your page now." The closed card also says "Guests see it at once". The public page still shows the old
  hours, no "Closed for now", and the old "Checked" date. A venue that has just closed is still shown as "Usually opens 7am".
- **Should see:** the change on the public page straight after the save, or words that say how long it takes.
- **Repeat:** open the public page once, save a change, press "View your public page". Tried on two venues: hours on one, "Closed for
  now" on the other. The API had the new values at once; the public page did not. The new hours showed after
  10 minutes, and "Closed for now" after 10 minutes too.
- **Takes too:** a new Take reached the public page about 3 minutes late. The code allows 5 minutes or more.
- **Where:** `apps/web/app/(consumer)/places/[placeId]/[[...slug]]/page.tsx:25` and `:33` keep the place for 600 seconds, and
  `apps/web/app/(consumer)/_lib/takes.ts:201` keeps Takes for 300. Nothing in `apps/web` clears them after a save. The words are in
  `_components/listing/useSave.ts:9` and `HoursCard.tsx:116`.
- **Picture:** `m1-public-page-stale.png` (public page on the left, the saved card on the right)

### M2. The claim code looks as if it has already run out
- **Does:** the owner claims a venue by WhatsApp code, at 3:06 in the morning Nairobi time.
- **Sees:** "The code works until 3:06." That is the time it is now. The code really works for 7 days.
- **Should see:** the day as well, for example "until Thursday 31 December, 3:06".
- **Repeat:** claim any venue with a listed WhatsApp and compare the time with the clock. Tried on two venues. The database
  says 31 December 2026 for both. An owner who believes it asks for a new code, sees the
  same thing again, and is stopped after 5 codes in an hour.
- **Where:** `_components/claim/ClaimFlow.tsx:383` prints only the hour. The 7 days are `CLAIM_CODE_DAYS` in
  `apps/api/src/modules/whatsapp/adapters.ts:489`.
- **Picture:** `m2-code-works-until.png`

### M3. The full venue terms are a draft with blanks, and owners are asked to accept them
- **Does:** the owner opens "Read the full venue terms" from the claim, then ticks "I accept the venue terms".
- **Sees:** "These terms are between [Company name] and the business", "Last updated: [date]", "KES [100] per seated booking (free until
  [date])", "[licensed payment partner]", "venues@[domain]", and a note to ourselves: "[advocate to confirm]".
- **Should see:** finished terms that name the company, the date, the fee and where to complain.
- **Not the same as the claim shows:** the claim says KES 100 from July 2027 and a reply within 15 minutes, with no blanks. The full
  text leaves the fee and its start date open, and adds rules on promoted spots and refunds that the claim does not mention.
- **Repeat:** open `/venues/terms`, with or without a claim. Tried from the claim and by its address.
- **Known:** the venue README, request 14, says it waits for the advocate. It needs an owner before real venues accept it.
- **Where:** `_lib/terms-full.ts:7`, `:8`, `:52`, `:78`
- **Picture:** `m3-terms-blanks.png`

### M4. The venue's public reply never shows on the venue's page on the web
- **Does:** the owner answers a Take under "Reply in public". A person then opens the place on the web and reads its Takes.
- **Sees:** the owner sees "Reply posted" and "Your reply". The person sees the Take with no reply and no sign that there is one.
- **Should see:** the venue's reply under the Take. It is the reason the owner wrote it.
- **Repeat:** post a reply from `/venues/[placeId]/takes`, then open the place and its Takes. Tried on two venues. One page was opened for
  the first time ever after the reply, so this is not the delay in M1. Phone and laptop width are the same.
- **Where it does show:** on the Take's own web page, `/takes/[takeId]`. The place page has no link to it. The phone app's code shows the
  reply on the place too; I read that and did not walk it.
- **Where:** `apps/web/app/(consumer)/_lib/takes.ts:6` drops the reply when it reads the Takes, and `_lib/TakesPanel.tsx:15` has no place for
  it. pxrep2's branch does not change this.
- **Picture:** `m4-reply-not-shown.png` (the owner's page on the left, the public page on the right)

## Minors

Paths are under `apps/web/app/(venue)/` unless they start with `apps` or `packages`.

- **N1. `/venues/claim/[placeId]`: privacy fault, details held back.** Severity: minor.
- **N2. The "opens soon" line is wrong in two ways.** "Menu upload and allergens opens soon" and "requests opens soon" should say "open".
  "Your claim and WhatsApp settings work now" leaves out hours, contact and Takes, which work too. `_components/ui.tsx:53`, `_lib/errors.ts:7`
- **N3. Bookings: "Upcoming" and "Past" can be pressed but change nothing** while the list is not open. `_components/bookings/BookingsPage.tsx:72`
- **N4. Search: a one-letter search shows its error with the old answer still under it** ("Nothing by that name yet"). `_components/VenueHome.tsx:132`
- **N5. Signing out and straight back in says "Too many tries"** to someone who tried once in the last 30 seconds.
- **N6. After the claim goes through, the card beside "is yours" still says "Not claimed"** until a reload. `_components/claim/ClaimFlow.tsx:71`
- **N7. Claim by keyboard:** after each step the focus goes back to the top of the page, and Enter in the name field does nothing.
- **N8. Overlapping hours are saved without a word.** Friday until 2:00am and Saturday from 1:00am both save. `_lib/hours.ts:43`
- **N9. "Saved. It's live on your page now." stays in green under a red error** when the next save is refused. `_components/listing/HoursCard.tsx:92` and `:101`
- **N10. Hours say "Not set" above a full week of times** when we hold no source for them. The checklist says "From another source" for the
  same hours. `_components/listing/HoursCard.tsx:33`
- **N11. "Almost there: send the code below" stays on the WhatsApp card after it turns to On**, with no code below. `_components/listing/BookingCard.tsx:105`
- **N12. "Walk-in only: no bookings" saves while booking requests on WhatsApp stay On.** Nothing points out that the two disagree.
- **N13. Added staff have no way in.** A host is told "not as part of this venue's team", though the page has a "Host (view only)" badge
  and host wording. An added manager can open the page but does not find the venue under "Your venues". The terms say "You can add
  staff", and no page does it. I added both by SQL, so no real person meets this yet.
- **N14. After 48 hours, a reply that was taken down gets its reply box back on reload.** The owner types a new one and is refused. Before the
  reload the page says it rightly. `_components/takes/TakesPage.tsx:88`
- **N15. Taking a reply down and posting again tells the guest twice.** `apps/api/src/modules/takes/social.ts:217`
- **N16. A rating of 3.5 is drawn as four full stars.** Screen readers hear 3.5. `packages/ui-web/src/components/Cards.tsx:102`
- **N17. An address with no such venue:** signed out it asks for a sign-in. Signed in it says "Check the params." with a "Try again" that
  can never work, or offers "Claim this venue", which leads to "We can't find that page".

## Seen, but left to pxvenue2 and not counted

The brief wants `/venues` to promise only what works. Today it does not. If pxvenue2 does not cover this list, count it as one more major.

- `/venues`, the claim's first page and the "Free plan" box promise menu, photos, allergy info and seeing bookings. None is open.
- The listing's Photos card has a working-looking "Add photos". It says "opens soon", in red, only after a photo was picked.
- The checklist asks for photos, menu and allergens, so nobody can pass 2 of 5. It says "About 10 minutes".
- The claim's last page says "editing your hours, photos and menu opens soon". Hours work now. It also says booking requests "are ready now"
  to an owner who just said no to them. `_components/claim/ClaimFlow.tsx:427`
- After a refused claim, `/venues` and the venue's pages say to claim again "with documents". Documents are not open. The claim itself says it
  rightly.

## What is right

- **Menu, bookings, help:** all say "opens soon" in plain words. Help gives an email address for corrections.
- **Stand-in:** GET, POST, PUT, PATCH and DELETE on four addresses under `/venues/mock-api/` all answer 404.
- **Claim by code:** a code sent from another number does nothing. The right number finishes the claim with no reload. The code is lost on a
  reload, and the page says so and offers a new one.
- **Claim by link:** a bad link is refused in plain words, the draft survives a reload, and the claim waits for our team.
- **Two people on one computer:** the second person sees nothing of the first on `/venues` or in the claim. An open second tab follows the sign-out too.
- **Listing:** hours past midnight, a closed day, contact, how to book, "Still right" and "Closed for now" all save. Wrong phone, website, age
  and a phone number in the description are refused in plain words. Leaving with unsaved changes asks first.
- **Who may change:** owner and manager can. A host gets nothing, on the page or through the API.
- **Takes:** one reply each, edit, take down, post again within 48 hours, and report all work. Phone numbers and offers for a changed review
  are refused. After 48 hours Edit goes, and an edit form left open is refused.
- **Strangers:** a member of no team, a signed-out person, a person with a waiting claim and one with a refused claim see no venue data on
  any of the five pages. As a stranger, six venue calls to the API and one staff call all answered 403.

## How it was walked

- Phone width 393 for every row, laptop width 1440 and dark theme once for every page (the stranger's notice at phone width only). No words were cut off and nothing scrolled sideways.
- Slow connection: the listing and Takes. Both show a loading shape and are ready in about 9 seconds. No error.
- Console: no page errors. The only lines were the browser's own notes for calls that were rightly refused (400, 403, 409).
- **By SQL:** the manager and the host, one founder role for refusing the claim, and moving the 48 hours. **By API:** the two guests' Takes and
  the refusal itself, through the real staff route. **By the harness:** the venue's WhatsApp messages.
- Not walked: claim by documents (closed on purpose), and the iPhone and Android time pickers.
