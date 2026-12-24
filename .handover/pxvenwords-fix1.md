# pxvenwords-fix1

Status: finished
Run as: the model set in the brief, effort medium.
Branch: pxvenwords-fix1-de5y60 (venue-web-copy-fixes-x62nvg with main merged in).

## What changed

Words only. No feature, route, legal text or switch changed. Where a sentence depends on `VENUE_TERMS.final`, the page reads the existing switch.

1. Booking requests "come later": venue home, website venue pages (description, lead, both lists), the WhatsApp card intro, the Bookings tab intro, the request label, the claim step list and the line after a claim.
2. While the terms are a draft, the venue home, both claim intros and the "not on this team" page say claims cannot be sent yet. The sign-in lines and side bar no longer invite a claim.
3. Website: after the form, "A person on our team checks your claim." Editing needs a claim in Plansy, once the venue terms are final. The code, the badge step and "we'll contact you" are gone. The FAQ now says venues and organisers "can send us a claim".

Minors: 4 fixed (hours and Takes are said to be for people already on a team). 6 fixed. 8 fixed (no documents offered while upload is closed). 9 fixed ("comes later").

Line for STATUS.md: pxvenwords-fix1: the three majors of pxvenwords-chk closed with words. Not landed.

## Tests run

- web, `vitest run "app/(venue)" src/legal`: `Test Files  23 passed (23)`, `Tests  156 passed (156)`
- web `tsc --noEmit`: exit 0. `eslint "app/(venue)"`: exit 0
- site `pnpm test`: `# tests 40`, `# pass 40`, `# fail 0`
- site `astro check`: `0 errors, 0 warnings, 0 hints`. `eslint src tests`: exit 0 (run before the last web-only edit)
- The first site run, straight after install and before `astro check`, showed `# fail 15`. The output was not examined; the later run passed.

Not run: full suite, site build, browser check.

## Done when

1. Booking requests are "come later" wherever they were promised: done. See known limits for text left as it is.
2. No claim invitation without saying claims cannot be sent: done on the venue pages.
3. Website says only what follows from its form: done for the claim steps and thank-you.
4. Tests for the old words changed: done.
5. Plain wording minors fixed, the rest listed: done.

## Known limits and what is left

Minors not fixed:
- 5: the "photos and menu come later" notice still adds "You can fix your hours" when the listing route is missing. It cannot show on main.
- 7: "Add photos" button and the checklist rows for photos, menu and allergens (not words only).
- 10: "Inbox and insights come with Pro, later in 2027."
- 11: "usually within 1 working day" and "about 10 minutes" (the latter now shows only with final terms).

Left as it is, for Nilay or the merge session to judge:
- The website form's WhatsApp checkbox ("Plansy may send booking requests ...") is consent wording, not changed.
- The opt-in question and venue terms text are legal wording, not changed.
- The takedown policy still offers "a free claimed page": policy text, not changed.
- The "Claimed badge" stays in "What claiming your page gives you": true for a claim sent in Plansy.
- The website says claiming opens "once our venue terms are final". It does not read the switch, so change it when the terms are final.
- Found by the check, not words: staff cannot see the contact a website claimant gave, and approving a website claim gives no owner or badge.
- The public place page's "Claim this page" button sends a request a person checks; not changed.
