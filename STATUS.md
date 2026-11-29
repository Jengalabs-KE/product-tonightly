# Status

## 29 Nov 2026

- Done: repo, knowledge base (old Respia record + 2026 research), working name.
- Running: product docs, business plan, brand.
- Next: visual presentation, build plan (Fable), build workstreams.

## B05 landing site (branch `oracle/tonightly-site`)

- Done: step 1, Astro project in `apps/site/` (stand-alone `package.json`), brand tokens copied in as CSS variables, share card, favicon and app icons built from `brand/logo/`.
- Done: step 2, form rules and stores. Local JSON store for dev; Supabase store for later (insert-only, row-level security, rate-limit trigger, ops ranking view) in `apps/site/supabase/migrations/0001_site_forms.sql`, tested on a throwaway Postgres 16. Spam guard: honeypot, minimum fill time, rate limit. 11 unit tests (`npm test`).
- Done: step 3, the landing page: hero ("Tonight, sorted."), the problem, the two promises, fair by design, how a plan works (Crew, Pitch, Huddle, It's on, Tilly books, Square up), categories, venues and organisers, FAQ (privacy, Kenya Data Protection Act, how listings are checked, sources, takedowns), waitlist, footer. Inline SVG illustrations; made-up venues only.
- Done: step 4, pages for venue claims (`/venues/`), event submissions (`/organisers/`), removal and correction requests (`/takedown/`), privacy (`/privacy/`), plus thank-you and 404 pages, sitemap and robots. 9 end-to-end checks against the dev store pass (`npm run e2e`).
- Done: step 5, accessibility and speed. Lighthouse on phones: 99-100 in every category on every page; pages weigh 80-103 KB. axe finds no WCAG A/AA problems on any page, light or dark, phone or desktop.
- Done: step 6, screenshots in `apps/site/shots/` (phone and desktop, light and dark, every page), checked for polish; `apps/site/README.md` with run, check and deploy steps (Cloudflare Pages or Netlify; nothing signed up or deployed).
- Done: review round 1 (Opus, independent). 3 major issues and 13 minor ones, all fixed except one minor that is accepted:
  - Major fixes: the event date check moved from a CHECK to an insert trigger, so staff can still update old rows. The privacy wording on spam hashing now matches the code: the salt changes daily and a pg_cron job deletes the counters. The headline copy no longer makes absolute promises ("Ask for what you want", "Just ask. Tilly goes looking", "What's on tonight in one app").
  - Minor fixes: focus and announcements after sending; an up-front notice and a disabled button when no store is set; nothing posts when JavaScript is off on the live site; the share text is accurate; `.env` is read for `SITE_URL`; clearer error messages, including a separate "busy" message; the consent wording now lists every purpose and asks for 18 or over; retention notes agree; the rate limit can't be dodged by faking a header; WhatsApp opt-in needs a phone number; a neutral honeypot field name.
  - Accepted (minor): a refused insert rolls back its rate-limit count, so someone could test many contacts to see who is on the waitlist. Fix later with a database function, if the founder wants it.
- Done: review round 2 (Opus): no blocker or major issues left, so reviews stop (rule 7). Its minors are fixed too: the status message region is announced by screen readers, the rate limit reads only Cloudflare's visitor header (without it, only the overall limit applies), and the clean-up job step warns instead of failing where pg_cron is missing.
- B05 is finished and pushed. Waiting for review and merge on the Mac (merge order: after B01).
- Next (founder's decisions): pick the domain and the free host (Cloudflare Pages or Netlify); create a Supabase project and run `apps/site/supabase/migrations/0001_site_forms.sql`; a data-protection lawyer reads the privacy page; add the company's legal name and a privacy contact email. Steps are in `apps/site/README.md`.
- Next (at merge): move the SQL into `supabase/migrations/`, and switch the CSS tokens to B01's shared tokens package.

### Assumptions (B05)

- **Astro, not Next.js.** The site is mostly reading. Astro ships plain HTML and CSS with no JavaScript framework, so it reads without JavaScript and scores well on phones. Next.js static export ships React to every page for no gain here.
- Fonts are self-hosted from the free Fontsource packages (same OFL fonts as Google Fonts), so the site makes no third-party requests.
- The share card is drawn at build time with Satori and Sharp (both free, MIT/Apache).
- The Supabase SQL lives in `apps/site/supabase/` because B01 owns the root `supabase/` folder; move it at merge.
- The browser inserts straight into Supabase with the public key (no server needed on a static host). The key can only insert; nobody can read the list from the browser. So the page cannot show a live waitlist place; it shows the person's referral code and how referrals move them up. The dev store does show a place.
- Saying "you're already on the list" to a repeat sign-up reveals that a number is on the waitlist. Low risk; accepted.
- The rate limit reads the visitor's address from the request headers (Cloudflare's header first). Check which header Supabase passes once the project exists.
- Added a fourth form for removal and correction requests (`takedown_requests`, 24-hour deadline column), because the site promises takedowns within 24 hours and there is no contact email yet. Optional `PUBLIC_CONTACT_EMAIL` shows an email on the privacy page once one exists.
- Copy avoids absolute claims ("every event", "finds anything"), as `docs/product/12` section 10 asks. The promises read "What's on tonight, checked today" and "Ask for anything. Tilly goes and finds it."
- The privacy page and FAQ need a Kenyan data-protection lawyer's check before the site goes live, and the company's legal name and contact should be added then.
- Without JavaScript, every page reads fine; sending a form needs JavaScript on the live site (static hosts have no server). The dev server also accepts plain form posts.
- Placeholder site address `https://tonightly.example` until the founder picks a domain (`SITE_URL`).

### Founder said (B05 session)

- 29 Nov: carry out B05 fully; commit and push the branch after every finished step; record anything I say here.
