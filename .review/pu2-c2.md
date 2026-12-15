Check: 2
Fixed: 1
Still open: 1
Tests: fail

(Draft. Major 2 and the test runs are still being checked; this file is updated as the check goes on.)

## Major 1 (Tilly's event reads skip the source switch): fixed

All four service-key event reads now call `private.event_is_live(e.id)` in place of `e.listing_status = 'live'`:
find by title `apps/api/src/modules/ask/catalog.ts:339`, events at a venue `catalog.ts:349`, event cards
(`eventsByIds`) `catalog.ts:381`, and the last check before an answer is sent `apps/api/src/modules/ask/stream.ts:87`.
City event search (`catalog.ts:355-367`) goes through `eventsByIds`, so it is covered too.

## Major 2 (plans keep a switched-off place for good, everywhere): being checked
