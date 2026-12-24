# pxbookterms: booking requests and the draft venue terms

Status: finished
Model: the one the brief set (its name is left out of the repository). Effort: medium
Branch: `pxbookterms-venue-terms-uv52dv` (the name the session was given), from `oracle/stack-1224f-land` (350d3fca9; `main` did not hold it yet).

## What changed

While the venue terms are a draft (`VENUE_TERMS.final` is false):

- **Server.** `PUT /venues/:placeId/whatsapp` answers 409 with "Our venue terms are not final yet; we will write to you". It stores nothing.
- **Codes already sent out.** A booking-number code from before no longer switches requests on. The WhatsApp reply is the same line, and the code is not used up.
- **Claims from before.** The claim still finishes. If it also asked for booking requests, those stay off, and the reply says the claim is confirmed and adds the line.
- **Venue page.** The WhatsApp card shows the line and has no button to turn requests on, get a new code or change the number. A venue that is already on stays on and can turn them off.
- **Claim done card.** It no longer says booking requests are ready or on.

Once the terms are final:

- **Venue page.** The card shows a link to the full terms and an empty tick box. "Yes, send booking requests" works only after the tick. The box starts empty each time.
- **Server.** The version is stored only when the request carries `termsAccepted: true` and the current version. Anything else gets 409 and stores nothing. A code that names another version turns nothing on.

No legal words were written. The tick box uses the sentence already in the claim flow. `docs/legal/`, `terms.ts` and `terms-full.ts` are unchanged. No database change.

## Rows that already carry the draft's version (read only)

Run it on the live database. It shows table, row id, venue id, state and date; no names, numbers or contacts. I ran it in a read-only transaction on the made-up test database. I did not run it on live data, and I changed no data.

```sql
select 'venue_claims' as table_name, id::text as row_id, place_id, status::text as state, created_at as recorded_at
  from public.venue_claims where terms_version = 'VT-1'
union all
select 'whatsapp_claim_codes', id::text, place_id, purpose || case when used_at is null then ', not used' else ', used' end, created_at
  from public.whatsapp_claim_codes where terms_version = 'VT-1'
union all
select 'venue_messaging_optins', id::text, place_id, case when opted_out_at is null then 'on' else 'off' end, opted_in_at
  from public.venue_messaging_optins where evidence_ref like 'venue\_claims:%:terms:VT-1'
union all
select 'whatsapp_consent_log', l.id::text, c.place_id, case when l.granted then 'yes' else 'no' end, l.at
  from public.whatsapp_consent_log l
  left join public.venue_claims c on c.id::text = split_part(l.evidence_ref, ':', 2)
 where l.evidence_ref like 'venue\_claims:%:terms:VT-1'
order by table_name, recorded_at;
```

## Tests run

Failed first, before the fix: `venue-terms.test.ts` `Tests  5 failed | 3 passed (8)`; `booking-terms.test.tsx` `Tests  6 failed (6)`.

After the fix:

- API, WhatsApp module on its own database (tonightly_b22, 158 migrations): `Test Files  11 passed (11)`, `Tests  103 passed (103)`
- Web, venue pages: `Test Files  16 passed (16)`, `Tests  116 passed (116)`
- WhatsApp gateway, `go-live`: `Test Files  1 passed (1)`, `Tests  25 passed (25)`
- Contracts, `listings`: `Test Files  1 passed (1)`, `Tests  11 passed (11)`
- Type checks (api, web, whatsapp, contracts): no errors. Lint on the changed files: no findings.

The full suite was not run, as the brief says. The page was checked by component tests, not in a browser.

Four API test files used made-up versions ("v1", "venue-v1"). They now send the current version and the yes, because the server asks for both.

## Done when

- Draft: no terms version stored when turning on booking requests: yes, by page, by server and by WhatsApp code.
- Draft: refused with the line, on the server too: yes.
- Final: version stored only from a real yes on that page: yes.
- No legal words: yes.
- Tests that failed first: yes.
- One read-only query, no data changed: yes, above.

## Known limits

- **The final terms need a new version number.** The draft is VT-1. If the final text keeps VT-1, old records of the draft look the same as real ones, and an unused code from before would count. A comment by `VENUE_TERMS` says so.
- **Staff can still record a venue's yes** given by phone or email (`POST /staff/venues/:placeId/whatsapp`). It stores no terms version, so I left it open. Founder's call if it should close too.
- **START still works.** A venue that sent STOP can send START to undo it. No terms version is stored.
- **"We will write to you" keeps no list.** Nothing notes who was refused (N4 in the same review).
- **No new venue can turn requests on from its page** until the terms are final.
- `scripts/db-start.sh` fails on a fresh machine with Docker 29 when the network does not exist yet. I made the network by hand and did not change the script.

## What is left

- The founder: the final terms, with a new version number, then the switch.
- `STATUS.md` was not touched, so the landing session can add its line without a clash.
