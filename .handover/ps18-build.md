Status: finished
Model and effort I ran as: sonnet, high
What I did: The public link preview for /p/<code> and /party/<code> now says "A friend invited you …" in the picture, page title, Open Graph and Twitter title (both the guest-card path and the older preview path), with no first name.
Checked demo data: nothing demo-like is in the phone bundle or any migration; added a test that fails if that changes. Copied the design audit, fix spec and 68 screenshots from the audit branch (files only, own commit).

Files changed:
- apps/web/app/(guest)/_og/text.ts (inviteOverline() takes no name; new INVITE_WHO and inviteTitle())
- apps/web/app/(guest)/p/[code]/page.tsx, apps/web/app/(guest)/p/[code]/opengraph-image.tsx
- apps/web/app/(guest)/party/[code]/page.tsx, apps/web/app/(guest)/party/[code]/opengraph-image.tsx
- apps/web/app/(guest)/README.md
- apps/web/app/(guest)/_tests/guest-wire.test.ts, apps/web/app/(guest)/party/_tests/pages.test.ts, apps/web/src/consumer/test/brand-assets.test.ts
- apps/mobile/src/features/ask/__tests__/noDemoReviews.test.ts (new)
- docs/design/AUDIT-2026-12-04.md, docs/design/FIX-SPEC-2026-12-04.md, docs/design/audit-2026-12-04/ (68 jpg) (new, copied)
- .handover/ps18-build.md
Wiring files touched: none

Tests run and result:
- `pnpm exec vitest run "app/(guest)" src/consumer/test/brand-assets.test.ts` (in apps/web): pass. "Test Files 15 passed (15), Tests 178 passed (178)". Before building two workspace packages this showed 1 file failing to load (party.test.ts needed `@tonightly/fixtures` built); after `pnpm run build` in packages/fixtures it passed. (I also built packages/ui-web the same way; dist is git-ignored.)
- `pnpm exec vitest run src/features/ask/__tests__/noDemoReviews.test.ts` (in apps/mobile): pass, 8 tests. world.json was not changed.
- `pnpm exec vitest run src/features/ask` (in apps/mobile): "Test Files 6 failed | 6 passed (12), Tests 222 passed (222)". The 6 failures are files that cannot load because `@tonightly/analytics` is not built in this container ("Failed to resolve entry for package"), nothing to do with my change; no test failed.
- `pnpm typecheck` (apps/web): 35 errors, none in a file I touched (grep of my files is empty). They are TS2307 "Cannot find module '@tonightly/geo' / '@tonightly/payments' / '@tonightly/fixtures'" and the implicit-any errors that follow, from workspace packages not built here.
- `eslint` on every changed web file and on the new mobile test: no output (clean).
- Design files: `git diff FETCH_HEAD HEAD -- docs/design/AUDIT-2026-12-04.md docs/design/FIX-SPEC-2026-12-04.md docs/design/audit-2026-12-04` prints nothing (byte-equal).

Self-check against the brief:
- Plan with named organiser, preview title/OG/Twitter: guest-wire.test.ts has two new tests (guest-card path with organiser "Nia"; older preview path with organiserFirstName "Nia"). Both assert title "A friend invited you: …", OG and Twitter title equal it, and `JSON.stringify(meta)` does not contain "Nia". Passes.
- Party with named host: pages.test.ts new test uses title "Garden party" with host "Amani"; title is "A friend invited you: Garden party" and the whole metadata object has no "Amani". The existing test now expects "A friend invited you: Amani's 30th" (a host-typed title stays as typed). Passes.
- Picture: brand-assets.test.ts: `inviteOverline()` is "A friend invited you to", also when a caller still passes "Amina"; both image route files must call `inviteOverline()` and must not mention organiserFirstName / hostFirstName; the drawn invite cards use the new line. Passes. (I did not render the two route files end to end; they are checked by source and by the function they call.)
- Wrong, expired, unreachable links: new party test checks "Plansy" + "This link has expired. Ask for a new one." / "Party invite."; new plan test checks "Plansy" + "A plan on Plansy."; the existing "link turned off" test still passes. Same text as before.
- No review or Take text in the bundle, no migration inserts them: noDemoReviews.test.ts (8 tests). Found: world.json has only the keys anchor, events, note, places, posters, and no field named review/take/comment/rating/excerpt; build-world.mjs reads only the places and events tables; none of the 50+ migrations in supabase/migrations inserts into a table with "take" or "review" in its name; supabase/seed.sql is `select 1`. So no change to world.json or build-world.mjs was needed. The test also proves it would notice a violation (sample strings).
- Design documents: byte-equal, see above. Text checked: no "Claude", "Anthropic", OpenAI, Gemini or similar, and no key, token or secret. It does name the model tiers ("opus, high", "sonnet, high") in the fix-spec work table; I treated those as model choices, not a vendor name, and left them in. 12 of the 68 screenshots viewed (admin queue and agents, phone sign-in, invite, place page, Me, Seen, share card, and others): the only person shown is "Jabari · founder" in the admin sidebar, an invented fixture person (packages/fixtures/src/people.ts says so); the phone number shown is the fake "000316170"; links are 127.0.0.1. I did not open every image.
- Hand-over says Status: finished and is pushed.

Known limits:
- I did not open all 68 screenshots; 12 were viewed.
- The first name still shows to anyone who has the link, for Nilay to decide (not changed, as the brief says):
  1. In the page after it opens: guest plan page (`_components/guest/Parts.tsx` "Nia's plan" and avatar; `GuestApp.tsx` "Nia shares the winner…", "You told Nia you can't make it", "Nia has it sorted", "Message Nia if your plans change"); the older plan page (`_components/plan/PlanApp.tsx`, `PlanHome.tsx`: "Nia invited you to"); the party page (`party/_components/GuestParty.tsx` and `_components/party/PartyApp.tsx`: "Amani invited you to").
  2. The message a host sends: `party/_lib/create.ts` builds "Amani invited you to <title>, <when>. RSVP here, no app needed: <link>".
  3. The guest data route `/guest-api/<code>` and the API card carry `organiser`; the party and plan preview calls carry `organiserFirstName` / `hostFirstName`. Not shown in the preview, but returned to any link holder.
  4. A plan or party title the organiser types stays as typed, so "Amani's 30th" still shows in the preview.
  5. Outside these files: `apps/web/app/(consumer)/seen/_components/SeenPages.tsx` says "<name> invited you to Plansy" on the profile invite link, a different link.
- The README line for the W1 screen table ("who invited you") describes the page after it opens, so I left it.

What is left or risky:
- `oracle/plsdemo` is still unmerged and is the demo data itself (the seed script guarded to staging and test, the reviewer sign-in and a migration). I copied or merged nothing from it. Whoever merges it should keep the staging-only guard; the new noDemoReviews test will fail if its migration inserts Takes or review rows (and that is the case to look at then: such data would belong in a staging seed script, not in a migration).
- The phone bundle (world.json) still ships made-up places and events (297 places, 150 events, 8 posters). Not decided here; left as is.
- Another task adds the WhatsApp share card (sprint 1.15) and may touch the same guest files. My edits there are small (text.ts, four route files, three tests); expect a trivial merge in `_og/text.ts` and `inviteOverline` call sites.
- To run the web and mobile tests in a fresh container the workspace packages must be built first (ui-web, fixtures, analytics...); `pnpm install --frozen-lockfile` exits non-zero on "ignored build scripts" but links the packages.

Blocked on: nothing

## Founder said
nothing
