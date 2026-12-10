"""`discovery trends ...`: the Instagram trends job (P2, decision 46).

    discovery trends run [--dry-run]                 one slow run (cron: hourly, deploy/trends-cron.sh)
    discovery trends status                          switches, today's requests, rows, last run
    discovery trends resume --reviewer <id>          clear a halt, after a person checked the account
    discovery trends kill [--off]                    make (or remove) the kill file
    discovery trends takedown --hashtag X | --handle X | --venue X --reason ...

No command here logs in, asks for a password or writes the Instagram session.
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from ..config import PACKAGE_ROOT
from ..db import connect_postgres, database_url
from ..optout import OptOutList


def _paths(args):
    from .config import load_trends
    from .state import StateDir

    cfg = load_trends(args.city, Path(args.config_dir) if args.config_dir else None)
    state = StateDir(Path(args.state_dir) if args.state_dir else PACKAGE_ROOT / "var" / "trends" / args.city)
    return cfg, state


def _store(args):
    from ..cli import DEFAULT_DB
    from ..store import Store

    url = database_url(args.database_url)
    return Store(conn=connect_postgres(url)) if url else Store(args.db or str(DEFAULT_DB))


def _optout(args) -> OptOutList:
    from ..cli import DEFAULT_OPTOUT

    return OptOutList.load(args.optout or DEFAULT_OPTOUT)


def cmd_run(args) -> int:
    from .job import TrendsJob

    cfg, state = _paths(args)
    for n in cfg.notes:
        print(f"config: {n}", file=sys.stderr)
    if args.dry_run:
        from ..store import Store

        store = Store(":memory:")   # a dry run writes nothing and opens no database
    else:
        store = _store(args)
    optout = _optout(args)
    if not args.dry_run:
        store.load_optouts_into(optout)
    job = TrendsJob(cfg, store, state, optout)
    res = job.run(dry_run=args.dry_run)
    print(res.message)
    for line in res.plan:
        print(f"  would read {line}")
    for line in res.read:
        print(f"  read {line}")
    for line in res.skipped:
        print(f"  skipped {line}")
    if not args.dry_run:
        print(f"Requests this run: {res.requests}.")
    return res.code


def cmd_status(args) -> int:
    from .job import status

    cfg, state = _paths(args)
    print(json.dumps(status(cfg, _store(args), state, datetime.now(timezone.utc)), indent=2, default=str))
    return 0


def cmd_resume(args) -> int:
    from .job import resolve_alert

    cfg, state = _paths(args)
    now = datetime.now(timezone.utc)
    rec = state.clear_halt(args.reviewer, now)
    if rec is None:
        print("No halt to clear.")
        return 0
    try:
        resolve_alert(_store(args), cfg, now)
    except Exception:  # noqa: BLE001 (the halt is cleared; the alert row can be closed in the console)
        print("The halt is cleared; the alert row could not be closed (no database?).", file=sys.stderr)
    print(f"Halt cleared by {args.reviewer} (it was: {rec.get('kind', 'challenge')} at {rec.get('at', '?')}). "
          "The next scheduled run reads again.")
    return 0


def cmd_kill(args) -> int:
    _, state = _paths(args)
    state.set_kill(not args.off, datetime.now(timezone.utc), by=args.by)
    print("Kill file removed: the job may run again." if args.off else
          f"Kill file made at {state.kill_path}: the job makes no request until it is removed (`discovery trends kill --off`).")
    return 0


def cmd_takedown(args) -> int:
    from .job import takedown

    cfg, _ = _paths(args)
    store = _store(args)
    res = takedown(cfg, store, _optout(args), datetime.now(timezone.utc), reason=args.reason,
                   requested_by=args.requested_by, hashtag=args.hashtag, handle=args.handle, venue=args.venue)
    print(f"Taken down {res.target_kind} {res.target}: {res.rows_deleted} stored rows deleted; on the opt-out list, "
          "never read again.")
    return 0


def add_parser(sub) -> None:
    t = sub.add_parser("trends", help="the Instagram trends job (counts only, own session, decision 46)")
    tsub = t.add_subparsers(dest="trends_cmd", required=True)

    def common(sp):
        sp.add_argument("--city", default="nairobi")
        sp.add_argument("--config-dir", help="use <city>.toml from this folder instead of config/trends/")
        sp.add_argument("--state-dir", help="the job's state folder (default var/trends/<city>/)")
        sp.add_argument("--db", help="SQLite store (default var/discovery.db)")
        sp.add_argument("--database-url", help="the real database (default: DISCOVERY_DATABASE_URL)")
        sp.add_argument("--optout", help="opt-out list (default config/optout.json)")

    r = tsub.add_parser("run", help="one slow run; stops at its budget, the daily cap or the first challenge")
    r.add_argument("--dry-run", action="store_true", help="read the config and say what would be read; no request")
    common(r)
    r.set_defaults(func=cmd_run)
    s = tsub.add_parser("status", help="switches, today's requests, stored rows, last run")
    common(s)
    s.set_defaults(func=cmd_status)
    rs = tsub.add_parser("resume", help="clear a halt after a person checked the account")
    rs.add_argument("--reviewer", required=True, help="who checked (staff handle)")
    common(rs)
    rs.set_defaults(func=cmd_resume)
    k = tsub.add_parser("kill", help="make the kill file (no request until removed); --off removes it")
    k.add_argument("--off", action="store_true")
    k.add_argument("--by", default="ops")
    common(k)
    k.set_defaults(func=cmd_kill)
    td = tsub.add_parser("takedown", help="delete a hashtag's, handle's or venue's counts now and never read it again")
    g = td.add_mutually_exclusive_group(required=True)
    g.add_argument("--hashtag")
    g.add_argument("--handle")
    g.add_argument("--venue", help="the venue's id or name in the trends config")
    td.add_argument("--reason", required=True)
    td.add_argument("--requested-by", default="ops", help="role only: venue, creator, legal, ops")
    common(td)
    td.set_defaults(func=cmd_takedown)
