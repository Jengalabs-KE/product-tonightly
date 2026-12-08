# Mapillary street photos: what the rules say, and why there is no job

**Verdict: stop. We built nothing that fetches from Mapillary.**

Mapillary's API host (`graph.mapillary.com`) tells every robot to stay away from all of it
(`Disallow: /`). Mapillary's own terms forbid ignoring robots.txt. Our rule (DECISIONS #46, repo
rule 1) says a job stops when robots.txt forbids it.

**The reason for the stop, stated exactly:** the "no people" check and the thumbnails both need
`graph.mapillary.com` (detections and `thumb_*_url`), and its robots.txt closes it. Area search
does not need that host: Mapillary's coverage tiles on `tiles.mapillary.com` find photos near a
place and facing it, and that host sets no robots rules. But the tile route cannot check for
people. So the job as briefed (near, facing, no people, thumbnails) cannot be built. Whether a
smaller tile-only job should exist is Nilay's call (see "What would have to change").

So there is no Mapillary job, no source row and no code that calls Mapillary.

Read logged out on 8 Dec 2026. Nothing was signed in, accepted or downloaded.

## What we found

Each line says where it comes from and whether we read it ourselves ("read") or did not ("not checked").

### robots.txt

| Host | What it says | Status |
|---|---|---|
| `graph.mapillary.com` (the API: image details, detections, thumbnails) | `User-agent: *` then `Disallow: /`. Every path is closed to every robot, `/images` included. | read, <https://graph.mapillary.com/robots.txt>, 8 Dec 2026 (HTTP 200) |
| `www.mapillary.com` (the website, image pages) | `User-Agent: *`, `Disallow: /dashboard/`. Image pages under `/app` are not closed. | read, <https://www.mapillary.com/robots.txt>, 8 Dec 2026 (HTTP 200) |
| `tiles.mapillary.com` (vector tiles, the route Mapillary names for area search) | HTTP 404 with no body, so no rules (RFC 9309 treats a 4xx as no restriction). | read by review round 1, 8 Dec 2026, <https://tiles.mapillary.com/robots.txt> |

The brief's no-people check and thumbnails need `graph.mapillary.com` (detections, `thumb_*_url`).
That host is closed, so they are disallowed. Area search is a different matter: the entity
endpoint `graph.mapillary.com/images?bbox=...` is closed and takes only "a very limited bounding
box search", but the area search does **not** have to use it. See the tile route below. An earlier
version of this file said the website had no robot-allowed way to search by area and that the job
"would need" the API host for it; that was wrong.

### The tile route (open, but it cannot check people)

All lines below: read by review round 1, 8 Dec 2026 (not re-read in this fix).

- **API page says tiles are the way to search by area.**
  <https://www.mapillary.com/developer/api-documentation>: "entity endpoints do not provide any
  spatial filtering capabilities beyond a very limited bounding box search, and it is expected
  that clients use vector tiles for such use-cases at scale."
- **Address.** `https://tiles.mapillary.com/maps/vtp/mly1_public/2/{z}/{x}/{y}`, an `image` layer
  at zoom 14. Fields: `id`, `captured_at`, `compass_angle`, `is_pano`, `quality_score` and
  `creator_id`. **`creator_id` must be dropped and never stored** (no contributor id or name).
  That is enough to find photos near a place and facing it. It carries no detections, so it cannot
  show whether a person is in the photo.
- **Token.** The tiles need a client token. Any Mapillary account, `client_id` or token is
  Nilay's alone (repo rule 3). None exists and none was used.
- **robots.txt.** <https://tiles.mapillary.com/robots.txt> answered HTTP 404 with no body, so it
  sets no rules (see the table above).
- **Terms.** Section 11 names "Mapillary vector tiles" as one of the Developer Tools
  (<https://www.mapillary.com/terms>).
- **Daily limit.** "Requests to tiles.mapillary.com are limited to 50,000 per day (not per
  minute)" (API page above). Any tile job has to stay far under it.
- **Showing the photo.** Link to, or embed from, `www.mapillary.com`, whose robots.txt closes only
  `/dashboard/`. The API page's embed address:
  `https://www.mapillary.com/embed?image_key=IMAGE_ID&style=STYLE`.
- **What it cannot do.** The "no people" check and thumbnails: both need `graph.mapillary.com`.

### Terms of use (effective 15 Feb 2024)

Source: <https://www.mapillary.com/terms>, read 8 Dec 2026.

- **Robots.txt is binding.** Section 5 lists, among things users must not do: "Bypass or ignore
  instructions contained in our robots.txt file". So the API host's `Disallow: /` is part of the
  terms, not only a hint. This is the stop line.
- **Scraping.** Section 5 also forbids "data mining, robots or similar data gathering or extraction
  methods not approved by Mapillary".
- **Licence.** Section 3(b): other users' content is "subject to the Creative Commons Share Alike
  (CC BY-SA) license" (linked to CC BY-SA 4.0) "unless we indicate otherwise". Some content may be
  under other terms, for example CC BY-NC-SA, and those win where they conflict.
- **Commercial use.** Section 3(a) sends commercial use to Section 12. Section 12 allows it for
  building products and apps, with safeguards against re-identifying or unblurring anyone.
- **Developer apps.** Section 11: an app must be registered to get a `client_id` (an account,
  which is Nilay's decision alone), and must "materially supplement" Mapillary, not just pass its
  content on.
- **Credit.** Section 11: show the Mapillary logo and link to the Mapillary homepage or the
  image's Mapillary page. We found no rule that the contributor's username must be shown, so stop
  condition (b) does not apply. The CC BY-SA licence itself asks to credit the creator; how
  Mapillary wants that done is in its Licenses help article, which we could not read (below).
- **People.** Section 6: Mapillary uses "technology designed to blur the faces of individuals and
  vehicle license plates". Section 5 forbids trying to unblur or re-identify anyone. Blurring is
  not promised to be perfect.

### API documentation

Source: <https://www.mapillary.com/developer/api-documentation>, read 8 Dec 2026 through a page
reader. The last fifth of the page came back as a summary, not word for word; the lines marked
"summary" below come from that part.

- Every request to `graph.mapillary.com` needs an access token. read.
- Small-box search on the closed API host (not the route we would use; the tiles are): `GET https://graph.mapillary.com/images?bbox=minLon,minLat,maxLon,maxLat`. The box
  must be under 0.01 square degrees. No paging for box searches. read.
- Image fields include `captured_at`, `computed_geometry`, `computed_compass_angle`, `is_pano`,
  `creator {username, id}`, `thumb_*_url` and `detections`. read.
- Detections carry a class name in `value`. Whether a person class exists: not checked (the class
  lists are on separate pages we did not open).
- Rate limits: search 10,000 a minute per app, entity look-ups 60,000 a minute, tiles 50,000 a day
  (not per minute). Read by review round 1, 8 Dec 2026 (first two were "summary" in the build).
- Whether thumbnail links expire: the page does not say. not checked.

### Licences help article

<https://help.mapillary.com/hc/en-us/articles/115001770409-Licenses>: **not checked.** The help
site answered 403 to our page reader on 8 Dec 2026.

## What would have to change before a job is built

Any one of these, each Nilay's to pursue:

1. Mapillary changes `graph.mapillary.com/robots.txt` to allow `/images`. Read it again first.
2. Mapillary gives written permission for this use (terms section 3(c) allows "prior written
   permission"). Keep the reply with the source record.
3. A different, robot-allowed route Mapillary publishes for open data (for example a bulk dataset
   release). Checked by review round 1: <https://www.mapillary.com/open-data> and
   <https://www.mapillary.com/datasets> are not it. The tile route (above) is the one open route.

### Nilay's choice (we do not choose for him)

- **(i) No job.** Leave Mapillary out. Nothing to do.
- **(ii) A link-only or embed-only tile job, with no people check of our own.** It finds photos
  near a place and facing it from the tiles, drops `creator_id`, and links to or embeds the
  Mapillary page. It needs his client token and his call under the photo rule (plan/17, T32),
  because we could not check for people ourselves. Stay far under 50,000 tile requests a day.
- **(iii) Ask Mapillary in writing** (terms section 3(c), "prior written permission"), for the
  API host or for this use. Keep the reply with the source record.

If one of the earlier changes (or choice ii or iii) happens, the build brief (`pdmap-build`) still applies as written: source row
`mapillary` created paused, no token printed or stored, robots.txt checked first, no contributor
name or id stored, `link_only` photos linking to the Mapillary image page, takedown through
`source_optouts`, whole source removed with `select private.purge_source(<source id>, <takedown id>)`.

## Credit line, for later

If a job is ever allowed, the screens must show the Mapillary logo with a link to the image's
Mapillary page, and "CC BY-SA 4.0" linked to <https://creativecommons.org/licenses/by-sa/4.0/>.
Confirm against the Licenses article before then.
