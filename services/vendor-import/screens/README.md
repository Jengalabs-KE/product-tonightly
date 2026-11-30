# Purge drill: the place pages before and after

What the founder's "no place page breaks" means, seen on the real web place page (B18) with B09's
API on B27's own test database (`tonightly_b27`): the fixture Nairobi as open data, the made-up
500-venue vendor file imported, then `vendor-import purge --confirm vendor.apify`.

Phone size (393 × 852), light and dark. Shots taken 30 Nov 2026.

| Page | Before the purge | After the purge |
| --- | --- | --- |
| Acacia Coffee Room: open data and the vendor both know it | `shots/before-shared-light.png`, `-dark` | `shots/after-shared-light.png`, `-dark`: same page; the price band and opening hours only the vendor gave are gone; nothing else changes |
| Amani Club Express: only the vendor knew it | `shots/before-vendoronly-light.png`, `-dark` | `shots/after-vendoronly-light.png`, `-dark`: the place is hidden; its link shows the app's own "We can't find that page" (404), not an error |

Found on the way (requests in STATUS.md): the web place page caches its data for up to 10 minutes
(`revalidate = 600`), so a purged or taken-down listing can still show for up to 10 minutes after
the database hid it. The API answers 404 at once.

How to run it again (port 5188 only; stop only the PIDs you start):

```bash
cd services/vendor-import
bash bin/test-db.sh && bash bin/run.sh seed-open-places && bash bin/run.sh import samples/apify-nairobi-500.json
cd ../../apps/web
TONIGHTLY_ENV=local DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54422/tonightly_b27 \
  TONIGHTLY_API_URL=http://127.0.0.1:5188/__api NEXT_PUBLIC_API_URL=http://127.0.0.1:5188/__api \
  ./node_modules/.bin/tsx ../../services/vendor-import/screens/harness.mts &
node ../../services/vendor-import/screens/shoot.mjs /tmp/shots before shared=<placeId> vendoronly=<placeId>
# purge, delete apps/web/.next/dev/cache/fetch-cache (or wait 10 minutes), shoot "after"
```
