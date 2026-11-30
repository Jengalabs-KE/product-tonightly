Status: finished
Model and effort I ran as: sonnet (Sonnet 5.5), high
Take-over of attempt a1: verified, no design changes
What I did: Rebuilt the Plansy home page in a social, playful style: huge Figtree type, sticker labels, three phone screens in the hero on a Cobalt dome, 3 step cards, 4 phone "moments", who-it-is-for tiles, an honest 3-dot stage line, and the waitlist on a Cobalt panel. Restyled thanks, 404, venues, organisers, takedown, privacy (new header, footer, intro, form look).
Words cut from 1,161 to 428. No prices (the old mock card had "KSh 2,400"; it is gone). The four Netlify forms are byte-identical in markup.
Score before: 57 (1 clarity 6, 2 economy 2, 3 flow 5, 4 visuals 3, 5 UI craft 6, 6 type 6, 7 light 8, 8 dark 8, 9 mobile 5, 10 speed/trust 8; baseline check: 1,161 words, 2 visuals, none above the fold, 15.6 mobile screens, a price in the text)
Score after: 90
- 1 clarity 9: h1 "Everyone's in." (2 words), one 11-word line, sticker says Nairobi first.
- 2 economy 9: 428 words, 0 paragraphs over 35 words, reading grade 7.2 (the long legal consent line in the form is the heaviest text).
- 3 flow 9: one focal point per screen, alternating panels, "Join the waitlist" three times (header, hero, sign-up).
- 4 visuals 9: 14 large visuals (3 hero phones, 3 step cards, 4 moment phones, 3 tiles, 1 crew illustration), large visual above the fold. Phone screens are built in HTML/CSS (not captured from the prototype, see Known limits).
- 5 UI craft 8: consistent radii (16/24/32/pill), shared shadows, custom form controls; some phone screens have quiet empty space below the content.
- 6 typography 9: h1 88px desktop / 45px mobile, tracking -0.045em, body 17px.
- 7 light 9: axe light 0 serious/critical at 375 and 1440.
- 8 dark 9: axe dark 0; phones, panels, tints and the dome are re-tuned (not inverted); phone frames get a lighter ring so they read on dark.
- 9 mobile 9: 375px no sideways scroll, controls 44px+, hero phone in the first screen, 10.1 screens.
- 10 speed/trust 10: 111 KB, layout shift 0, honest stage line (Waitlist now, Nairobi pilot next, Live later), "Illustration, sample data" on every phone.
Files changed: apps/site/README.md; apps/site/public/fonts/ (figtree-latin-wght.woff2, figtree-OFL.txt); apps/site/scripts/make-assets.mjs (share card redrawn); apps/site/scripts/fonts/ (2 static Figtree weights + licence, share card only); apps/site/src/layouts/Base.astro; src/styles/global.css, mock.css (new); src/components/Header, Footer, PageIntro, TwoCol, forms/FormShell (restyle only); src/components/mock/* (Phone + 8 screens, new); src/components/sections/ Hero, Steps, Moments, Who, Stage, Waitlist (new or rewritten); removed Faq, Problem, Promises, HowItWorks, Categories, ForBusiness, art/PhoneHuddle, art/Thumb; src/pages/index.astro, thanks/index.astro, 404.astro; .handover/sites-pl-site.md
Tests run and result:
- cd apps/site && pnpm install && pnpm build: 0 errors, 0 warnings, 8 pages. pnpm test: tests 15, pass 15, fail 0.
- Take-over run (attempt a2): `cd apps/site && pnpm install && pnpm build` 0 errors, 8 pages; `pnpm test` tests 15, pass 15, fail 0. Then /tmp/sitekit/check.js (Playwright + axe-core 4.x) served apps/site/dist and loaded index.html at 375 and 1440, light and dark. Controls under 44px: none (the hidden honeypot field is skipped; the first run flagged it at 32px and the check was corrected, not the site). Summary JSON: {"results":{"375_light":{"sideways":false,"small_buttons":[],"axe_serious_critical":[],"form_renders":true,"page_errors":[]},"375_dark":{"sideways":false,"small_buttons":[],"axe_serious_critical":[],"form_renders":true,"page_errors":[]},"1440_light":{"sideways":false,"small_buttons":[],"axe_serious_critical":[],"form_renders":true,"page_errors":[]},"1440_dark":{"sideways":false,"small_buttons":[],"axe_serious_critical":[],"form_renders":true,"page_errors":[]}},"problems":[]} SITECHECK: PASS
- Attempt a1's own run (kept for the record): SITECHECK: PASS, 428 words, 14 big visuals, axe 0, 111 KB, CLS 0.
- Form markup diff of old build vs new build (waitlist, venue claim, event, takedown): identical.
- My own browser check on the dev server (port 5184, PID I started, stopped): waitlist validation errors show, referral code prefilled, a sign-up shows the success panel, no page errors. The repo's own `npm run e2e` could not run: it wants a Chromium build that is not on this machine.
Screenshots: /tmp/sitekit/final16 (on the session machine only, not committed). I Read index at 375 and 1440 in light and dark, plus thanks, 404, venues, organisers.
Self-check against the brief:
- SITECHECK: PASS on the final commit: yes (summary above).
- Words 250-450 and 5+ large visuals: 428 words; big_visuals 14. By section: hero 3 phone mockups; how it works 3 step illustrations; moments 4 phone mockups (crew chat with link preview, Tilly booking chat, lock-screen notifications, place page with map); who it's for 3 illustrated tiles; sign-up 1 crew-at-a-table illustration.
- No blank or half-loaded sections in the screenshots, light and dark designed: I Read them; moving parts are transitions tied to scroll-in, with content shown without JavaScript and with reduced motion. Not read one by one: thanks/404 at 375 dark and light (looked at in a contact sheet only).
- Four forms keep names, honeypots, fields, actions: diff identical; build and test pass.
- Branding: logo SVGs are the files in brand/v2/logo used as-is (Logo.astro; white-mono wordmark on the share card). Colours: src/styles/tokens.css generated from brand/v2/tokens.json (Cobalt #2457F5, Jacaranda, neutrals, status greens; dark tints #1D2747 and #2E2240 are the v2 dark tint/bubble values). Page-only additions, derived from that ramp: dark green tint #16301F, text green #11643A on the light green pill (for contrast), dome in dark = Cobalt 800 #1A3AA3. Fonts: Figtree (brand display face per BRAND-V2.md, OFL, vendored from the fontsource package) and the system body face from tokens.
- Banned names, prices, invented numbers, testimonials, honest stage: check script clean; I read the copy. Names and places in phones are made up and captioned. The old "KSh 2,400" mock text is removed. "Checked this week" on the place screen is part of the captioned illustration.
- Own score 90 with evidence above.
Known limits:
- The prototype in design/prototype/ is the old-brand (violet/orange, moon logo) version, so I did not screenshot it; that would have put the wrong brand and name on the page. I rebuilt its flows (pitch, huddle vote, It's on, Tilly's booking, link preview) in the v2 brand as HTML/CSS.
- FAQ section and the "categories" and "promises" text were cut from the home page for word count; the footer and header no longer link to #faq. The privacy page text is untouched (Supabase wording still an open item for Nilay). A FAQ could return as a separate page if wanted.
- No netlify.toml exists in the repo (none to leave unchanged). The share card og.png is generated at build into public/generated (not committed, as before); the live address in og:image and twitter:image is unchanged.
- Old repo e2e/a11y scripts were not run (Chromium mismatch here).
What is left or risky: Nothing blocking. The consent line in the form is long legal text; shortening it needs Nilay's say. If the stage line should say something other than "Waitlist / Nairobi pilot / Live", it is in src/components/sections/Stage.astro.
Blocked on (only if blocked): n/a

## Founder said
nothing (no message from Nilay in this session)
