Check: 2
Fixed: 0
Still open: 1
Tests: pass

Scope: one targeted check of the fix3 fix only (`git diff ed72061 459a85d -- services/whatsapp`: reader.ts,
apply.ts, handler.ts, test/venue/replies.test.ts; .handover/plwa-fix3.md). Checked on oracle/plwa at 459a85d.
The earlier check text (at 46c10f8) is in git history.

Round 2 had one major. The check before this one left two majors open (items 1 and 2 below). Item 2 is now fixed.
Item 1 is still open: the fix covers words with a straight apostrophe only, and WhatsApp replies often have none.
So round 2's major stays open.

## The two open items

1. OPEN. [major] services/whatsapp/src/venue/reader.ts:133 (with :176) Negation is still lost when a reply leaves
   the apostrophe out, or uses a different apostrophe. `NEGATION` matches `n't` only with a straight `'`, and the
   normaliser at :176 maps only `’` and a backtick. The 10 phrases in the earlier check are fixed (test "round 2 check
   fixes", 20 cases). But on a reminder each of these still reads `yes` at 0.95, gives `still_on`, makes no desk item
   and leaves the booking confirmed: "we wont be still on", "dont think we are still on", "it doesnt look all good",
   "isnt all good", "we arent still on", "aint all good", "couldnt keep it, all good otherwise", "we won‘t be still
   on" (U+2018), "we wonʼt be still on" (U+02BC), "nt still on", "unable to host, all good otherwise" and "haitakuwa
   still on" (Swahili "it will not be"). On a request they read `yes` (asked to tap; typed text never confirms, so
   that path is safe). Typing without apostrophes is normal on phones, so the group can still turn up at a venue
   that said it can't host them. The rule the brief set was "never `yes` in request or reminder context; a desk item
   on a reminder". Shown by a throwaway probe (below); no committed test covers these words.
   Fix: in `NEGATION` accept `n'?t\b` forms with or without an apostrophe (wont, dont, doesnt, isnt, arent, aint,
   wasnt, werent, couldnt, wouldnt, shouldnt, didnt, havent, hasnt, cant) and add `unable`, `hai\w*` (or at least
   haitakuwa, haitawezekana, haiwezi). At :176 map every apostrophe-like character (‘ ’ ʼ ´ ` ′) to `'`. Add these
   phrases to the "round 2 check fixes" tests in both contexts.

2. FIXED. services/whatsapp/src/venue/apply.ts:372 A No tap after the venue's yes now keeps the booking `confirmed`
   and sets `venueCancelled`. The plan guard at flows/venue.ts:190 does not count `confirmed`, so the rebook goes
   out. Test: "after a venue cancel (No tap), the plan can book another place at once" (route `whatsapp`). Also
   checked by probe: No on a reminder, then `requestBooking` for another venue on the same plan gives
   `{"route":"whatsapp","bookingId":"bk_2"}`; a repeat No tap gives `sent_to_desk` with no notice and no message
   to the venue; a later Yes tap, a change-context Yes and a cancel-context No on the flagged booking all go to the
   desk with no notice; the second venue's typed reply goes to its own booking (bk_2), not the cancelled one.

## The flows/ limit (builder's known limit)

No wrong result today. Nothing in `src/flows/` sends reminders, change or cancel messages to a venue yet.
`bookingTick`, `venueOptOut` and `bookingDeliveryFailed` act only on open states, so a flagged `confirmed` booking
is left alone; nothing in this service tells the group a flagged booking stands. The flag survives a snapshot
(`exportRows` copies every field). When the reminder sender is built it must skip `isVenueCancelled()` bookings,
as the builder says.

## New findings

1. [minor] services/whatsapp/src/venue/handler.ts:130 A typed reply that names no message is sent to the venue's
   cancelled booking before any confirmed one, with no time limit. Probe: the venue cancels bk_1 (No tap), the
   organiser rebooks the same venue (bk_3, confirmed), then the venue types "sorry we have to cancel tonight, power
   is out": it is filed as "venue wrote again" on bk_1, with no Tilly event for bk_3. The same happens for any later
   booking at that venue until retention deletes the old one. The desk still gets the venue's words, so a person
   can act, but the item names the wrong booking. This lookup already worked this way for `needs_human` before
   fix3. Fix: only use a cancelled or desk booking whose slot is still ahead (or within the same window as the
   confirmed one); otherwise fall through to the confirmed lookup, and call it ambiguous when both exist.
2. [low] services/whatsapp/src/venue/reader.ts:133 Some friendly replies now go to the desk because of a harmless
   "no" or "n't" elsewhere: "no stress, all good", "still on, no changes", "still on, don't worry", "all good,
   nothing changes". Safe, but extra desk work. Fix: rewrite these common friendly pairs ("no stress", "no
   changes", "don't worry", "nothing changes") to "no problem" before the negation check, with tests.

## Checks run (cloud session, services/whatsapp at 459a85d)

- `pnpm install --frozen-lockfile`: all 1192 packages added; pnpm exits 1 on ignored build scripts (esbuild,
  sharp), the same warning earlier checks saw.
- Probe: a throwaway test (deleted, not committed) ran 40 negative and 17 friendly replies through the venue
  handler in reminder and request context, plus the rebook paths above.
- Targeted run (each in `timeout 900`, on the branch as it is, probe removed first):
  ```
  pnpm exec vitest run test/venue
   Test Files  5 passed (5)
        Tests  343 passed (343)
  pnpm exec tsc --noEmit      exit 0, no output
  pnpm exec eslint .          exit 0, no output
  pnpm sim                    full: 11 checks PASS; fallback: deepLinkOffered PASS, nothingSentToVenue PASS;
                              All checks passed.
  ```
  The round 2 tests for findings 2 to 6 (repeat No taps, Yes after a cancel, "no, it is fine", "no change"
  wording) are in test/venue/replies.test.ts and pass, so the fix broke none of them. The full package run
  (the builder's 26 files / 818 tests) was not repeated; the brief limits this check to test/venue.
- Turbo and CI were not run (CLAUDE.md rule 11).
