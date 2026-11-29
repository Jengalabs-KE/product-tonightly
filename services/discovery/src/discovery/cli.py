"""`discovery` command line.

    discovery run --source luma --city nairobi --dry-run          # live public feed, writes nothing
    discovery run --source all --city nairobi --dry-run --fixtures tests/fixtures
    discovery recheck --city nairobi --dry-run
    discovery takedown --domain example.co.ke --reason "organiser asked" --requested-by organiser
    discovery purge-source --source vendor:apify --reason "vendor data switched off"
    discovery queue
    discovery resolve --item evt_... --resolution approved --reviewer ops-1
    discovery sources --city nairobi
"""

from __future__ import annotations

import argparse
import json
import sys
import textwrap
from datetime import datetime
from pathlib import Path

from .config import CONFIG_DIR, PACKAGE_ROOT, load_city
from .fetch import PoliteFetcher, fixture_transport, urllib_transport
from .freshness import run_rechecks
from .optout import OptOutList
from .pipeline import RunReport, load_state, run, seed_history
from .store import Store

DEFAULT_DB = PACKAGE_ROOT / "var" / "discovery.db"
DEFAULT_OPTOUT = CONFIG_DIR / "optout.json"


def _now(args, tz) -> datetime:
    if getattr(args, "now", None):
        d = datetime.fromisoformat(args.now)
        return d.astimezone(tz) if d.tzinfo else d.replace(tzinfo=tz)
    return datetime.now(tz)


def _setup(args):
    """City, store, fetcher, opt-outs, data folder and known venues for live or fixture mode."""
    fixtures = Path(args.fixtures).resolve() if getattr(args, "fixtures", None) else None
    config_dir = fixtures / "config" if fixtures else (Path(args.config_dir) if getattr(args, "config_dir", None) else CONFIG_DIR)
    city = load_city(args.city, config_dir)
    now = _now(args, city.tz)
    if fixtures:
        optout = OptOutList.load(fixtures / "optout.json")
        optout.path = None  # never write into the fixtures
        transport = fixture_transport(fixtures)
        min_interval = 0.0
        db_path = args.db or ":memory:"
        data_dir = fixtures
        venues, checks = load_state(fixtures / "state.json")
    else:
        optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
        transport = urllib_transport
        min_interval = args.min_interval
        db_path = args.db or str(DEFAULT_DB)
        data_dir = PACKAGE_ROOT
        venues, checks = load_state(Path(args.state) if getattr(args, "state", None) else None)
    if getattr(args, "dry_run", False) and db_path != ":memory:" and not Path(db_path).exists():
        db_path = ":memory:"  # a dry run never creates a database
    store = Store(db_path)
    if fixtures:
        seed_history(store, checks, now)
    fetcher = PoliteFetcher(transport=transport, optout=optout, min_interval=min_interval,
                            sleep=(lambda s: None) if fixtures else __import__("time").sleep)
    return city, store, fetcher, optout, now, data_dir, venues


def cmd_run(args) -> int:
    city, store, fetcher, optout, now, data_dir, venues = _setup(args)
    report = run(
        city, args.source, store=store, fetcher=fetcher, optout=optout, now=now, data_dir=data_dir,
        dry_run=args.dry_run, link_check=not args.no_link_check, known_venues=venues,
    )
    print(report.to_json() if args.json else render(report, verbose=args.verbose))
    if args.verbose:
        for line in fetcher.log:
            print(f"  fetch: {line}")
    return 0 if report.rows or not report.errors else 1


def render(report: RunReport, verbose: bool = False) -> str:
    c = report.counts()
    mode = "DRY RUN, nothing saved" if report.dry_run else "saved"
    lines = [
        f"Discovery run: {report.city}, sources {', '.join(report.sources)} ({mode})",
        f"As of {report.now:%a %d %b %Y %H:%M %Z}. {report.raw_count} raw items -> {len(report.rows)} records, "
        f"{len(report.merges)} merged.",
        f"Would publish {c['publish']}, queue for a person {c['queue']}, reject or hold {c['reject']}."
        if report.dry_run else f"Published {c['publish']}, queued {c['queue']}, rejected or held {c['reject']}.",
        "",
    ]
    for decision, label in (("publish", "PUBLISH"), ("queue", "HUMAN CHECK"), ("reject", "REJECT / HOLD")):
        rows = [r for r in report.rows if r.decision == decision]
        if not rows:
            continue
        lines.append(f"{label} ({len(rows)})")
        for r in rows:
            spot = "  [5% spot check]" if r.spot_check else ""
            status = f" [{r.status}]" if r.status not in ("scheduled", "open") else ""
            lines.append(f"  {r.confidence:.2f}  {r.when:<16} {r.title[:52]:<52} @ {r.venue[:28]}{status}{spot}")
            lines.append(f"        {r.category}; from {', '.join(r.sources)}")
            for why in r.reasons:
                lines.append(textwrap.fill(why, width=100, initial_indent="        - ", subsequent_indent="          "))
            if verbose:
                parts = ", ".join(f"{k} {v:.2f}" for k, v in r.parts.items())
                pens = ", ".join(f"-{v:.2f} {k}" for k, v in r.penalties.items())
                lines.append(f"        score: {parts}{'; ' + pens if pens else ''}")
        lines.append("")
    if report.merges:
        lines.append(f"MERGED ({len(report.merges)})")
        for m in report.merges:
            lines.append(f"  {m['canonical_id']} <- {len(m['members'])} records: {'; '.join(m['reasons'])}")
        lines.append("")
    if report.new_venues:
        lines.append(f"VENUES NOT IN OUR DATABASE YET ({len(report.new_venues)}): " + ", ".join(report.new_venues))
        lines.append("")
    if report.dropped:
        lines.append(f"DROPPED BY OPT-OUT OR TAKEDOWN ({len(report.dropped)})")
        lines.extend(f"  {w}: {y}" for w, y in report.dropped)
        lines.append("")
    if report.errors:
        lines.append(f"SOURCE NOTES ({len(report.errors)})")
        lines.extend(textwrap.fill(e, width=110, initial_indent="  ", subsequent_indent="    ") for e in report.errors)
    return "\n".join(lines).rstrip() + "\n"


def cmd_recheck(args) -> int:
    city, store, fetcher, optout, now, _, _ = _setup(args)
    results = run_rechecks(store, fetcher, optout, now, dry_run=args.dry_run)
    if args.json:
        print(json.dumps([r.__dict__ for r in results], indent=2, default=str))
        return 0
    print(f"Re-check {city.id} as of {now:%a %d %b %H:%M} ({'dry run' if args.dry_run else 'saved'}): {len(results)} due")
    for r in results:
        print(f"  {r.action:<12} {r.title[:50]:<50} {r.before} -> {r.after}  {r.url or ''}")
    return 0


def cmd_takedown(args) -> int:
    city = load_city(args.city)
    now = _now(args, city.tz)
    store = Store(args.db or str(DEFAULT_DB))
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    res = store.takedown(
        optout, now, reason=args.reason, requested_by=args.requested_by, item_id=args.item, domain=args.domain,
        url=args.url, venue=args.venue, organiser=args.organiser,
    )
    print(f"Taken down {res.target_kind} {res.target}: {res.items_hidden} items and {res.sources_hidden} source links hidden "
          f"at {res.completed_at:%H:%M:%S}. Added to the opt-out list.")
    return 0


def cmd_purge(args) -> int:
    city = load_city(args.city)
    store = Store(args.db or str(DEFAULT_DB))
    res = store.purge_source(args.source, _now(args, city.tz), args.reason)
    print(f"Purged {res.target}: {res.sources_hidden} source links removed, {res.items_hidden} items had no other source and are hidden.")
    return 0


def cmd_queue(args) -> int:
    store = Store(args.db or str(DEFAULT_DB))
    rows = store.queue()
    print(f"{len(rows)} items waiting for a person")
    for r in rows:
        print(f"  p{r['priority']} due {r['due_by'][:16]}  {r['confidence']:.2f}  {r['kind']:<12} {r['title'][:50]}  ({r['item_id']})")
        for why in json.loads(r["reasons"]):
            print(f"        - {why}")
    return 0


def cmd_resolve(args) -> int:
    city = load_city(args.city)
    store = Store(args.db or str(DEFAULT_DB))
    store.resolve(args.item, args.resolution, args.reviewer, _now(args, city.tz), same_as=args.same_as)
    print(f"{args.item}: {args.resolution} by {args.reviewer}")
    return 0


def cmd_undo_merge(args) -> int:
    city = load_city(args.city)
    store = Store(args.db or str(DEFAULT_DB))
    ids = store.undo_merge(args.item, _now(args, city.tz), args.reviewer)
    print(f"Split {args.item} into {len(ids)} records, each sent to a person: {', '.join(ids)}")
    return 0


def cmd_sources(args) -> int:
    city = load_city(args.city, Path(args.fixtures) / "config" if args.fixtures else None)
    print(f"{city.name}: {len(city.sources)} sources")
    for s in city.sources:
        state = "on" if s.enabled else "off"
        print(f"  {s.id:<18} {s.adapter:<12} {s.source_type:<18} risk {s.risk_tier:<22} {state}, "
              f"{'onboarded' if s.onboarded else 'first 20 to a person'}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="discovery", description="Tonightly discovery pipeline")
    sub = p.add_subparsers(dest="cmd", required=True)

    def common(sp, fixtures=True):
        sp.add_argument("--city", default="nairobi")
        sp.add_argument("--db", help=f"SQLite store (default {DEFAULT_DB})")
        sp.add_argument("--now", help="pretend it is this time (ISO 8601), for tests and replays")
        if fixtures:
            sp.add_argument("--fixtures", help="run offline against saved fixtures in this folder")
            sp.add_argument("--config-dir", help="use cities/<city>.toml from this folder instead of config/")
            sp.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
            sp.add_argument("--state", help="JSON of known venues and source check counts to start from")
            sp.add_argument("--min-interval", type=float, default=5.0, help="seconds between requests to one host")

    r = sub.add_parser("run", help="collect, clean, score and decide")
    r.add_argument("--source", default="all", help="adapter name (luma, ical, rss, jsonld, vendor, poster, submissions), source id, or all")
    r.add_argument("--dry-run", action="store_true", help="print what would be published, queued or rejected; save nothing")
    r.add_argument("--no-link-check", action="store_true", help="skip fetching ticket and venue links")
    r.add_argument("--json", action="store_true")
    r.add_argument("-v", "--verbose", action="store_true", help="show score parts and every fetch")
    common(r)
    r.set_defaults(func=cmd_run)

    rc = sub.add_parser("recheck", help="re-check due items for cancelled, sold out, moved, closed")
    rc.add_argument("--dry-run", action="store_true")
    rc.add_argument("--json", action="store_true")
    common(rc)
    rc.set_defaults(func=cmd_recheck)

    t = sub.add_parser("takedown", help="hide an item or everything from a domain, URL, venue or organiser")
    g = t.add_mutually_exclusive_group(required=True)
    g.add_argument("--item")
    g.add_argument("--domain")
    g.add_argument("--url")
    g.add_argument("--venue")
    g.add_argument("--organiser")
    t.add_argument("--reason", required=True)
    t.add_argument("--requested-by", default="ops", help="role only: venue, organiser, creator, google, reviewer, legal, ops")
    t.add_argument("--optout")
    common(t, fixtures=False)
    t.set_defaults(func=cmd_takedown)

    pg = sub.add_parser("purge-source", help="kill switch: remove one source everywhere")
    pg.add_argument("--source", required=True)
    pg.add_argument("--reason", required=True)
    common(pg, fixtures=False)
    pg.set_defaults(func=cmd_purge)

    q = sub.add_parser("queue", help="list items waiting for a person")
    common(q, fixtures=False)
    q.set_defaults(func=cmd_queue)

    rs = sub.add_parser("resolve", help="record a person's decision on a queued item")
    rs.add_argument("--item", required=True)
    rs.add_argument("--resolution", required=True, choices=["approved", "edited", "merged", "rejected"])
    rs.add_argument("--reviewer", required=True, help="staff handle")
    rs.add_argument("--same-as", help="with --resolution merged: the item this one duplicates")
    common(rs, fixtures=False)
    rs.set_defaults(func=cmd_resolve)

    um = sub.add_parser("undo-merge", help="split a merged item back into its records")
    um.add_argument("--item", required=True)
    um.add_argument("--reviewer", required=True)
    common(um, fixtures=False)
    um.set_defaults(func=cmd_undo_merge)

    s = sub.add_parser("sources", help="list configured sources")
    s.add_argument("--city", default="nairobi")
    s.add_argument("--fixtures")
    s.set_defaults(func=cmd_sources)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
