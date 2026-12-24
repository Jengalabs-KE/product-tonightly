# pxvenwords

Status: finished
Run as: the model set in the brief, effort medium.

## What changed

Words only. The venue pages and the website's venue pages now name what works: hours and details, replies to Takes, booking requests on WhatsApp. Menu, photos and the bookings list "come later", with no date. The venue home shows how to get a wrong entry corrected or taken down (the existing `RemovalContact`). No feature, route, upload or legal text changed.

## Line for STATUS.md

pxvenwords: venue home and website venue pages promise only what works today, and the venue home shows the removal way. Words only. Not landed.

## Old and new sentences

Venue home (`VenueHome.tsx`)
- Old: "Claim your listing free. Fix your hours and details now, reply to Takes, and see the bookings Plansy sends you. Menu, photos and allergy info come next."
- New: "Claim your listing free. Fix your hours and details, reply to Takes, and get booking requests on WhatsApp. Menu, photos and the bookings list come later."
- Old (claims closed): "Fix your hours and details now, and reply to Takes. Menu, photos and allergy info come next."
- New: "Fix your hours and details, and reply to Takes. Menu, photos and the bookings list come later."
- Added: "Is your venue's entry wrong, or should it come down? " then "Use the public form on our site." or "Email (support address)."

Parts not open yet (`errors.ts`, `ui.tsx`; Menu, Bookings, Remove or correct tabs)
- Old: "Menu upload and allergens open soon." New: "Menu upload and allergens come later."
- Old: "The bookings list opens soon." New: "The bookings list comes later."
- Old: "Remove-or-correct requests open soon." New: "Remove-or-correct requests come later."
- Old, after each: "Your hours, contact details and Takes work now." New: "You can fix your hours and details, and reply to Takes, now."
- Old (error text): "This part of the venue page opens soon. Your hours, contact details and Takes work now."
- New: "This part of the venue page comes later. You can fix your hours and details, and reply to Takes, now."
- The "Need something removed or corrected now?" line is unchanged.

Listing page (`ListingPage.tsx`)
- Old: "Editing your hours, contact, photos and menu opens soon." New: "Editing your photos and menu comes later."

Claim pages (`ClaimFlow.tsx`)
- Old, after a claim: "Next: your Takes [and booking requests] are ready now; editing your hours, photos and menu opens soon."
- New: "Next: fix your hours and details, and reply to Takes. Menu, photos and the bookings list come later." The "Booking requests on WhatsApp are on." sentence still follows for a venue that opted in.
- Old, two intros: "... to fix your hours and details, and to see bookings from Plansy. Menu, photos and allergy info come next."
- New: "... to fix your hours and details, and to reply to Takes. Menu, photos and the bookings list come later."
- Made-up-data (mock) text is unchanged.

Side bar (`Shell.tsx`)
- Old: "Claim, fix your page and see bookings." New: "Claim, fix your page and reply to Takes."

The two claim intros and the side bar were not in the brief's list. They made the same bookings promise, so they are fixed too.

Website, `venues/index.astro`
- Description. Old: "... Keep your hours and details right, and get group booking requests on WhatsApp." New: "... Fix your hours and details, reply to Takes, and get booking requests on WhatsApp."
- What you get. Old: "Fix your hours, prices and details now. Menu, photos and allergy info come next." New: "Fix your hours and details." and "Reply to Takes."
- Old: "See the bookings that came from Plansy." New, under the list: "Menu, photos and the bookings list come later."
- How claiming works, step 2. Old: "We check the venue is yours: a code to the phone or WhatsApp number on the listing, a link from your official Instagram or website, or your business permit."
- New: "After you send the form, a person on our team checks the venue is yours. They may use a WhatsApp code sent from the number on your listing, a link from your website or Instagram, or your business permit."
- Step 3. Old: "Your page gets the Claimed badge and you can edit it." New: "Your page gets the Claimed badge, and you can fix your hours and details."

Website, `ForBusiness.astro`
- Old: "Fix your hours and details now. Menu, photos and allergy info come next." New: "Fix your hours and details.", "Reply to Takes.", and under the list "Menu, photos and the bookings list come later."

## Checked on main

`_lib/routes.ts`: photos, menu, bookings list, removal requests and document upload are still pending. Listing, claims, WhatsApp opt-in and Takes replies are live. None of the closed parts has opened.

## Tests run

Only the files beside the change, not the full suite.
- Web, vitest on venue-home (new), screen-claims, no-whatsapp, bookings, claim-done, claim-name, client, booking-terms: `Test Files  8 passed (8)`, `Tests  35 passed (35)`.
- Web `tsc --noEmit`: exit 0. `eslint "app/(venue)"`: clean.
- Site `pnpm test`: `# tests 38`, `# pass 38`, `# fail 0`. Site build (`astro check` and `astro build`): `15 page(s) built`, complete. `eslint src tests`: clean.
- At 375 wide, the venue home (signed out), the website home and the website venues page do not scroll sideways. Pages behind sign-in were not looked at.

## Done when

1. Venue home names hours and details, Takes replies and WhatsApp booking requests, and says what comes later: done.
2. Removal line with `RemovalContact`: done.
3. Menu, Bookings and Remove or correct say "comes later"; the "works now" words are up to date: done.
4. ListingPage and the page after a claim no longer say editing hours opens soon: done.
5. Website venue pages say the same: done.
- Every sentence matches main: see the first known limit.
- Tests pass: yes, the ones listed.
- Old and new sentences listed: above.

## Claims list rows

`docs/quality/SCREEN-CLAIMS-2026-12-22.md` (not edited): U86 (row 189) is settled. U61 (row 198) stays settled, with new words. U85 and U89 are not touched.

## Known limits

- **Booking requests:** the brief says they work, and the opt-in and reply handling are on main. I found nothing on main that queues a request to a real venue (the claims list says the same at row 138). The words follow the brief. Please check before launch.
- The Listing tab still has a photos card and "Get your page ready" rows for photos, menu and allergens, as if they were open. Outside this task.
- The claim page still says "Document upload opens soon." It is true that it is closed; the wording was not changed.
- The "Editing your photos and menu comes later." line shows only if the listing route is missing, which it is not on main.
- The brief quoted the old "works now" words as "Your claim and WhatsApp settings work now". Main said "Your hours, contact details and Takes work now." The new words leave WhatsApp out, because it is hidden when claims are closed.
- main gained one commit (privacy page tables) while this ran. Not merged here.

## What is left

The merge session lands it and tests the merged result.
