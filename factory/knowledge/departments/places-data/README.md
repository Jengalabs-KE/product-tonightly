# Department: Places data

Owner: Founder (data licensing is one of the "hardest rules"; see `CLAUDE.md` rule 4)
Data class: red (the highest class of its work: review text can carry a reviewer's name, and a reviewer who is not a user is still a person. Reviews by a named person are red in `factory/knowledge/README.md`, Data class. Place and event facts alone would be amber. Owner to confirm.)
Interface: ask via a task to the owner. Read this README, `docs/product/08-places-data-plan.md`, `plan/10-cheap-discovery-plan.md` and `ops/sources/README.md`. Switches and purge go through `services/vendor-import/README.md`.

## What this department does

It keeps every Nairobi place and event in Plansy fresh and credited, from free lawful sources first: Overture Maps, OpenStreetMap, venue sites, public calendars, official social APIs, venue claims, partner feeds and our own Takes. A paid vendor is a swappable fallback, off by default.

## Facts other agents need

- Nairobi places came from Overture Maps (about 57,800 at import). (source: `HANDOFF.md`, `STATUS.md`)
- One discovery engine reads public sources nightly, merges duplicates, scores confidence, then publishes, sends to a person, or rejects. (source: `services/discovery/README.md`)
- The vendor import is built and **off by default**. The founder decides after the 10 Jan 2027 coverage test: the vendor path or a Google Places key, never both. (source: `services/vendor-import/README.md`, `DECISIONS.md` #24, #35)
- Ratings are labelled by source and link out. We store facts and links, not copies. (source: `docs/product/08-places-data-plan.md`, `ops/handbook/CURATOR-HANDBOOK.md` section 1)
- Buzz labels come only from lawful sources and real counts. (source: `docs/product/19-social-buzz.md`)

## Rules for this department

- Never scrape logged in or get around bot protection, CAPTCHAs, logins or rate limits. (source: `CLAUDE.md` rule 1)
- Credit sources; honour takedowns within 24 hours. (source: `CLAUDE.md` rule 1, `plan/03-ai-and-agents.md` section 11)
- Founder's-risk sources stay listed but off. (source: `ops/README.md`, `DECISIONS.md` #35)
- Never buy a vendor pull, a map key or a places key without the founder; nothing is paid now. (source: `DECISIONS.md` #40)

## Skills

| Skill | File |
| --- | --- |
| Vendor data on, off and purge | `services/vendor-import/README.md` |
| Source list and switches | `ops/sources/README.md` |
| Discovery pipeline | `services/discovery/README.md` |
| Place imports (Overture) | `services/ingest/README.md` |
