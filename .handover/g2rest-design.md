Status: finished
Model and effort I ran as: opus, medium

What I did: Rebuilt screens-rest.js, screens-android.js and screens-web.js on the kit (no inline margin, font, colour or background styles left). Fixed every blocker and major in audit 01 for the rest, Android and web parts, plus most minors.
Added 17 state and flow screens (empty, loading, error, guest done, guest closed). Android is now night-first in dark and uses M3 chips. Web home has the Today feed with side scrims. The guest flow follows W1 and W2.
Take uses one half-step rating input. Found two kit class collisions and worked around them locally (see KIT REQUEST).

Files changed: design/prototype-v2/screens-rest.js, design/prototype-v2/screens-android.js, design/prototype-v2/screens-web.js, .handover/g2rest-design.md

Tests run and result:
- shoot.py on all 35 group ids (the 18 brief ids plus 17 new state screens), light and dark: pass. 70 shots. I looked at every one, fixed what I saw (hidden Ask rows, the keypad's last row, chat cards, the phone field bar, the desktop search width, wrapped labels) and re-shot. Shots are not committed.
- check-kit.sh, my files. Before: rule 5 (inline style) android 25, rest 50, web 32 = 107; every other rule 0. After: 0 on every rule for all three files. Totals: rule 5 went from 540 to 433, and rule 2 is back to its baseline of 17.
- Board render: `chromium --dump-dom ... | grep -c 'class="fr '` = 212, which is 2 x 106 screens (89 before + 17 new). No script error (checked with Playwright pageerror on the screens I probed).
- git diff --stat origin/main:
  .handover/g2rest-design.md             |   +
  design/prototype-v2/screens-android.js | 152 +++++++----
  design/prototype-v2/screens-rest.js    | 454 ++++++++++++++++++++++++---------
  design/prototype-v2/screens-web.js     | 214 +++++++++++-----

## Findings fixed (audit 01, rest, Android and web)

| Finding | Change | Screen id |
| --- | --- | --- |
| Major: "Nothing planned. Yet." white text on bright plates | Photo sits above a solid card; no text on the photo | tonight-new |
| Minor: diet × target about 24pt | Diet note is now a card with Add (tinted) and Not now (plain), each with a 44pt hit area | tonight-new |
| Major: Ask top result shows verification three times and two photo tags | Kept the seal and one tag ("Fits all 6"). The Verified tag is gone | ask |
| Minor: Ask search has no clear button; action bar mixes heights | searchField with clear; every action is a size-sm button | ask |
| Minor: Tilly cards have no actions (F-6) | Each card has Plan it, Details and Save; chips shortened so none run off the edge | tilly |
| Minor: Take empty stars vanish; × goes to Square up | Kit star-off colour; half-step input with 44pt hit per star; close returns to the place page | take, take-empty |
| Minor: Seen shows two status signals; reactions under 44pt | One status (Booked with Plansy); reactions are kit react chips (44pt) | seen |
| Minor: Profile "6 of 24" looks like a link; 4 stamp styles; 3 badges | Muted sub line; two stamp styles (earned, not yet); two tags | profile |
| Minor: rainbow tiles in Settings | iconNeutral tiles | settings |
| Minor: welcome note explains the interface | "Continue with Apple" is a tinted second button; legal line instead | welcome |
| Minor: phone cramped under back; no label; button looks enabled | 68px under the nav, label "Mobile number", helper, Send code disabled at 8 of 9 digits | phone, phone-error |
| Minor: "Resend in 0:24" is body text | Disabled plain button; code-error shows it active | code, code-error |
| Major: Android dark not night-first | Dark mode is a full-bleed poster with title and search on the photo | tonight-android |
| Major: Android hero text over the bright table | scrim:'strong', subject lifted with pos | tonight-android |
| Minor: bell duplicates Activity | Removed | tonight-android |
| Major: Android place too dense | Name and seal, one meta line, one ratings line, 2 assist chips, 3 tonal actions, facts in Details | place-android |
| Minor: iOS buzz() and glass "1 of 24" tags on Android | M3 assist chips; dots only | place-android |
| Minor: "Tilly's pick" uses the iOS tag | M3 suggestion chip in tonal Jacaranda | huddle-android |
| Privacy (spec 11): greyed faces of non-voters, out avatars | Only In by name (Achieng is in · 1 maybe · 2 pass); voter faces with no choice shown | huddle-android, all heroes |
| Blocker: web-home hero meta unreadable | scrim:'side', both:true and pos | web-home |
| Major: web home missing the Today feed | Trending (with source lines), This weekend (sorted by date), Collections (full scrim) | web-home |
| Minor: Friends went column ragged | 5 rows, column stretches to the hero | web-home |
| Minor: web-place "Report a problem" wraps; wrong card title; buttons float | Own stacked lines; "Add to Friday dinner?"; buttons aligned to the title row | web-place |
| Major: web-guest hero hard to read | Side scrim plus a different photo from the option thumbnails | web-guest |
| Minor: guest rows have no container in light; W1 gaps | kitCard rows; "Picks close Fri 6pm · 2h 18m left"; "None of these work for me"; letter chips | web-guest |
| Major (guest-done, W2): "Get updates on WhatsApp" missing | New web-guest-done: WhatsApp is the filled button, Done is plain, name field optional | web-guest-done |
| Minor: web-home-390 hero and feed; location icon lost | Strong scrim, Trending and This weekend shelves, location with icon and picker | web-home-390 |
| Minor: web-place-390 logged-out action; rating cells | "Plan this with friends", "Get the app" in the top bar, compact body (no longer uses placeBody) | web-place-390 |

Note: guest and guest-done (390) live in screens-ios.js (G1). I fixed their W1 and W2 gaps on the web versions in my file.

## State screens added
- Onboarding: phone-error, code-error
- Home: tonight-new-loading (tonight-new is the empty state)
- Ask: ask-loading, ask-empty, ask-error
- Tilly: tilly-error
- Take: take-empty
- Seen: seen-empty, seen-loading
- Profile: profile-empty
- Android: tonight-android-loading
- Web: web-home-loading, web-place-error, web-guest-done, web-guest-closed

## data-go targets checked (all exist)
allergies ask ask-loading booking buzz code collection diet event explore its-on me menu new-plan notif-settings persona phone place place-android plan-home privacy re-plan report saves seen stamp-earned take take-empty take-voice tilly tonight-android tonight-new vote-list web-guest web-guest-done web-home weekend welcome whatsapp. Nothing in my files is dead.

## Scores (mine)
| Screen | Score | Why |
| --- | --- | --- |
| welcome | 9 | One filled button, Apple as tinted, calm sheet, real photo |
| phone (+error) | 9 | Kit phone field, label, helper, true disabled state, clear error |
| code (+error) | 9 | Kit otp, resend as a real control, recoverable error |
| tonight-new (+loading) | 9 | Solid first-run card, Tilly note with two clear choices, a clean shelf |
| ask (+loading, empty, error) | 9 | One verification signal, labels in the line, every state covered |
| tilly (+error) | 9 | Cards with actions, chips fit, failed-send pattern |
| take (+empty) | 9 | One half-step input, voice note, quiet privacy line |
| seen (+empty, loading) | 9 | One status per post, kit reactions, warm empty state |
| profile (+empty) | 9 | Two stamp styles, kit stats, first-Take empty state |
| settings | 9 | One tile style, haptics switch, sign out |
| tonight-android (+loading) | 9 | Night-first poster in dark, strong scrim, M3 parts |
| place-android | 9 | iOS-level cut, M3 chips, tonal plus filled dock |
| huddle-android | 9 | Privacy-correct counts, M3 suggestion chip |
| web-home (+loading) | 9 | Readable side-scrim hero, full Today feed |
| web-place (+error) | 9 | Calm header with 3 tags, aligned actions, right card title |
| web-guest (+done, closed) | 9 | W1 and W2 complete, deadline, after-close path |
| web-home-390 | 9 | Strong scrim, feed shelves |
| web-place-390 | 9 | Logged-out action, compact, one main action |

## Self-check against "Done when"
- Every blocker and major fixed: see the table above. Checked against audit 01, screen by screen.
- check-kit counts lower, no local rule restyles a kit class: rule 5 went from 107 to 0 for my files; rules 1 to 8 are 0. My one-offs are g2- prefixed in a style block injected by screens-rest.js. That block never selects a kit class alone; the only compound is `.g2-pf`, my class on the phone field (see KIT REQUEST).
- Light and dark with no clipping or overlap: 70 shots looked at after the last fixes.
- Main screens have empty, loading and error states: see "State screens added".
- No dead links: the target list above, checked against every registered id.
- Every screen 9/10, with reasons: score table above.
- No file outside the list changed: git diff --stat above (3 screen files plus this hand-over).
- Status: finished and pushed: this commit.

KIT REQUEST:
1. Bug: `phoneField()` uses the class `phone`, which is also the device frame class. It draws the frame's side-button bar on the field and takes the frame's ring when unfocused. Rename it to `.field.tel`. I worked around it with `phoneIn()` plus `.g2-pf`.
2. Bug: `searchField({size:'desk'})` uses the class `desk`, the desktop frame class, so the field becomes 1440px wide. Rename it to `.search.dk`. webNav now uses the default 40px search.
3. Bug: `li({top:true})` adds the class `top`, and index.html hides `body.solo .top`, so top-aligned rows vanish in single-screen view and in shoot.py. Rename it to `.li.ta`. I use a local `g2-top`.
4. starInput() with half steps (1 to 5 in 0.5) and a 44pt hit per star. Built locally as `takeStars()`; G5's take-voice should use the same.
5. M3 assist and suggestion chips (`m3chip()`, `.g2-m3-chip` with tilly, ok and on-photo tones), M3 tonal action row (`.g2-m3-act`), M3 list row (`.g2-m3-row`) and M3 dock. All built locally for Android.
6. A `cls` option on searchField and phoneField.

Known limits:
- Icon glyph sizes (stars 40/22, M3 chip glyph 18, done disc 32) are px inside the g2 style block, because there are no icon-size tokens.
- Desk shots crop at 1000px, so only the top of the web home feed shows in shots/. The board shows the full page.
- tonight-new keeps the first-run "Tonight near you" shelf without freshness lines, per the kit card rule.

What is left or risky:
- G1 owns screens-ios.js. The 390 guest and guest-done screens there still need W1 and W2 (I fixed the web versions). placeBody() is unchanged, and web-place-390 no longer uses it.
- The g2 style block is injected from screens-rest.js. If screens-rest.js stops loading before android and web, those files lose their g2 classes. A kit move (KIT REQUEST 5) removes this risk.

## Founder said
nothing
