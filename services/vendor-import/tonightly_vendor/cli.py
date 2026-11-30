"""Command line: `python -m tonightly_vendor <command>` (bin/run.sh <command> runs it in Docker)."""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date
from pathlib import Path

from . import drill, formats, importer, purge, refresh, review, sample, switches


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


def cmd_source(args) -> int:
    if args.action == "status":
        _print(switches.status(_url(args), args.source))
    elif args.action == "off":
        _print(switches.off(_url(args), args.source))
    else:
        _print(switches.on(_url(args), args.source, args.founder_decided or "", reopen_purged=args.reopen_purged))
    return 0


def cmd_text(args) -> int:
    if args.apply_plan:
        _print(switches.apply_plan(_url(args), date.fromisoformat(args.today) if args.today else None))
        return 0
    if not args.market or args.state not in ("on", "off"):
        raise SystemExit("Usage: text-switch KE on|off, or text-switch --apply-plan")
    _print(switches.text_switch(_url(args), args.market, args.state == "on"))
    return 0


def cmd_purge(args) -> int:
    out = purge.purge(_url(args), args.source, args.confirm or "", args.takedown)
    _print(out)
    return 0 if out["verify"]["passed"] else 4


def cmd_excerpt(args) -> int:
    if args.action == "list":
        if not args.place:
            raise SystemExit("Name the place: excerpt-takedown list --place <place id>.")
        _print({"excerpts": purge.list_excerpts(_url(args), args.place)})
        return 0
    if not args.id:
        raise SystemExit("Name the excerpt: excerpt-takedown remove <excerpt id> [--takedown <request id>].")
    _print(purge.takedown_excerpt(_url(args), args.id, args.takedown))
    return 0


def cmd_drill(args) -> int:
    out = drill.run(_url(args), Path(args.file), market=args.market, source_key=args.source, on_a_copy=args.on_a_copy)
    _print(out)
    return 0 if out["passed"] else 4


def cmd_sample(args) -> int:
    _print(sample.write(Path(args.fixtures), Path(args.out)))
    return 0


def cmd_seed(args) -> int:
    _print({"open_places_loaded": sample.seed_open_places(_url(args), Path(args.file))})
    return 0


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

    p = sub.add_parser("source", help="vendor data: status, off (stops reads and writes at once), on (founder only)")
    p.add_argument("action", choices=["status", "off", "on"])
    p.add_argument("--source", default="vendor.apify")
    p.add_argument("--founder-decided", help="on only: the founder's decision, with its date and reason")
    p.add_argument("--reopen-purged", action="store_true", help="on only: switch a purged source back on (founder only)")
    p.set_defaults(fn=cmd_source)

    p = sub.add_parser("text-switch", help="vendor review text per market: KE on|off, or --apply-plan")
    p.add_argument("market", nargs="?")
    p.add_argument("state", nargs="?", choices=["on", "off"])
    p.add_argument("--apply-plan", action="store_true", help="apply the dated steps in vendor_review_text.plan")
    p.add_argument("--today", help="YYYY-MM-DD (for tests and catch-up)")
    p.set_defaults(fn=cmd_text)

    p = sub.add_parser("purge", help="remove every row from a source, then prove it (cannot be undone)")
    p.add_argument("--source", default="vendor.apify")
    p.add_argument("--confirm", help="repeat the source key")
    p.add_argument("--takedown", help="the takedown request ID this purge answers, if any")
    p.set_defaults(fn=cmd_purge)

    p = sub.add_parser("excerpt-takedown", help="one review excerpt: list a place's, or remove one for good (24-hour notices)")
    p.add_argument("action", choices=["list", "remove"])
    p.add_argument("id", nargs="?", help="remove: the excerpt's ID (from list)")
    p.add_argument("--place", help="list: the place ID")
    p.add_argument("--takedown", help="remove: the takedown request ID this answers, if any")
    p.set_defaults(fn=cmd_excerpt)

    p = sub.add_parser("drill", help="the purge drill on a copy: import, text switch off, purge, verify")
    p.add_argument("file")
    p.add_argument("--market", default="KE")
    p.add_argument("--source", default="vendor.apify")
    p.add_argument("--on-a-copy", action="store_true")
    p.set_defaults(fn=cmd_drill)

    p = sub.add_parser("sample", help="write the made-up sample files from the fixtures' places.json")
    p.add_argument("--fixtures", required=True, help="places.json from `pnpm --filter @tonightly/fixtures seed`")
    p.add_argument("--out", default="samples")
    p.set_defaults(fn=cmd_sample)

    p = sub.add_parser("seed-open-places", help="test databases only: load the fixture venues as open data")
    p.add_argument("file", nargs="?", default="samples/fixture-open-places.json")
    p.set_defaults(fn=cmd_seed)
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build().parse_args(argv)
    return args.fn(args)
