# Venue event pages (`venue_events:nairobi`)

The environment that runs discovery's `venue_events` source, with Crawlee. Off. The rules, the seed list,
the switches and the takedown path are in `services/discovery/README.md`.

From this folder:

    uv run discovery run --source venue_events:nairobi --dry-run -v
    uv run pytest
