"""Command line: `python -m tonightly_vendor <command>` (bin/run.sh <command> runs it in Docker)."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from . import formats, importer, refresh, review


def _url(args) -> str:
    return args.database_url or os.environ.get("DATABASE_URL", "")


def _print(report: dict) -> None:
    json.dump(report, sys.stdout, indent=2, ensure_ascii=False, default=str)
    sys.stdout.write("\n")


def cmd_import(args) -> int:
    rep = importer.run(
        _url(args),
        Path(args.file),
        args.format,
        city=None if args.city == "all" else args.city,
        market=args.market,
        dry_run=args.dry_run,
        source_key=args.source,
    )
    _print(rep.as_dict())
    return 0 if rep.state == "done" else 3


def cmd_refresh(args) -> int:
    rep = refresh.run(_url(args), Path(args.file), args.format, source_key=args.source, dry_run=args.dry_run)
    _print(rep.as_dict())
    return 0 if rep.state == "done" else 3


def cmd_holds(args) -> int:
    if args.action == "list":
        _print({"open_holds": review.list_holds(_url(args), args.source)})
        return 0
    if not args.id:
        raise SystemExit("Name the hold: holds accept <id> or holds reject <id>.")
    _print(review.settle_hold(_url(args), args.id, accept=args.action == "accept", by=args.by))
    return 0


def cmd_decisions(args) -> int:
    rep = review.apply_decisions(_url(args), args.source, args.market)
    _print(rep.as_dict())
    return 0 if rep.state == "done" else 3


def build() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="vendor-import", description=__doc__)
    ap.add_argument("--database-url", help="defaults to $DATABASE_URL")
    sub = ap.add_subparsers(dest="command", required=True)

    p = sub.add_parser("import", help="import a delivered vendor file (places, or reviews with a reviews format)")
    p.add_argument("file")
    p.add_argument("--format", default="apify-google-maps", choices=sorted(formats.PLUGINS))
    p.add_argument("--city", default="nairobi", help="keep places inside this city's box; 'all' keeps every place")
    p.add_argument("--market", default="KE", help="country for records that do not name one (ISO code)")
    p.add_argument("--source", help="source key (default: the plug-in's, e.g. vendor.apify)")
    p.add_argument("--dry-run", action="store_true", help="do everything, report, keep nothing")
    p.set_defaults(fn=cmd_import)

    p = sub.add_parser("refresh", help="monthly refresh of ratings and counts; big jumps are held for a person")
    p.add_argument("file")
    p.add_argument("--format", default="apify-google-maps", choices=sorted(formats.PLUGINS))
    p.add_argument("--source", help="source key (default: the plug-in's)")
    p.add_argument("--dry-run", action="store_true")
    p.set_defaults(fn=cmd_refresh)

    p = sub.add_parser("holds", help="held rating jumps: list, accept or reject")
    p.add_argument("action", choices=["list", "accept", "reject"])
    p.add_argument("id", nargs="?")
    p.add_argument("--source", default="vendor.apify")
    p.add_argument("--by", help="the staff member's user ID, for the record")
    p.set_defaults(fn=cmd_holds)

    p = sub.add_parser("apply-decisions", help="do what a person decided in the queue for vendor matches")
    p.add_argument("--source", default="vendor.apify")
    p.add_argument("--market", default="KE")
    p.set_defaults(fn=cmd_decisions)
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build().parse_args(argv)
    return args.fn(args)
