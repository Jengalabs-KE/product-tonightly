# pwalk16, round 1: public website, and pages that must stay hidden

Walked: `9f6e3dfc7f785c47a50a99e0ec2a627a6d82a830` (`oracle/stack-1224a`)

Blockers: 0, Majors: 3, Minors: 18

Rows walked: 15 of 15

To walk again: 8

Local only, made-up people, 24 Dec 01:50 to 02:05 Nairobi time. 393 px first, then 1440 px, then dark. Slow connection on the website's `/` and `/venues`. Two majors are privacy faults: only the page and the severity are written here.

## Rows

A fault on two pages is counted once. "AGAIN" rows were walked in full; none of their tasks is in this commit or on `origin/main`. The result in brackets is what the page is today.

### Table A

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| website `/venues` | venue owner | major | M1, m1 | |
| website `/organisers` | event organiser | major | M1, m1 | M1 |
| website `/support` | anybody | right | | |
| website `/thanks`, `/thanks/not-sent` | person who sent a form | minor | m1, m2 | |
| website `404` | anybody | right | | |
| web `/trending`, `/trending/[placeId]`, `/sources`, `/u1/events`, `/u1/events/[eventId]`, `/u1/places/[placeId]`, its `/photos` and `/sources` | anybody | minor | m3 to m7 | |
| web `/view-as`, `/view-as/guest/[code]` | anybody; reviewer as organiser, friend and guest | minor | m7 to m9 | |

### Table B

| Page | Person | Result | Faults | Picture |
| --- | --- | --- | --- | --- |
| website `/` | anybody | AGAIN after pm6 (minor) | m1, m10 to m12 | |
| website `/takedown` | anybody | AGAIN after pxterms2 (minor) | m1, m13, m14 | |
| website `/privacy` | anybody | AGAIN after pxterms2 (major) | M2, m15 | |
| website `/privacy/app` | anybody | AGAIN after pxterms2, pxanyage (major) | M3, m15, m16 | |
| website `/terms` | anybody | AGAIN after pxterms2, pxanyage (minor) | m12 | |
| website `/child-safety` | anybody | AGAIN after pxterms2, pxanyage (minor) | m17 | |
| website `/delete-account` | member, by the steps on the web app; phone steps read in the code | AGAIN after pxterms2, pxdel (minor) | m18 | |
| website `/sitemap.xml`, `/robots.txt` | search engines | AGAIN after pxterms2 (right) | | |

## Majors

### M1. `/organisers` and `/venues` do not say that Plansy is not open yet

- **Does:** opens `/organisers`, fills in an event for 30 Dec 2026, taps "Send my event". Done twice, at 393 and 1440 px.
- **Sees:** "We check it, then it shows up for people making plans", "It goes live", then "Thanks, your event is in the queue. We'll check it and let you know when it's live."
- **Why it is wrong:** the home page's questions say Plansy opens "in 2027, starting with a small group". Nobody can see this event before its date. Neither page says so. `/venues` says "Groups use Plansy to pick where to go" and "Then your page is yours to edit".
- **Should see:** when Plansy opens, near the top and in the "sent" message, and what happens to an event dated before that.
- **Where:** `apps/site/src/pages/organisers/index.astro:16-17,25-27,67-68`, `apps/site/src/pages/venues/index.astro:16-17,63-64`; the date is only in `apps/site/src/components/sections/Faq.astro:10`.
- **Picture:** `pwalk16/M1.png`

### M2. website `/privacy`

Privacy fault, details held back. Major. May be in pxterms2's work already.

### M3. website `/privacy/app`

Privacy fault, details held back. Major. Tried twice. May be in pxterms2's work already.

## Minors

1. **Without scripts, a wrong contact is taken as sent.** `/venues`, `/organisers`, `/takedown` and the waitlist, on a normal build. Type "not a phone" as the contact and send: `/thanks/` says "Thanks, we've got it. We'll be in touch." We cannot be. The local dev receiver does refuse it. My stand-in for the host took every post, so the host's own checks were not tested. (`FormShell.astro:20`)
2. **`/thanks` and `/thanks/not-sent`.** Opened directly, `/thanks` says "Sent. Thanks, we've got it" when nothing was sent. Nothing on a normal build ever leads to `/thanks/not-sent`: only the dev server sends people there. The two pages are clearly told apart. The waitlist without scripts also ends on `/thanks` with no referral code, though the questions promise one. `apps/site/README.md` still says the send button stays off without scripts.
3. **`/trending` and `/sources` stay closed with the setting on** if the app was built without it. They answer 404 while the other six open, so "Back", "How we count" and "All our sources" on those lead nowhere. They are fixed at build time. The note in `apps/web/src/consumer/lib/config.ts` ("Read on each request") is wrong for them. Built with the setting, all eight open.
4. **Three of the five example trending places do not open:** Stage Nine Bar, Sauti Lounge, Chai na Chapo. They say "This place didn't load. You may be offline, or something went wrong on our side." "Try again" never helps. The example has no page for them.
5. **All example photos are broken pictures.** The page's own security rule blocks the made-up address. Seen on `/u1/places/[placeId]` and its `/photos`.
6. **Example times and spacing.** "Updated today 6am" and "Checked today 6am" were shown at 2am. On the `/u1/places` pages the back link touches the yellow "Example data" line.
7. **A closed page still gives its name in the browser tab:** "View as (staging) · Plansy", "Trending in Nairobi · Plansy". The page itself is a proper "We can't find that page".
8. **`/view-as` has no side margins.** Text and cards touch the screen edge on a phone; on a laptop the page sits hard left.
9. **`/view-as/guest/x!`** shows one line of raw text, "That is not a plan link.", with no way back. A code of the right shape that does not exist gives a proper page.
10. **Phone header has no menu.** Venues, Organisers, How it works and FAQ are in the laptop header only. On a phone they are far down the page or in the footer. (`Header.astro`, `hide-sm`)
11. **Joining the waitlist twice** with the same contact gives "You're on the list" and a second, different code. The "You're already on the list" message never shows on a normal build.
12. **Names of buttons that are not in the app.** The home page says: tap "This is wrong" in the app. The terms, section 8, say: use "Remove or correct this". The app says "Report a problem".
13. **`/takedown` gives no other way to reach us.** When the send fails it says "That didn't work on our side. Try again in a moment." There is no email address on the page, though it promises 24 hours.
14. **Leaving the waitlist asks for a listing.** "What is it about?" (the venue or event, as it appears on Plansy) and "How are you connected to it?" must be filled in even for "Remove my waitlist details".
15. **Tables on `/privacy` and `/privacy/app` are cut off on a phone.** The "Why" column is off the screen with no sign that the table slides.
16. **`/privacy/app` is not the same as the web app's `/privacy`.** The app shows a short summary that says the full notice comes "before the public launch". It has no company, no contact and no link to the full one. The website says its notice is for iPhone and Android only, so web users have no full notice.
17. **`/child-safety`:** it says to choose "Sexual content" or "Something illegal" on a Take, a comment or a profile. A person's report has no "Something illegal". (`apps/mobile/src/features/takes/Report.tsx:30-38`)
18. **`/delete-account` steps fit the phone app, not the web app.** On the web there is no "Settings": it is Me, "Privacy and your data", "Delete my account…". The page also says both "sign in again to keep your account" and "email us and we stop it"; the app says the first. It leaves out that your part of a shared bill stays, without your name.

## `/venues`: every promise (known, not counted as faults)

| Sentence on the page | In the app at this commit |
| --- | --- |
| "Fix your hours, menu, photos, prices and allergy info. Changes go live at once." | Hours and listing details: yes. Menu and photos: marked "pending" in `apps/web/app/(venue)/_lib/routes.ts`. Known as U61. |
| "Booking requests from groups on WhatsApp. Reply yes, no or another time. No new app." | The venue's WhatsApp opt-in is there. The sending was not checked. |
| "Get their booking requests on WhatsApp" (top of the page, and the search description) | As above. |
| "A Claimed badge, so guests know the details come from you." | Not checked. |
| "See the bookings that came from Plansy." | The bookings list is marked "pending". |
| "We check the venue is yours: a code…, a link…, or your business permit." | Sending the permit "opens soon" on the claim page. |

## Home page promises already in the register

Seen again, not counted: "What's on, checked today" (U57), "a person checks anything new or unclear" (U58), sample listings with no "Example" to see (U59), "data providers we pay" (U60), voice notes and WhatsApp for Tilly (U87), "10 places up" (U88). See `docs/quality/SCREEN-CLAIMS-2026-12-22.md`. Expected in pm6; walk again after it.

## What was right

- **Website forms** (393 and 1440 px): an empty form and a missing field show a plain message at the field and move there. With the receiver failing (500, 404) or cut off, the page says nothing was sent or to try again, and keeps what was typed. A good send reaches the local receiver.
- **Links:** every internal link and anchor on all 13 pages works. A made-up address gives a real 404 with a way home. No outside requests, no script errors, no sideways page scroll. Dark theme and the theme button work and are kept.
- **Keyboard:** every control on `/`, `/venues`, `/organisers`, `/takedown` and `/support` can be reached. On `/` the test counted closed answers' links and grouped choices as not reached, which is normal.
- **Slow connection** (400 ms, 50 KB a second): the heading shows in 0.6 s; all loaded in 1.4 s (`/venues`) and 2.9 s (`/`).
- **Support:** one address, `support@nucleus.business`, the same on every page, and the company site. Nothing was sent.
- **24 hours** is the same on `/takedown`, `/support` and the home page.
- **`/terms`** has the same words as the web app's `/terms`. Open marks in brackets are known.
- **Sitemap:** ten addresses, all exist. `robots.txt` keeps `/thanks/` out.
- **Hidden pages:** all eight answer 404 with no setting, with production as the name, with production and `TONIGHTLY_U1=fixtures` together, and with staging alone. That holds for a build made with the setting on. With it, each says "Example data. These places, prices and numbers are made up." and asks not to be indexed. No link from another page leads to them.
- **`/view-as`:** 404 with no name, production and local. With staging as the local name, voting, locked and happened plans opened as organiser, friend and guest, with the right person each time.
