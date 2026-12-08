Status: finished
Model and effort I ran as: opus, medium

What I did: A pure word check in services/trust (`abuse.ts`) finds slurs, explicit sexual words and direct abuse
(English, Swahili, Sheng) after folding case, accents, look-alikes, digit/symbol swaps, spaced and stretched letters.
The Takes API holds a Take, comment or reply with a hit exactly like the phone-number hold (new system reason
`auto_abusive_text`, harm), each hold with its own report and notice; tags and dish names with a hit get a 400.

Files changed:
- services/trust/src/abuse.ts (new), services/trust/src/index.ts, services/trust/src/moderation.ts, services/trust/src/tags.ts
- services/trust/test/abuse.test.ts (new), services/trust/README.md
- apps/api/src/modules/takes/shared.ts, takes.ts, social.ts, moderation.ts, README.md
- apps/api/src/modules/takes/test/text-hold.test.ts (new)
- supabase/migrations/20261212090000_pp46_01_text_hold.sql (new), supabase/tests/pp46_text_hold_test.sql (new)
- docs/legal/04-community-rules.md (the one line)

Wiring files touched: supabase/migrations/20261212090000_pp46_01_text_hold.sql (adds only
`private.pp46_auto_notice_text(target, reason)`, execute for service_role only; the phone wording delegates to the
unchanged `private.b30_notice_text`). No old migration edited. Latest migration on oracle/pp46 was 20261208123000, so
the version is later than everything there.

Tests run and result:
- `pnpm --filter @tonightly/trust test`: pass. "Test Files  5 passed (5)", "Tests  66 passed (66)"
- `pnpm --filter @tonightly/trust typecheck`: pass (tsc --noEmit, no output)
- `pnpm --filter @tonightly/trust lint`: pass (eslint, no output)
- `pnpm --filter @tonightly/api typecheck`: pass (tsc --noEmit, no output). Note: in this fresh cloud checkout it
  first failed outside my files because `@tonightly/huddle-engine` and `@tonightly/geo` had no built `dist/`; I ran
  `pnpm --filter @tonightly/geo --filter @tonightly/huddle-engine build` locally (nothing committed) and it passed.
  Also `pnpm install --frozen-lockfile` ends with ERR_PNPM_IGNORED_BUILDS (esbuild, sharp build scripts), same on main.
- `pnpm --filter @tonightly/api lint`: pass (eslint, no output)

Database tests for the server gate (NOT run here: no database in this cloud session):
- apps/api/src/modules/takes/test/takes.test.ts, social.test.ts, moderation.test.ts (existing; phone hold must read as before)
- apps/api/src/modules/takes/test/text-hold.test.ts (new)
- supabase/tests/pp46_text_hold_test.sql (new pgTAP), and supabase/tests/b30_takes_test.sql
- the new migration applied from empty (all migrations, then the tests)
- From apps/api: `npx vitest run --config src/modules/takes/vitest.config.ts`

Self-check against the brief:
- Listed terms found incl. swapped, spaced, stretched: services/trust/test/abuse.test.ts "finds swapped, spaced,
  stretched and look-alike forms" (b1tch, s1ut, @sshole, a$$hole, f u c k y o u, f.u.c.k o.f.f, biiiiitch, full-width,
  Cyrillic, zero-width, accents) passes.
- Innocent examples and fixture Takes not flagged: "does not flag words that are normal in a review" (cocktail, breast
  of chicken, sex on the beach, Scunthorpe, assorted, kill for these ribs, goodie, cumin, retardant, Niger, 5/5 ...)
  and "never flags the fixture world's Takes" pass. Existing trust tests still pass (66 total).
- New or edited Take with a hit is hidden_pending, invisible, one report, one notice without "phone number":
  text-hold.test.ts "is hidden on create ..." and "is hidden on edit ..." (written, not run).
- Comment and author's reply held, no notification to the other person: text-hold.test.ts "hold a comment and the
  author's reply, and tell nobody else" (written, not run). Code: social.ts sends no notify when any hold applies.
- Editing words out releases; a moderator's hide stays: "is hidden on edit, and comes back at once ..." and "stays
  hidden after the words go when a moderator hid it" (written, not run).
- Custom tag and dish name refused: "are refused with a plain 400 that does not repeat the words" (written, not run);
  the tag rule is also unit-tested in services/trust.
- Dismissing another report does not put held text back; ruling on the text report does: "is not put back when
  another report is dismissed; ruling on the words report does", plus the appeal test (written, not run).
- Phone plus words hidden until both cleared: "stay hidden until both are cleared, with a notice for each" and "a
  moderator clearing one of the two leaves it hidden" (written, not run).
- Phone hold behaves and reads as before: phone path uses the same report, the same notice text (pgTAP checks
  pp46_auto_notice_text = b30_notice_text for phone) and the same release rules; existing takes/social/moderation
  tests must confirm on the server gate (not run here).
- Never log text or matched words: the API uses only `hasAbusiveText`/`autoHoldsFor` (booleans); report detail is
  `{ found: "listed_words" }`; notices and errors carry fixed wording; tests assert the words are absent.
- Hand-over says finished and is pushed: this file.

Design notes (things that changed in shared logic):
- autoHide takes a `reason` (default phone). Notice dedupe is now per reason (an open auto notice whose report has
  the same reason), so a Take with both gets two notices. When the item is already hidden by the other automatic
  hold (not by a moderator), the second reason still gets its notice.
- releaseAutoHide takes a `reason`; it closes only that reason's report and notices, and releases only when no other
  open harm report (e.g. the other hold) and no moderator hold remains.
- putBack keeps an item hidden for each automatic hold its text still calls for, unless a person ruled on that
  report now (`cleared`) or already ruled on the latest report of that reason (so clearing the words, then the
  phone, brings it back). An edit that still holds the words files a new report, so an old ruling never covers new text.
- Moderator decisions never settle `auto_abusive_text` as a side effect (like `auto_phone_number`).
- A user report for hate, sexual or threat on an older post that has listed words hides it at once (like
  personal_data with a phone number).
- Moderator queue snapshot shows an `abusive_text` flag (the kind, never the words).

Known limits:
- A word list misses context and new spellings, and catches a rare innocent use (e.g. "faggots" the British dish,
  "Malaya" the old place name). A held item is checked by a person within a day.
- Masked words ("f*ck you", "f**k off") and partly spaced words ("fu ck") are not caught; stretching counts only from
  three repeated letters ("biiitch", not "biitch"). Plain swearing ("fucking good", "shit service") is deliberately
  not on the list.
- Plan chat, venue replies, profile names and display names are not filtered by this part.
- The Swahili and Sheng terms (malaya, kahaba, msenge, wasenge, tomba and forms, mboro, mboo, kuma yako/mako/nyoko,
  kuma ya mama, kula mavi) want a native Swahili and Sheng speaker's check.
- Minor: if a moderator restores an item whose text holds both a phone number and listed words that arrived while a
  moderator was holding it, the second automatic notice may not be sent (the reports are still filed and it stays hidden).

What is left or risky: the database tests above have not run; they are for the batched server gate. Another unlanded
task (plsblock) edits social.ts; my social.ts change is one small block in createTakeComment plus two import lines.

## Founder said
nothing
