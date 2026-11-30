Round: 1
Findings: 14
Blockers: 0
Majors: 1
1. [major] .handover/sites-pl-site.md:13 Round 1 was not fully earned (decision 144 (6)): the hand-over has no lint run. `apps/site` has a `lint` script, and the hand-over shows only short summaries of build and test, not the output. I ran `pnpm lint` myself and it passes (exit 0), so no code change is needed. Fix: the builder runs `cd apps/site && pnpm lint` (plus build and test) and pastes the output into the hand-over.
2. [minor] apps/site/src/components/sections/Hero.astro:55 Between 720 and about 1100 px wide, the absolutely placed stickers cover phone content. "No app needed" hides the left phone's "Pitch a spot" title ("Pit…" at 768, "…ch a spot" at 1024), and "Free for friends" sits on the right phone's tick. At 768 both side phones also run off the screen edge. Below 720 the "Free for friends" sticker (line 64) covers the crew avatars. Fix: add a 720–1099 px rule that moves the stickers above or between the phones, or hides the side phones as the mobile rule does.
3. [minor] apps/site/src/components/PageIntro.astro:28 The `.art` slot is `display:none` below 900 px, so thanks.html and 404.html have no visual on the first screen on phones (a check in the brief). The page is a title, a button and about 300 px of empty space. Fix: show the phone smaller, cropped below the button, on small screens.
4. [minor] apps/site/src/components/Header.astro:39 Some tap targets are under 44 px. Header nav links are 43 px tall (10 px padding on 15 px text). The footer logo link is 36 px tall (Footer.astro:29, new). "How we handle your data" is 40 px tall. The consent checkbox is 22×22: this was already on main, and its label is clickable. Fix: `min-height:44px; display:inline-flex; align-items:center` on the nav and footer links.
5. [minor] apps/site/src/styles/global.css:57 The brief says to use the v2 colours exactly, but there are colours not in brand/v2/tokens.json: #0E0F12 and #5A5E68 (phone frame and ring, lines 57–58 and 73–74), #FFD66B (string lights and drinks, Waitlist.astro:21 and 32), #16301F and #11643A (lines 39, 53, 69; the builder disclosed these two). Fix: map each to the nearest token (Grey 900/800 for the frame and ring, the warning or amber token for the lights), or get Nilay to add them to the tokens.
6. [minor] apps/site/src/components/forms/FormShell.astro:60 Form labels and legends now use Figtree 800 at 16 px. BRAND-V2.md:172 says Figtree is "never for body text or small UI". Fix: keep the body face for form labels and use Figtree only for headings, stickers and buttons.
7. [minor] apps/site/src/pages/thanks/index.astro:11 The phones on thanks (a "Saffron Yard, It's on" booking) and on 404 show sample data without the "Illustration, sample data" caption that every home-page phone has. The hand-over says every phone has it. Fix: add the caption under the art slot.
8. [minor] apps/site/src/components/Footer.astro:24 The footer is meant to be "a dark band in both themes", but #17181C is exactly the dark-theme page background. In dark mode the footer has no edge and runs into the page. Fix: add a top border in dark, or use the Grey 900 surface (#2A2C32).
9. [low] apps/site/src/layouts/Base.astro:51 The og:image:alt text still says "From maybe to it's on.", which the redrawn share card no longer shows. Fix: match the alt text to the card.
10. [low] apps/site/src/components/sections/Moments.astro:29 The copy calls Tilly "she" (also Moments.astro:40 and Steps.astro:42). The brand docs never give Tilly a gender. Fix: Nilay decides. A neutral option: "Tilly messages the venue…", "Then Tilly runs the night."
11. [low] apps/site/src/components/sections/Hero.astro:25 On its own beside three app screens, the "No app needed" sticker can read as "Plansy needs no app". The intended meaning (friends vote from a link) is only explained further down. Fix: "Friends vote, no app".
12. [low] apps/site/src/components/sections/Waitlist.astro:42 At 375 px the contact placeholder "0712 345 678 or you@example.com" is cut off ("you@exar"), because the new padding is 18 px plus a 2 px border. Fix: shorten the placeholder or reduce the padding on small screens.
13. [low] apps/site/src/components/mock/Phone.astro:4 Unused `caption` prop. In apps/site/package.json, the four @fontsource Jakarta and Bricolage packages are no longer used anywhere. Fix: remove them.
14. [low] (merge commit 340afea) The orchestrator's merge commit subject names a `claude/…` branch (CLAUDE.md rule 8, decision 146). This is not the builder's code. Fix: word future merge subjects by part name only.
Tests: pass
Verdict: fix needed

## Round 1 earned? (decision 144 (6))
- Definition of done in the brief: cannot be checked from here. The sites-pl part brief is not in this repo, only in the orchestrator's plan. The builder's self-check quotes its checks (SITECHECK pass, 250–450 words, 5+ visuals, forms unchanged, brand, honesty), so a done list existed.
- Full tests and lint with pasted output: build and test yes (as summaries), lint no (finding 1).
- Self-check against the brief, with known limits: yes, both present.

## What I ran (cloud, branch as merged at 340afea)
- `cd apps/site && pnpm install`: exit 1, only because pnpm 12 refuses unapproved build scripts (esbuild, sharp). This is the environment, not the branch; the dependencies were installed and the build ran.
- `pnpm build`: astro check 50 files, 0 errors, 0 warnings, 0 hints; 8 pages built; og.png generated. Exit 0.
- `pnpm test`: tests 15, pass 15, fail 0. Exit 0.
- `pnpm lint` (eslint .): exit 0, no output.
- Form check: built `main` at 2b812e497 in a separate worktree and parsed every `<form>` (attributes, every input/select/textarea name, type, value, required, hidden, honeypot) on index (waitlist), venues (venue-claim), organisers (event-submission) and takedown. All four are IDENTICAL to main. Action /thanks/, netlify-honeypot leave_blank, form-name and consent_version are unchanged.
- Privacy: page source is byte-identical to main, and the rendered text is identical.
- Browser check (/tmp/rk/check.js, Playwright and axe-core 4.x, wcag2a/aa/21a/21aa; dist served on port 5181): index, thanks and 404 at 375×812 and 1440×900, light and dark, scrolled through, with full-page and first-screen screenshots, which I read. Extra widths 320, 414, 768, 900, 1024, 1280 and 1920 on index, venues, privacy, takedown and organisers.
  - Sideways scroll: none at any width or page.
  - axe serious/critical: 0 on all 12 runs. JS errors and console errors: 0. Images without alt: 0.
  - Weight: index 111 KB, thanks and 404 53 KB. Layout shift: 0 on all runs.
  - Paragraphs over 35 words: 0 (the consent line is a label, about 45 words, legal text left as it was).
  - Home page words: 398 (375 wide) and 429 (1440 wide) on the whole page; 378 and 404 in main. Inside the 250–450 target.
  - Large visual in the first screen: home yes at both sizes (hero phone covers 29% of the 375 screen). thanks and 404 yes at 1440, no at 375 (finding 3).
  - Hero h1: 88 px Figtree at 1440, 45 px at 375.
  - Theme button: in light it shows the moon and the label "Switch to dark mode". A click sets data-theme=dark and localStorage theme=dark, and the background turns #17181C. The choice carries to the next page (thanks). A second click goes back to light and saves "light". Works and remembers.
  - JavaScript off: every .reveal and phone is visible (0 hidden).
- Rules: og:image and twitter:image are `https://plansy.netlify.app/generated/og.png` on all three pages. No "Respia", "Tonightly", Claude, Anthropic or client names in dist. No prices, testimonials or customer logos on the changed pages (the "KSh 1,500" placeholder and the "10 places up" referral line were already on main, in the forms). The stage line is honest: "Waitlist / We're here", "Nairobi pilot / Next", "Live / City by city", plus "Coming to Nairobi first". "Free for friends" matches docs/business/06-tiers-and-pricing.md rule 1. Logos are inlined from brand/v2/logo. tokens.css is unchanged and generated from brand/v2/tokens.json. Display face is Figtree (OFL, vendored); body is the system face, as in the tokens. Nothing outside apps/site and .handover changed; main is untouched.

## Scorecard (my own, 10 each)
1. 5-second clarity: 9. "Everyone's in." plus a one-line lead (pitch, vote, Tilly books) and a "Coming to Nairobi first" sticker above it; the h1 alone is abstract.
2. Content economy: 9. 378–404 words in main, no paragraph over 35 words, one line per step and moment.
3. Attention and flow: 8. Hero, 3 steps, 4 alternating moments, who, stage, then the sign-up panel, with "Join the waitlist" three times. The "Where we are" strip is small and easy to miss.
4. Product visuals: 8. 7 large phone mockups on home (3 hero, 4 moments), all in the v2 brand, plus share card and step art. But they are HTML rebuilds, the chat, Tilly and place screens are half empty below the content, and the step cards are a small chip in a large tinted box.
5. UI craft: 7. Radii, shadows, stickers and form controls are consistent. Stickers cover phone text at 720–1100 px (finding 2), thanks and 404 are bare on phones (3), and some targets are under 44 px (4).
6. Typography: 9. Hero 88 px desktop and 45 px mobile, Figtree 800 with tight tracking, system body at 17 px. Figtree spills into small UI (finding 6).
7. Light mode: 9. axe 0, Paper background, crisp phones, good contrast everywhere I looked.
8. Dark mode: 8. Designed, not inverted: dark tints (#1D2747, #2E2240, #16301F), Cobalt 300 actions, lighter phone rings, a re-tuned dome. The footer runs into the page (finding 8).
9. Mobile: 8. No sideways scroll from 320 px up, hero phone in the first screen, controls mostly 44 px+. The sticker covers avatars, the placeholder is cut off, and thanks and 404 have no visual.
10. Speed and trust: 10. 111 KB, CLS 0, no JS errors, works without JS, honest stage, "Illustration, sample data" on the home phones.
Total: 85 / 100 (not under 85; no factor at 5 or under).
