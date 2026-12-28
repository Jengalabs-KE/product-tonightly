# Plansy public site

The site for Plansy. The home page is a landing page with a waiting list: the promise, how it works, the likeliest doubts and one form. Also pages to claim a venue, list an event, ask for a removal or correction, and the privacy notice. A draft: nothing is deployed.

The home page's words follow the marketing message guide (`docs/marketing/MESSAGE-GUIDE-2026-12-22.md`), and every claim on it must be true in the app today. `tests/screen-claims.test.ts` fails if it speaks of what the app does not do yet.

## The waiting list

The form asks for a phone number or an email address and a tick, nothing else. Storage is behind one function, `saveEntry` in `src/lib/waitlist.ts`. Today it is a test version: entries stay in memory until the page is closed and nothing is sent, and the page says so. To collect for real, replace `saveEntry` and set `SAVES_FOR_REAL` to true. The stores below do not handle the waiting list on the home page.

It is a static site built with Astro. Every page is plain HTML and CSS and reads fine without JavaScript. A small script (about 4 KB gzipped) sends the forms.

## Run it

Node 20 or newer.

```sh
cd apps/site
pnpm install      # from the repo root
pnpm dev        # http://localhost:5184, forms save to apps/site/.data/*.json
pnpm build      # type check, then static site in apps/site/dist/
pnpm preview    # serve dist/ on http://localhost:5184
```

`pnpm dev` and `pnpm build` first run `pnpm assets`. That builds the share card, favicons and app icons from the Plansy v2 logo files in `brand/v2/logo/` into `public/generated/` (not stored in git).

## Checks

| Command | What it checks |
| --- | --- |
| `pnpm test` | What the pages claim, the waiting list, form rules, contact clean-up, spam guard, the Netlify, Supabase and dev stores |
| `npm run e2e` | Every form end to end in a browser against `pnpm dev`, plus reading with JavaScript off (9 checks). Restart the dev server first: its rate limit remembers earlier runs. |
| `npm run a11y` | axe-core WCAG 2.1 A and AA on every page, phone and desktop, light and dark. Needs `pnpm preview` running. |
| `pnpm shots` | Screenshots into `shots/`, phone (390 px) and desktop (1440 px), light and dark. Needs a server running. |

The browser checks use Playwright's Chromium: run `npx playwright install chromium` once.

Results on 30 Nov 2026 (production build, Lighthouse mobile):

| Page | Performance | Accessibility | Best practices | SEO | Page weight |
| --- | --- | --- | --- | --- | --- |
| `/` | 99 | 100 | 100 | 100 | 103 KB |
| `/venues/` | 100 | 100 | 100 | 100 | 85 KB |
| `/organisers/` | 100 | 100 | 100 | 100 | 85 KB |
| `/takedown/` | 100 | 100 | 100 | 100 | 84 KB |
| `/privacy/` | 100 | 100 | 100 | 100 | 80 KB |

Home on desktop: 100 in all four. axe finds no WCAG A or AA problems.

To repeat Lighthouse: `CHROME_PATH=<playwright chromium> npx lighthouse http://localhost:5184/ --form-factor=mobile`.

## Where form entries go

One interface, four stores (`src/lib/forms/store.ts`):

| Store | When | What it does |
| --- | --- | --- |
| `json` | `pnpm dev` | The dev server appends entries to `apps/site/.data/<table>.json`. Never part of the built site. |
| `supabase` | A build with `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` set | The browser inserts into Supabase with the public key. Row-level security lets that key insert only: it cannot read, change or delete anything. |
| `netlify` | A build with no Supabase settings (the default on Netlify) | Netlify Forms. See below. |
| `none` | Only with `PUBLIC_STORE=none` | The form says up front that sign-ups open soon, and its button stays off. Nothing is kept. |

Force one with `PUBLIC_STORE=json|netlify|supabase|none`. See `.env.example`.

The store forms: an older, longer waitlist (`waitlist`, no page uses it now), venue claims (`venue_claims`), event submissions (`event_submissions`) and removal or correction requests (`takedown_requests`, with a 24-hour `due_by`). The last three are the verification team's queues (`status`: new, checking, verified or done, rejected).

### Forms on Netlify (the default)

Each form is in the built HTML with a unique `name` (`venue-claim`, `event-submission`, `takedown`), `data-netlify="true"`, `netlify-honeypot="leave_blank"`, a hidden `form-name`, `method="POST"` and `action="/thanks/"`. Netlify finds them when it deploys; nothing to set up first.

- **JavaScript on:** the page checks the fields, then posts them URL-encoded to `/` and shows the success panel.
- **JavaScript off:** the plain form posts and Netlify sends the person to `/thanks/`. The browser checks (`required`) still apply; the extra rules in `schema.ts` do not.
- **What is kept:** every field in the form, plus `consent_version`. Phone numbers are sent in +254 form.
- **Duplicates:** Netlify keeps every entry, so a second sign-up with the same contact is a second row.
- **Read entries:** Netlify dashboard, your site, Forms. Export as CSV from there.
- **Email on each entry:** Netlify dashboard, your site, Site configuration (or Project configuration), Notifications, Emails and webhooks, Form submission notifications, Add notification, Email notification. Pick the form (or any form) and the inbox.
- **Spam:** the honeypot field, plus Netlify's own spam filter. The 2.5-second fill-time check runs in the page.
- **Cost:** Netlify's free plan has a monthly cap on form entries; check the current plan's limit before launch.
- The local preview (`pnpm preview`) has no Netlify behind it, so a send there fails with "That didn't work on our side". That is expected.

**Spam guard, no third-party CAPTCHA:** a hidden honeypot field, a minimum fill time of 2.5 seconds, and a rate limit (5 entries per connection per form per hour, 60 per form per minute overall) in a database trigger. The trigger keeps only a hash of the connection with a salt that changes daily, and an hourly pg_cron job deletes counters older than a day. Known limit: a refused insert (for example a duplicate) rolls its counter back, so failed tries are not counted; moving the insert into a database function that catches errors would close that.

**Without JavaScript:** every page reads fine. On the live site the send button stays off and a note says the form needs JavaScript (a static host has no server to post to). The dev server also takes plain form posts and answers with `/thanks/` or `/thanks/not-sent/`.

Screenshots in `shots/` predate the Plansy v2 rebrand and the Netlify forms; rerun `pnpm shots` to refresh them.

**The older waitlist:** the store code, the SQL and the referral view `private.waitlist_ranked` still describe a longer sign-up (area, persona, referral code). No page uses it. Change or remove them when a real store is picked for the waiting list.

### Setting up Supabase (later, when the founder decides)

Free tier is enough for a waitlist. Nothing here has been created.

1. Create a Supabase project (the founder's account).
2. Run `supabase/migrations/0001_site_forms.sql` in the SQL editor. It has been tested on Postgres 16: insert works; read, update, delete and protected columns are refused; the 6th entry in an hour from one connection is refused; past event dates are refused on insert but staff can still update old rows; WhatsApp opt-in needs a phone number; referrals move people up.
3. Check which request header carries the visitor's address (the trigger reads only `cf-connecting-ip`; without it, only the 60-a-minute limit applies), and that pg_cron is on so the hourly clean-up job exists (the SQL prints a warning if it is not).
4. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_ANON_KEY` in the host's build settings and rebuild.
5. Read entries in the Supabase table editor, or with the service role from server code. Never put the service role key in this site.

When B01's `supabase/` folder is merged, move the SQL file into `supabase/migrations/` with the next number.

## Deploy (free static host)

Nothing is deployed. The founder picks the domain and the host, and signs up. Both hosts below have a free plan that covers this site.

Build settings for either host:

| Setting | Value |
| --- | --- |
| Root directory | `apps/site` |
| Build command | `pnpm install --frozen-lockfile && pnpm build` |
| Output directory | `dist` |
| Node version | 20 or newer (`NODE_VERSION=22`) |
| Environment | `SITE_URL=https://<your domain>`, plus the Supabase settings when ready (also read from `apps/site/.env` for local builds) |

### Cloudflare Pages

1. In the Cloudflare dashboard: Workers & Pages → Create → Pages → Connect to Git, and pick `Jengalabs-KE/product-tonightly`.
2. Production branch `main`. Use the build settings above.
3. Add the custom domain under the project's Custom domains tab.

Or upload a build by hand: `pnpm build`, then `npx wrangler pages deploy dist --project-name tonightly` (asks you to log in).

### Netlify

1. Add new site → Import an existing project → GitHub → `Jengalabs-KE/product-tonightly`.
2. Base directory `apps/site`, build command `pnpm build`, publish directory `apps/site/dist`.
3. Add the domain under Domain management.

Or drag the `dist/` folder onto the Netlify dashboard.

### Before it goes live

- A Kenyan data-protection lawyer reads the privacy page and the questions (`docs/product/12`).
- `/privacy/app/` is the Plansy app's privacy notice (built from `docs/legal/01` and the app's code); both app stores use it as the privacy policy URL. It shows a "draft" line until every `[to be confirmed]` in `src/pages/privacy/app.astro` is filled in, and `tests/app-privacy.test.ts` builds the site and checks it.
- Add the company's legal name, and set `PUBLIC_CONTACT_EMAIL` once there is an inbox for privacy requests.
- Set `SITE_URL` to the real domain, so share cards and canonical links point to it.
- Trademark checks on the name (`brand/NAME.md`).

## How it is built

- **Astro, not Next.js:** the site is mostly reading. Astro sends plain HTML and CSS and no framework, so it reads without JavaScript and loads fast on low-end Android phones.
- **Brand tokens** are copied from `brand/v2/tokens.json` (Plansy v2) into `src/styles/tokens.css` as CSS variables by `pnpm tokens`. The light/dark button sets `data-theme` on `<html>`; the script writes those selectors too. TODO (B10 or later): swap to `@tonightly/tokens`; not a simple swap because the shared package names variables `--color-brand-*` and the site uses `--c-*`.
- **Fonts:** v2 type: the system face for text, Figtree for headings. Figtree (OFL) is served from this site; `pnpm assets` copies it and its licence from `brand/social/src/fonts/`. The share card uses Plus Jakarta Sans, because its drawing tool cannot read the WOFF2 file. No requests to other sites; no cookies; no trackers.
- **Icons:** Phosphor (MIT), regular weight, as the brand spec asks.
- **Illustrations:** the home page shows one example vote, drawn in HTML and marked "Example", with made-up "(demo)" places.
- **Light and dark** follow the device setting, and the header button switches them (remembered in this browser).

```
src/
  pages/              index, venues, organisers, takedown, privacy (and privacy/app), thanks, 404, sitemap, robots
  components/
    sections/         the home page sections
    forms/            form fields and the shared form frame
  lib/waitlist.ts     the home page's waiting list and its one storage function
  lib/forms/          form rules (schema.ts), stores (store.ts), dev JSON store
  scripts/            waitlist.ts (home page), forms.ts (the other forms)
  styles/             tokens.css (generated), global.css, forms.css
scripts/              tokens, assets (share card, icons), screenshots
supabase/migrations/  the SQL for the four tables
tests/                unit tests; e2e/ browser checks
shots/                screenshots, phone and desktop, light and dark
```
