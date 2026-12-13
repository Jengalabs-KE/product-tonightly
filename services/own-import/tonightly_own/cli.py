"""own-import: the command line (plan/20 section 4). Reads delivered files only; never fetches."""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

from . import delivery as dlv

HERE = Path(__file__).resolve().parents[1]


def _print(obj) -> None:
    print(json.dumps(obj, indent=2, default=str, ensure_ascii=False))


def _url() -> str:
    return os.environ.get("DATABASE_URL", "")


def build() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="own-import", description=__doc__)
    sub = ap.add_subparsers(dest="cmd", required=True)

    src = sub.add_parser("source", help="add, list, switch on or off an own source")
    ss = src.add_subparsers(dest="action", required=True)
    a = ss.add_parser("add")
    a.add_argument("key")
    a.add_argument("--platform", required=True)
    a.add_argument("--kinds", required=True, help="comma list: places,reviews,events,trends")
    a.add_argument("--credit", required=True, help='label shown to users, naming the platform, e.g. "Instagram"')
    a.add_argument("--name")
    ss.add_parser("status")
    on = ss.add_parser("on")
    on.add_argument("key")
    on.add_argument("--decided", required=True, help="the founder's reason, 10+ characters")
    on.add_argument("--by", required=True, help="the founder's staff user id")
    on.add_argument("--reopen-purged", action="store_true")
    off = ss.add_parser("off")
    off.add_argument("key")
    off.add_argument("--by")
    off.add_argument("--decided")

    mk = sub.add_parser("market", help="switch an own source on or off in one market (founder only)")
    mk.add_argument("key")
    mk.add_argument("where", help="KE or city:nairobi")
    mk.add_argument("state", choices=["on", "off"])
    mk.add_argument("--decided", required=True)
    mk.add_argument("--by", required=True)

    im = sub.add_parser("import", help="import one delivered folder (manifest.json + data.jsonl)")
    im.add_argument("folder", type=Path)
    im.add_argument("--dry-run", action="store_true")

    ck = sub.add_parser("check", help="check a delivery folder without a database (allow-list, manifest, counts)")
    ck.add_argument("folder", type=Path)

    hd = sub.add_parser("holds", help="rating jumps held for a person")
    hs = hd.add_subparsers(dest="action", required=True)
    hs.add_parser("list")
    for name in ("accept", "reject"):
        h = hs.add_parser(name)
        h.add_argument("id")
        h.add_argument("--by", required=True)

    pg = sub.add_parser("purge", help="remove everything from one own source (founder only; cannot be undone)")
    pg.add_argument("--confirm", required=True, metavar="KEY")
    pg.add_argument("--by", required=True)
    pg.add_argument("--decided", required=True)
    pg.add_argument("--takedown")
    pg.add_argument("--block-platform", action="store_true", help="a platform's notice: block every own source for it")

    td = sub.add_parser("takedown", help="take one item down and block it from coming back")
    ts = td.add_subparsers(dest="action", required=True)
    ti = ts.add_parser("item")
    ti.add_argument("--source", required=True)
    g = ti.add_mutually_exclusive_group(required=True)
    g.add_argument("--place")
    g.add_argument("--event")
    g.add_argument("--event-item", help="a discovery item ID (evt_own_...), e.g. an event still waiting for a person")
    g.add_argument("--trend")
    g.add_argument("--excerpt")
    ti.add_argument("--takedown")
    ti.add_argument("--by", required=True)

    dr = sub.add_parser("drill", help="the takedown drill (plan/20 section 7.4), on a copy of the database only")
    dr.add_argument("folder", type=Path)
    dr.add_argument("--on-a-copy", action="store_true", required=True)
    dr.add_argument("--by", required=True)
    return ap


def main(argv: list[str] | None = None) -> int:
    args = build().parse_args(argv)
    try:
        return _run(args)
    except dlv.Refused as e:
        print(f"Refused, nothing kept ({e.code}): {e}", file=sys.stderr)
        return 2


def _run(args) -> int:
    if args.cmd == "check":
        d = dlv.read(args.folder)
        _print(
            {
                "records": d.records,
                "kept": d.batch.size(),
                "skipped": dict(d.skipped),
                "errors": d.errors[:20],
                "sha256": d.sha256,
            }
        )
        return 0
    # Database commands load the driver only when needed.
    from . import ops

    if args.cmd == "source":
        if args.action == "add":
            _print(
                ops.add(
                    _url(),
                    args.key,
                    args.platform,
                    [k.strip() for k in args.kinds.split(",") if k.strip()],
                    args.credit,
                    args.name,
                )
            )
        elif args.action == "status":
            _print(ops.status(_url()))
        elif args.action == "on":
            _print(ops.switch_on(_url(), args.key, args.by, args.decided, reopen_purged=args.reopen_purged))
        else:
            _print(ops.switch_off(_url(), args.key, args.by, args.decided))
    elif args.cmd == "market":
        _print(ops.market(_url(), args.key, args.where, args.state == "on", args.by, args.decided))
    elif args.cmd == "import":
        from . import importer
        from .pgstore import PgStore

        store = PgStore(_url())
        try:
            rep = importer.run(store, args.folder, dry_run=args.dry_run)
        finally:
            store.close()
        _print(rep.as_dict())
        return 0 if rep.state == "done" else 1
    elif args.cmd == "holds":
        if args.action == "list":
            _print(ops.holds(_url()))
        else:
            _print(ops.decide_hold(_url(), args.id, args.action == "accept", args.by))
    elif args.cmd == "purge":
        _print(
            ops.purge(
                _url(),
                args.confirm,
                args.confirm,
                args.by,
                args.decided,
                args.takedown,
                args.block_platform,
                HERE / "inbox",
            )
        )
    elif args.cmd == "takedown":
        kind, target = next(
            (k, getattr(args, k)) for k in ("place", "event", "event_item", "trend", "excerpt") if getattr(args, k)
        )
        _print(ops.takedown(_url(), args.source, kind, target, args.by, args.takedown))
    elif args.cmd == "drill":
        from . import drill

        _print(drill.run(_url(), args.folder, args.by))
    return 0
