#!/usr/bin/env python3
"""PF44: how many places would get opening hours from OpenStreetMap, without writing anything.

    python3 -I -B scripts/coverage-hours-ratings.osm.py fetch EXTRACT.json --agent NAME
    python3 -I -B scripts/coverage-hours-ratings.osm.py count PLACES.json EXTRACT.json [--city nairobi]

`fetch` makes one Overpass request with the OSM loader's own query (public data, ODbL). `count` reads the
file written by `coverage-hours-ratings.mjs --export-places` and runs the loader's reader and matcher
(services/ingest/tonightly_ingest/osm.py, match.py) in memory. No database is opened, so nothing changes.
It also counts the venue websites we hold, which is the most the venue-website job (venuecrawl) could read.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from dataclasses import replace
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "services" / "ingest"))

from tonightly_ingest import osm  # noqa: E402
from tonightly_ingest.areas import AREAS  # noqa: E402
from tonightly_ingest.match import Venue, _site_key, match  # noqa: E402

REST = "_rest"
# "08:00-22:00" with no days. OpenStreetMap means every day by it; the loader does not read it today.
NO_DAYS = re.compile(r"\d\d:\d\d-\d\d:\d\d(\s*,\s*\d\d:\d\d-\d\d:\d\d)*")


def _in_ring(x: float, y: float, ring: list) -> bool:
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1], strict=True):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def area_of(lng: float, lat: float, areas: list[dict]) -> str:
    """The first launch area (they come in priority order) whose shape holds the point."""
    for a in areas:
        shape = a.get("polygon")
        if not shape:
            continue
        polygons = shape["coordinates"] if shape["type"] == "MultiPolygon" else [shape["coordinates"]]
        for outer, *holes in polygons:
            if _in_ring(lng, lat, outer) and not any(_in_ring(lng, lat, h) for h in holes):
                return a["key"]
    return REST


def _split(counter: Counter) -> dict:
    """Counts of (area, kind) pairs as totals by area and by kind."""
    by_area: Counter = Counter()
    by_kind: Counter = Counter()
    for (area, kind), n in counter.items():
        by_area[area] += n
        by_kind[kind] += n
    return {"total": sum(counter.values()), "by_area": dict(by_area), "by_kind": dict(by_kind)}


def _tag(v: osm.OsmPlace) -> str:
    return ((v.raw_facts.get("tags") or {}).get("opening_hours") or "").strip()


def with_daily(v: osm.OsmPlace) -> osm.OsmPlace:
    """The venue as it would be if times with no days were read as every day."""
    if v.hours or not NO_DAYS.fullmatch(_tag(v)):
        return v
    return replace(v, hours=osm.parse_hours("Mo-Su " + ",".join(s.strip() for s in _tag(v).split(","))))


def count(export: dict, venues: list[osm.OsmPlace]) -> dict:
    """What the OSM loader would do with `venues`, read as opening hours for places the app shows."""
    places = {p["id"]: p for p in export["places"]}
    as_venue = {
        p["id"]: Venue(p["id"], p["name"], p["lng"], p["lat"], p["category"], p["status"], p["phone"],
                       p["website"], blocked=p["blocked"])
        for p in export["places"]
    }
    linked = {i for p in export["places"] for i in p["osm_ids"]}
    todo = [osm.as_venue(v) for v in venues if v.osm_id not in linked]
    result = match(todo, [as_venue[i] for i, p in places.items() if p["target"]],
                   all_osm=[osm.as_venue(v) for v in venues], all_others=list(as_venue.values()))

    def read(by_id: dict[str, osm.OsmPlace]) -> tuple[Counter, Counter, Counter, int]:
        """(places that gain hours, waiting for a person, new places with hours, matched but not shown)."""
        gain: Counter = Counter()
        hidden = 0
        for pair in result.matched:
            place = places[pair.other.key]
            if not by_id[pair.osm.key].hours or place["has_hours"]:
                continue
            if place["shown"]:
                gain[(place["area"], place["category"])] += 1
            else:
                hidden += 1
        unsure: Counter = Counter()
        for pair in result.unsure:
            place = places.get(pair.other.key) if pair.other else None
            if by_id[pair.osm.key].hours and place and place["shown"] and not place["has_hours"]:
                unsure[(place["area"], place["category"])] += 1
        new: Counter = Counter()
        for v in result.new:
            p = by_id[v.key]
            if p.hours and p.status != "closed_permanently" and p.subcategory != "coworking_space":
                new[(area_of(p.lng, p.lat, export["areas"]), p.category)] += 1
        return gain, unsure, new, hidden

    gain, unsure, new, hidden = read({v.osm_id: v for v in venues})
    daily = [with_daily(v) for v in venues]
    daily_gain, daily_unsure, daily_new, _ = read({v.osm_id: v for v in daily})

    sites: Counter = Counter()
    hosts: set[str] = set()
    for p in export["places"]:
        host = _site_key(p["website"])
        if p["shown"] and not p["has_hours"] and host:
            sites[(p["area"], p["category"])] += 1
            hosts.add(host)

    return {
        "osm_venues": len(venues),
        "osm_with_opening_hours_tag": sum(1 for v in venues if _tag(v)),
        "osm_with_readable_hours": sum(1 for v in venues if v.hours),
        "shown_places_that_gain_hours": _split(gain),
        "waiting_for_a_person": _split(unsure),
        "new_places_with_hours": _split(new),
        "matched_places_not_shown": hidden,
        "if_times_with_no_days_meant_every_day": {
            "osm_with_readable_hours": sum(1 for v in daily if v.hours),
            "shown_places_that_gain_hours": _split(daily_gain),
            "waiting_for_a_person": _split(daily_unsure),
            "new_places_with_hours": _split(daily_new),
        },
        "shown_places_without_hours_with_own_website": _split(sites),
        "distinct_websites": len(hosts),
    }


def main(argv: list[str]) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    sub = parser.add_subparsers(dest="command", required=True)
    f = sub.add_parser("fetch")
    f.add_argument("extract", type=Path)
    f.add_argument("--city", default="nairobi")
    f.add_argument("--agent", required=True, help="the User-Agent sent to Overpass")
    c = sub.add_parser("count")
    c.add_argument("places", type=Path)
    c.add_argument("extract", type=Path)
    c.add_argument("--city", default="nairobi")
    args = parser.parse_args(argv)
    bbox = AREAS[args.city]
    if args.command == "fetch":
        osm.USER_AGENT = args.agent
        osm.fetch_overpass(bbox, args.extract)
        print(f"wrote {args.extract}")
        return
    elements, version = osm.read_complete_elements(args.extract)
    out = count(json.loads(args.places.read_text()), list(osm.shape(elements, bbox, version)))
    print(json.dumps({"osm_data_as_of": version, **out}, indent=2, sort_keys=True))


if __name__ == "__main__":
    main(sys.argv[1:])
