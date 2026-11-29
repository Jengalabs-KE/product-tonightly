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
- Running: independent review round.
- Next: venue and event forms, screenshots, Lighthouse, README with deploy steps.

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
