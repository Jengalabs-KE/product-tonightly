"""Wikimedia Commons photos for going-out places, as links with their licence and credit.

    python -m tonightly_ingest.commons run --area nairobi [--limit N] [--dry-run]
    python -m tonightly_ingest.commons takedown --url <file page> [--request <takedown id>]
    python -m tonightly_ingest.commons takedown --place <place id> [--request <takedown id>]
    python -m tonightly_ingest.commons status

Order of checks in `run`, each one stopping the job before it reads the network:
1. INGEST_CONTACT (the contact Wikimedia asks for in the User-Agent). Not set: the job waits on
   Nilay's decision D11 and exits 0.
2. The source row `wikimedia_commons` (created paused on first use). Paused or opted out: exit 0.
3. A domain opt-out naming a Commons host: exit 0.
4. robots.txt of commons.wikimedia.org. A disallowed API path: exit 3, nothing written.
Then: re-check the files we show (deleted, relicensed, now showing people: removed), search each
place's surroundings, and write the plan in one short transaction. See COMMONS.md.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
from collections.abc import Callable
from dataclasses import dataclass, field

from .areas import AREAS, BBox
from .commons_fetch import (
    BATCH,
    CapReached,
    Client,
    Incomplete,
    Stop,
    Transport,
    near_params,
    pageid_params,
    urllib_transport,
    valid_contact,
)
from .commons_match import (
    NEAR_M,
    CommonsFile,
    Diff,
    file_page_url,
    original_url,
    parse_page,
    place_skip,
    plan_place,
    plan_refresh,
    source_opted_out,
    thumb_url,
    title_from_url,
)

WAITS_ON_D11 = (
    "INGEST_CONTACT is not set. Wikimedia asks every automated client to name a contact in its "
    "User-Agent; which contact to give is Nilay's decision D11. The job waits on it. Nothing was fetched."
)
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)


@dataclass
class Report:
    state: str = "done"
    message: str = ""
    exit_code: int = 0
    counts: dict[str, int] = field(default_factory=dict)

    def lines(self) -> list[str]:
        out = [f"state: {self.state}"] + ([self.message] if self.message else [])
        out += [f"  {k:<40} {v:>7,}" for k, v in self.counts.items()]
        return out


def run_job(store, contact: str | None, area: BBox, *, transport: Transport = urllib_transport,
            limit: int | None = None, dry_run: bool = False, client_opts: dict | None = None,
            log: Callable[[str], None] = print) -> Report:
    """One run. `store` is PgStore or a test double with the same methods."""
    if not valid_contact(contact):
        return Report("waiting_d11", WAITS_ON_D11)
    src = store.source(create=not dry_run)
    if src is None:
        return Report("no_source", "Source wikimedia_commons does not exist yet; a real run creates it, paused.")
    if src.paused or src.opted_out:
        what = "opted out" if src.opted_out else "paused (kill switch off)"
        return Report("switched_off", f"Source wikimedia_commons is {what}. Nothing was fetched or written. "
                      "Switching it on is Nilay's decision.")
    optouts = store.optouts()
    if source_opted_out(optouts):
        return Report("switched_off", "A domain opt-out names Wikimedia Commons. Nothing was fetched or written.")

    places = store.places(area)
    by_id = {p.id: p for p in places}
    held, orphans = store.held(src)
    client = Client(contact or "", transport, **(client_opts or {}))
    switched_off = Report("switched_off", "Source wikimedia_commons was switched off during the run. "
                          "Fetching stopped and nothing was written.", 0)
    diff = Diff(orphan_photo_ids=orphans)
    fetched: dict[str, CommonsFile] = {}
    searched = 0
    capped = False
    try:
        client.check_robots()
        # 1. Re-check what we show (only files on places in this area that may still show them).
        recheck = [h.pageid for h in held if h.place_id in by_id
                   and place_skip(by_id[h.place_id], area, optouts) is None]
        for i in range(0, len(recheck), BATCH):
            if store.is_stopped(src):   # the kill switch is read again before every batch of requests
                switched_off.counts = {"requests": client.requests}
                return switched_off
            try:
                for page in client.query_pages(pageid_params(recheck[i:i + BATCH])):
                    f = parse_page(page)
                    fetched[f.pageid] = f
            except Incomplete:
                diff.counts["refresh_incomplete"] += 1
        # 2. Search new files around each place that may get one and has room.
        have: dict[str, int] = {}
        for h in held:
            have[h.place_id] = have.get(h.place_id, 0) + 1
        taken = {h.pageid for h in held}
        todo = []
        for p in places:
            why = place_skip(p, area, optouts)
            if why:
                diff.counts[f"place_skipped:{why}"] += 1
            elif have.get(p.id, 0) < 3:
                todo.append(p)
        todo.sort(key=lambda p: (have.get(p.id, 0), p.id))
        for p in todo[:limit] if limit is not None else todo:
            if store.is_stopped(src):
                switched_off.counts = {"requests": client.requests}
                return switched_off
            try:
                pages = client.query_pages(near_params(p.lat, p.lng, NEAR_M))
            except Incomplete:
                diff.counts["search_incomplete"] += 1
                continue
            searched += 1
            plan_place(diff, p, [parse_page(pg) for pg in pages], have.get(p.id, 0), taken, optouts)
    except CapReached:
        capped = True
    except Stop as exc:
        return Report(type(exc).__name__, f"Stopped: {exc}. Nothing was written.", exc.exit_code,
                      {"requests": client.requests})
    plan_refresh(diff, held, fetched, by_id, area, optouts)
    counts = {"places_in_area": len(places), "places_searched": searched, "requests": client.requests,
              **diff.summary()}
    if dry_run:
        return Report("dry_run", "Dry run: nothing was written.", 0, counts)
    store.apply(src, diff)
    msg = "Request cap reached; the rest waits for the next run." if capped else ""
    return Report("cap_reached" if capped else "done", msg, 0, counts)


def takedown(store, url: str, request: str | None) -> Report:
    title = title_from_url(url)
    if title is None:
        return Report("bad_url", "Give a Commons file page URL (https://commons.wikimedia.org/wiki/File:...) "
                      "or an upload.wikimedia.org image URL.", 2)
    if request is not None and not _UUID.match(request):
        return Report("bad_request", "--request takes a takedown request id (a UUID).", 2)
    page = file_page_url(title)
    counts = store.takedown(page, [thumb_url(title), page, original_url(title)], request)
    return Report("taken_down", f"Recorded as a url opt-out: {page}. No later run adds it again.", 0, counts)


def takedown_place(store, place: str, request: str | None) -> Report:
    """A venue wants no photos: act at once (no network, source on or off, no contact needed)."""
    if not _UUID.match(place or ""):
        return Report("bad_place", "--place takes the place id (a UUID).", 2)
    if request is not None and not _UUID.match(request):
        return Report("bad_request", "--request takes a takedown request id (a UUID).", 2)
    counts = store.takedown_place(place.lower(), request)
    return Report("taken_down", f"Venue {place.lower()}: its Commons photos are removed and a venue opt-out "
                  "is recorded. No later run searches it.", 0, counts)


def _connect():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("No database: set DATABASE_URL.")
    import psycopg

    return psycopg.connect(url, connect_timeout=5)


def main(argv: list[str] | None = None, *, connect: Callable = _connect, transport: Transport = urllib_transport,
         env: dict | None = None) -> int:
    env = os.environ if env is None else env
    ap = argparse.ArgumentParser(prog="python -m tonightly_ingest.commons", description=__doc__.split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="link Commons photos to places in an area")
    r.add_argument("--area", required=True, choices=sorted(AREAS))
    r.add_argument("--limit", type=int, default=None, help="search at most N places this run")
    r.add_argument("--dry-run", action="store_true", help="fetch and plan, write nothing")
    t = sub.add_parser("takedown", help="remove one Commons file, or all of one venue's, and never add it again")
    who = t.add_mutually_exclusive_group(required=True)
    who.add_argument("--url", help="a Commons file page or image URL")
    who.add_argument("--place", help="a venue's place id: remove all its Commons photos at once")
    t.add_argument("--request", default=None, help="takedown_requests id")
    sub.add_parser("status", help="the switch and the counts")
    args = ap.parse_args(argv)

    from .commons_load import PgStore, Stopped

    if args.cmd == "run":
        contact = env.get("INGEST_CONTACT")
        if not valid_contact(contact):
            print(WAITS_ON_D11)
            return 0
        conn = connect()
        try:
            rep = run_job(PgStore(conn), contact, AREAS[args.area], transport=transport, limit=args.limit,
                          dry_run=args.dry_run)
        except Stopped as exc:
            rep = Report("switched_off", str(exc))
        finally:
            conn.close()
    elif args.cmd == "takedown":
        conn = connect()
        try:
            if args.place:
                rep = takedown_place(PgStore(conn), args.place, args.request)
            else:
                rep = takedown(PgStore(conn), args.url, args.request)
        finally:
            conn.close()
    else:
        conn = connect()
        try:
            status = PgStore(conn).status()
        finally:
            conn.close()
        status["contact"] = "set" if valid_contact(env.get("INGEST_CONTACT")) else "not set (waits on D11)"
        for k, v in status.items():
            print(f"{k:<20} {v}")
        return 0
    for line in rep.lines():
        print(line)
    return rep.exit_code


if __name__ == "__main__":
    sys.exit(main())
