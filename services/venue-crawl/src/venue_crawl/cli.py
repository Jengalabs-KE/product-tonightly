"""venue-crawl: opening hours, menus and prices from cleared venue websites (source venue_site).

    venue-crawl run [--dry-run] [--fixtures DIR] [--sites FILE] [--database-url URL]
    venue-crawl takedown --host HOST | --all [--database-url URL]
"""

from __future__ import annotations

import argparse
import os
import sys
from contextlib import contextmanager
from pathlib import Path

from discovery.fetch import fixture_transport
from discovery.optout import OptOutList

from . import job, load, sites
from .fetching import PageMemory, make_fetcher
from .text import CREDIT

HERE = Path(__file__).resolve().parents[2]
DEFAULT_SITES = HERE / "config" / "sites.toml"
DEFAULT_DATA = Path(os.environ.get("VENUE_CRAWL_DATA", HERE / "data"))


def _connect(url: str):
    import psycopg

    @contextmanager
    def connect():
        with psycopg.connect(url) as conn:
            yield conn

    return connect


def cmd_run(a: argparse.Namespace) -> int:
    site_list = sites.load(a.sites)
    data = Path(a.data)
    optout = OptOutList.load(data / "optout.json")
    if a.fixtures:
        transport = fixture_transport(a.fixtures)
        fetcher = make_fetcher(site_list, transport=transport, optout=optout, sleep=lambda s: None)
        memory = PageMemory(None)
    else:
        fetcher = make_fetcher(site_list, optout=optout)
        memory = PageMemory(data / "page-memory.json")
    connect = source_on = None
    url = a.database_url or os.environ.get("DATABASE_URL")
    if url:
        connect = _connect(url)

        def source_on() -> bool:
            with connect() as conn:
                src = load.source(conn)
            return src is not None and not src.off
    elif not a.dry_run:
        print("DATABASE_URL is not set (or use --dry-run).", file=sys.stderr)
        return 2
    report = job.run(site_list, fetcher, memory, connect=connect, dry_run=a.dry_run, source_on=source_on,
                     data_dir=data)
    print("\n".join(report.lines(a.dry_run)))
    return {"ok": 0, "source_off": 0, "no_list": 3, "stopped": 3}[report.state]


def cmd_takedown(a: argparse.Namespace) -> int:
    if bool(a.host) == bool(a.all):
        print("Give exactly one of --host or --all.", file=sys.stderr)
        return 2
    url = a.database_url or os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    data = Path(a.data)
    if a.host:
        optout = OptOutList.load(data / "optout.json")
        optout.add("domains", a.host)
        optout.save()  # never fetched again, even before the database step
        memory = PageMemory(data / "page-memory.json")
        memory.forget_host(a.host.lower())
        memory.save()
    with _connect(url)() as conn:
        counts = load.takedown_host(conn, a.host) if a.host else load.takedown_all(conn)
        conn.commit()
    print(f"Takedown done ({'host ' + a.host if a.host else 'the whole venue_site source'}): {counts}")
    return 0


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="venue-crawl", description=__doc__, epilog=f"Credit: {CREDIT}",
                                formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--data", default=str(DEFAULT_DATA), help="data folder: page memory, opt-outs, Crawl4AI cache")
    sub = p.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="the weekly run over every cleared page", epilog=f"Credit: {CREDIT}")
    r.add_argument("--sites", default=str(DEFAULT_SITES))
    r.add_argument("--dry-run", action="store_true", help="fetch and read, write nothing")
    r.add_argument("--fixtures", help="serve saved pages from DIR/web/index.json instead of the web")
    r.add_argument("--database-url")
    r.set_defaults(func=cmd_run)
    t = sub.add_parser("takedown", help="remove one site's or the whole source's menus and values")
    t.add_argument("--host")
    t.add_argument("--all", action="store_true")
    t.add_argument("--database-url")
    t.set_defaults(func=cmd_takedown)
    return p


def main(argv: list[str] | None = None) -> int:
    a = parser().parse_args(argv)
    return a.func(a)


if __name__ == "__main__":
    raise SystemExit(main())
