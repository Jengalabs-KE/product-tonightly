# B05: landing page and waitlist

Runs on `jenga-cloud`, branch `oracle/tonightly-site`. Model: Opus. Read `CLAUDE.md`, `brand/BRAND.md`, `brand/tokens.json`, `brand/logo/`, `docs/product/01-vision-and-goals.md`, `docs/business/04-go-to-market-nairobi.md` and `05-pitch-narrative.md`.

## Goal

A beautiful one-page public site for Tonightly with a waitlist, ready to deploy on a free static host once the founder picks a domain. It sells the two promises (always fresh, finds anything) and the group decision, in the brand voice.

## Scope (work only inside `apps/site/`; stand-alone `package.json`; B01 owns the rest of `apps/`)

1. Astro or Next.js static export (pick one, say why), TypeScript, the brand tokens copied in as CSS variables (B01 builds the shared tokens package; switch to it at merge).
2. Sections: hero with the logo and "Tonight, sorted."; the problem; the two promises; how a Plan works (Crew → Pitch → Huddle → It's on → Tilly books → Square up); categories; for venues (claim your page free); for organisers (list your event); FAQ (privacy, Kenya Data Protection Act in plain words, how listings are checked, takedown requests); waitlist form; footer.
3. Waitlist: form with name (optional), phone or email, area of Nairobi, persona (student, professional, family, visitor), and a referral code that moves you up the list. Store through a pluggable adapter: a local JSON adapter for dev and a Supabase adapter (table `waitlist`, row-level security, insert only) for later. Consent checkbox with plain wording. Spam guard without third-party CAPTCHA (honeypot plus rate limit).
4. Venue claim and event submission forms (same adapter), feeding the verification queue later.
5. Share cards: Open Graph image, favicon and app icon from `brand/logo/`.
6. Performance and access: Lighthouse 95+ on mobile, AA contrast, works without JavaScript for reading.
7. Illustrations as inline SVG in the brand style; made-up example venues only.

## Done means

`npm run build` makes a static site; `npm run dev` on port 5184; a screenshot of mobile and desktop in `apps/site/shots/` checked by you for polish; README with deploy steps for a free host (Cloudflare Pages or Netlify) without signing up. Commit after each step and push `oracle/tonightly-site`. Never push `main`.

## Rules

Port 5184 only; stop only your own PIDs. No mention of Claude anywhere. No personal data. Do not sign up or deploy. Subagents with an explicit model. Note assumptions in `STATUS.md` on the branch and carry on.
