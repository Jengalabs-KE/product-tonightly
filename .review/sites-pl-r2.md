Round: 2
Findings: 10
Blockers: 0
Majors: 0
1. [minor] apps/site/src/components/sections/Steps.astro:10 Explanatory copy is at or a little over the consumer range (400 to 650). My count: 619 words at 375 px and 668 at 1440 px, leaving out aria-hidden text and text inside visuals. Counting as the orchestrator did gives 707 to 710, which is 9% over. This is under 15%, so minor. Fix: cut about 60 words. The Steps lead (line 10) repeats its heading. The Stage lead and lines (Stage.astro:9-15) say much of what the FAQ "Which areas first?" answer says. The last hero sentence repeats the "Free for friends" and "Coming to Nairobi first" stickers.
2. [minor] apps/site/src/components/sections/Hero.astro:11 The hero sub-line is 31 words. Factor 1 asks for 20 or fewer; the hero rule allows 25 to 40, so the two targets clash. Fix: drop "Free for people going out, starting in Nairobi." The stickers above and beside the phones already say this, and the line becomes 23 words.
3. [minor] apps/site/src/components/sections/Problem.astro:18 The new group-chat picture (`.chat-panel`) has no class containing mock, device, shot or illus. The check script does not count it as a large visual and counts its chat text and sticker as copy (part of the gap in finding 1). Fix: add a class such as `illus-chat` to the panel.
4. [minor] apps/site/src/components/sections/Problem.astro:12 "half of it is out of date" states a quantity with no source. Nothing in knowledge/research measures it, and the rules say no invented numbers. Fix: "and much of it is out of date".
5. [minor] apps/site/src/components/sections/Faq.astro:17 The FAQ has no data-and-privacy question. The standard lists one, and privacy is only a clause at the end of the last answer. "Which areas first?" names no area and repeats the Stage strip. Fix: replace it with "What do you do with my details?" (20 to 45 words: used only to invite you and tell you when your area opens, never sold, deleted on request, link to /privacy). This keeps the FAQ at 5.
6. [low] apps/site/src/components/sections/Moments.astro:29 "It messages the venue on WhatsApp" reads as always true. docs/product/07-ai-concierge-and-agents.md:81 says the agent messages only venues that have opted in. For other venues, the user gets a pre-written message to send themselves. Fix: "It asks the venue for your table on WhatsApp, or writes the message for you to send, and shows you the reply."
7. [low] apps/site/src/components/PageIntro.astro:30 At 375 px on thanks and 404, the "Illustration, sample data" pill sits on the phone's avatar row. Fix: set `bottom: 4px` below 900 px, or make the art box about 350 px tall.
8. [low] apps/site/src/components/sections/Steps.astro:14 The three step pictures (lines 14, 25 and 36) are still a small chip in a large tinted box. They also have no "Illustration, sample data" caption, though every other mockup has one. Fix: scale the chips up so they fill about 60% of the box, and add the caption.
9. [low] apps/site/src/components/sections/Waitlist.astro:82 At 1440 px, the pitch column has about 150 px of empty space between the lead and the crew illustration, and more below it, because of the `1fr` row. Fix: give the illustration's row `auto` and put the spare space at the end, or centre the column.
10. [low] apps/site/src/styles/global.css:55 In dark mode the new grey-800 phone frame (lines 55 and 70) sits close to the night page. The hero side phones' edges fade into the background. The black figures and string in the waitlist picture (Waitlist.astro:17; this was already so before this pass) are faint on cobalt-800. Fix: set the dark `--phone-ring` to grey-500 or grey-600, and give the dark-mode figures a grey-50 outline.
Tests: pass
Verdict: minors only

## Round 1 findings (from .review/sites-pl-r1.md)
1. Lint missing from the hand-over: not applicable this round, because the Mac pass has no builder hand-over (brief). `pnpm lint` passes here (exit 0, no output).
2. Stickers over phone text from 720 to 1100 px: fixed. A new tablet rule puts the stickers above the phones. At 768, 900 and 1024 px, nothing overlaps and no phone runs off the screen.
3. No visual on thanks and 404 on phones: fixed. A cropped phone now fills 32% (thanks) and 29% (404) of the first 375 px screen.
4. Tap targets under 44 px: fixed for the header nav, header logo and footer logo (now 44 px). Still under 44 px: "How we handle your data" (41 px), an inline text link inside the consent label (WCAG 2.5.8 exempts inline links), and the 22 px consent checkbox (already on main; its label is clickable). Nothing left to fix.
5. Off-palette colours: fixed. Every hex in apps/site/src is now in brand/v2/tokens.json (#FFFFFF, #17181C, #93B2FF, #F5F6F8), and every `var(--c-*)` used is defined in tokens.css. The dark green tint is a `color-mix` of two tokens.
6. Figtree on form labels: fixed. Labels and legends use the body face at weight 700 (FormShell.astro:60).
7. Missing sample captions on thanks and 404: fixed (PageIntro.astro:17). See finding 7 for the overlap at 375.
8. Dark footer with no edge: fixed. It uses the grey-900 band with a grey-700 top border in dark mode.
9. og:image:alt out of date: fixed. The alt text now matches the card: headline, line, "Coming to Nairobi first" and the voting phone.
10. Tilly called "she": fixed. There are no gendered pronouns anywhere in src; the page says "it" and "software, not a person".
11. "No app needed" sticker: fixed. It now says "Friends vote, no app".
12. Placeholder cut off at 375 px: fixed. "0712 345 678 or email" is 167 px wide in a 167 px field, so it just fits.
13. Unused `caption` prop and font packages: fixed. Both are removed and the lockfile is updated.
14. Merge commit subject names an AI-vendor branch: not fixed (15e99dc, the orchestrator's merge of rev1). This is not in this pass's code; future merge subjects should use the part name only.

## What I ran (cloud, branch origin/website/2026-12-01-content-pass at 1fc6616, against origin/oracle/sites-pl at 15e99dc)
- `pnpm install`: exit 1, only because pnpm refuses unapproved build scripts (esbuild, sharp), as in round 1. The dependencies installed.
- `pnpm lint`: exit 0, no problems. `pnpm build`: astro check 0 errors, 0 warnings, 0 hints; 8 pages built. `pnpm test`: 15 tests, 15 pass, 0 fail.
- Forms: I built both branches and parsed every `<form>` (attributes, and each field's name, type, value, required, hidden, maxlength, autocomplete and select options) on index, venues, organisers and takedown. All four are IDENTICAL. The only form-markup change is the contact placeholder text (r1 finding 12). The FormShell diff is CSS only.
- Browser (Playwright, axe-core wcag2a/aa/21a/21aa, dist served on 127.0.0.1:5181), index at 375x812 and 1440x900, light and dark:
  - Sideways scroll: none, and none at 320, 414, 768, 900, 1024, 1280 or 1920 px either.
  - axe serious or critical: 0 on all 4 runs. On thanks, 404 and venues: 0 on all 12 runs.
  - JS and console errors: 0. Images without alt: 0. Layout shift: 0. Weight: 125 KB (thanks and 404: 54 KB).
  - Copy: 619 words (375 px, visible text only), 668 (1440 px, strict), 707 (including aria-hidden text). Average `<p>`: 21.7 words over 22 paragraphs, longest 35. `<details>`: 5, with answers of 26, 27, 32, 30 and 35 words. Reading grade (Flesch-Kincaid) about 5.
  - Large visuals counted: 14 at 1440 px (3 hero phones, 3 step pictures, 4 moment phones, 3 who tiles, crew picture) and 11 at 375 px. The unmarked chat panel would make 15.
  - First screen: the hero phones are visible at both sizes (mid phone covers 22% of the 375 screen).
  - h1: 88 px desktop, 45 px mobile, 2 words. Body text 17 px; lines 42 to 74 characters.
  - Page height: 9.2 screens desktop, 13.9 mobile.
  - Reduced motion and JavaScript off: 0 hidden `.reveal` blocks. FAQ: Enter and Space open and close the native `<details>`.
- Rules: no Respia, Tonightly, Claude, Anthropic or client names in dist. No prices, testimonials or customer logos. The numbers on the page are mockup data and progress bars, plus the "10 places" referral line already on main. One unsourced quantity remains (finding 4).
- Stage: honest and now clearer ("Plansy is not open yet. We are building it now and growing a waitlist."). "Venues pay nothing" and "we may add optional extras later" match docs/business/06-tiers-and-pricing.md principles 1 and 3. "Asks you before anything is booked or paid" matches docs/product/07. "Diet, faith and budget as hard rules" matches docs/product/01:64.
- Positioning lines kept: "Everyone's in.", "From maybe to it's on.", "Coming to Nairobi first" and "Free for friends".
- Full-page and first-screen screenshots read at 375, 768, 1024 and 1440 px, in light and dark.

## Judgement against the content-balance standard
- Every picture now has a 1 to 2 sentence explanation. Hero: the lead. Chat picture: three numbered pain points. Steps: 16 to 20 words each. Moments: 21 to 26 words each, plus two tick bullets on the booking moment. Who tiles: 13 to 16 words each. The text sits beside the pictures and does not crowd them. Paragraphs are capped at 34 to 52 characters wide.
- What it is (hero), how it works (steps and moments), who it is for (hero and Who), why it matters (Problem) and the stage (Stage strip and FAQ) are all covered, each leading with the point.
- The FAQ is useful and honest about cost, install, Tilly being software, area rollout and what happens after joining. It is missing a data and privacy question (finding 5).
- Copy is plain, scannable and point-first, at about grade 5. Its size is at the top of the range (finding 1).

## Scorecard: Plansy (apps/site), my own, 10 each
1. 5-second clarity: 9. "Everyone's in." (3 words) with a lead that says what it is (group plans to a booked table), who (crews) and where (Nairobi). The lead is 31 words, over the 20-word measure (finding 2).
2. Content balance: 8. Average paragraph 21.7 (range 12 to 22), FAQ 5 (3 to 5), grade about 5, every visual explained. Copy is 619 to 710 against 400 to 650, so up to 9% over.
3. Attention and flow: 8. Hero, problem, steps, four alternating moments, who, stage, FAQ, waitlist, with one focal point per screen. "Join the waitlist" is in the sticky header, the hero and the form. Who, Stage and FAQ run as about 2.5 screens of mostly text in a row.
4. Product visuals: 8. 14 or 15 large visuals, varied (phones, chat, map, icons, crew picture), with hero phones above the fold. The step pictures are still small chips (finding 8) and the who tiles are icon art.
5. UI craft: 8. Radii, sticker shadows, FAQ cards and the vertical stage timeline on mobile are consistent and crisp, and the tablet stickers no longer collide. There is empty space in the waitlist pitch (finding 9) and the caption covers the avatars on mobile thanks (finding 7).
6. Typography: 9. h1 88 px and 45 px in Figtree 800 with tight tracking, body 17 px, lines 42 to 74 characters. The Stage descriptions are 15 px.
7. Light mode: 9. axe 0 serious or critical, a clean paper background, tinted panels, crisp phones.
8. Dark mode: 8. axe 0 and designed (tuned tints, cobalt-300 actions, footer band with an edge). Phone frames and the waitlist figures fade into the dark surfaces (finding 10).
9. Mobile: 9. No sideways scroll from 320 px up, 13.9 screens (18 or fewer allowed), and the hero phone is in the first screen. The stage line turns vertical. Controls are 44 px or more, except the inline consent link and the checkbox.
10. Speed and trust: 9. 125 KB, CLS 0, no JS errors, works without JS, an honest "not open yet" stage, "Tilly is software, not a person", and captions on the phone pictures. One unsourced "half" (finding 4); no captions on the step pictures.
Total: 85 / 100 (not under 85; no factor at 5 or under).
