"""Command line: `python -m scrape_listings run [--site NAME] [--dry-run] [--fixtures DIR]`.

    python -m scrape_listings run --dry-run                          # says why each site stops (as shipped: all)
    python -m scrape_listings run --dry-run --fixtures tests/fixtures  # offline, made-up pages, fixture config
    python -m scrape_listings run --site nairobinow                  # a live run of one site (once switched on)

Takedown and kill switch are discovery's own commands on the same store:
    discovery takedown --url https://... --reason "..." --requested-by organiser
    discovery purge-source --source scrape:kenyabuzz --reason "..."
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime
from pathlib import Path

from discovery.cli import DEFAULT_OPTOUT, live_store
from discovery.db import database_url
from discovery.fetch import fixture_transport, urllib_transport
from discovery.optout import OptOutList
from discovery.store import Store

from .config import DEFAULT_CONFIG, load_sites
from .gate import config_gate
from .job import run_job


def _now(value: str | None, fixtures: Path | None) -> datetime:
    if value:
        return datetime.fromisoformat(value)
    if fixtures and (fixtures / "now.txt").exists():
        return datetime.fromisoformat((fixtures / "now.txt").read_text().strip())
    return datetime.now().astimezone()


def cmd_run(args) -> int:
    fixtures = Path(args.fixtures).resolve() if args.fixtures else None
    if fixtures:
        # Offline: made-up pages served from the folder, its own config (sites switched on for the test only),
        # its own opt-out list, an in-memory store. Nothing here can reach the network.
        config = Path(args.config) if args.config else fixtures / "sites.toml"
        transport = fixture_transport(fixtures)
        optout = OptOutList.load(fixtures / "optout.json")
        optout.path = None
        store = Store(args.db or ":memory:")
        sleep = lambda s: None  # noqa: E731 (fixture pages: the gap is counted, not waited)
    else:
        config = Path(args.config) if args.config else DEFAULT_CONFIG
        transport = urllib_transport
        optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
        store = None
        sleep = time.sleep
    sites = load_sites(config)
    if store is None:  # a site that is switched off or not permitted is asked nothing, so that needs no database
        asks = any(not config_gate(s, purged=set(), stopped=set(), optout=optout) for s in sites
                   if args.site in (None, "all", s.name, s.source_id))
        store = live_store(args, database_url(args.database_url), args.db, asks)
    if args.site and not any(args.site in (s.name, s.source_id) for s in sites):
        print(f"no site {args.site!r} in {config}", file=sys.stderr)
        return 2
    now = _now(args.now, fixtures)
    stopped: set[str] = set()
    human_only: set[str] = set()
    writer = None
    if store.db.is_pg:
        from dataclasses import replace

        from discovery.config import load_city
        from discovery.writer import LiveWriter

        from .job import source_for

        city = load_city("nairobi")
        writer = LiveWriter(store, replace(city, sources=[source_for(s) for s in sites]))
        writer.load_controls() if args.dry_run else writer.ensure_sources(now)
        writer.load_optouts(optout)
        stopped, human_only = writer.stopped(), writer.human_only()
    report = run_job(sites, store=store, transport=transport, optout=optout, now=now, dry_run=args.dry_run,
                     only=args.site, stopped=stopped, human_only=human_only, sleep=sleep, data_dir=fixtures)
    if writer is not None and not args.dry_run and report.pipeline is not None:
        sync = writer.sync(now, optout)
        store.db.commit()
        print(f"Live writer: {json.dumps({k: v for k, v in sync.as_dict().items() if v})}", file=sys.stderr)
    print(report.render())
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="scrape_listings", description="Nairobi listing sites job (all off as shipped)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="gate each site, read the ones that pass, clean and de-duplicate")
    r.add_argument("--site", help="one site by name or source id (kenyabuzz, nairobinow, myjiji)")
    r.add_argument("--dry-run", action="store_true", help="save nothing")
    r.add_argument("--fixtures", help="offline: serve made-up pages from this folder (uses its sites.toml)")
    r.add_argument("--config", help=f"sites file (default {DEFAULT_CONFIG})")
    r.add_argument("--db", help="a SQLite store of your own, on a machine without the shared database")
    r.add_argument("--database-url", help="Postgres store (or DISCOVERY_DATABASE_URL)")
    r.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
    r.add_argument("--now", help="ISO time to run as (tests and fixtures)")
    r.set_defaults(func=cmd_run)
    args = ap.parse_args(argv)
    return args.func(args)
