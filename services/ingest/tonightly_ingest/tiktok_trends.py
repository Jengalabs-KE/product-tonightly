"""TikTok Creative Center trend counts for Nairobi places and events (pdttc).

    python -m tonightly_ingest.tiktok_trends run [--dry-run]
    python -m tonightly_ingest.tiktok_trends takedown --place <id> | --event <id> | --hashtag <tag> [--request <id>]
    python -m tonightly_ingest.tiktok_trends status

Today `run` makes no web request: TikTok's terms forbid automated collection and the trend list is
not on a public, logged-out page (TIKTOK_TRENDS.md, checked 8 Dec 2026). The verdict below is a
constant. No flag or environment variable overrides it; only tests inject another one.
"""

from __future__ import annotations

import argparse
import os
import sys
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from .tiktok_trends_client import (
    MAX_PAGES,
    Client,
    GaveUp,
    NoPublicRoute,
    Parser,
    Stop,
    Transport,
    no_public_route,
    urllib_transport,
)
from .tiktok_trends_match import MatchReport, Target, TrendRow, match_items, shape_rows

# The verdict from TIKTOK_TRENDS.md. Change only after a new check, in a reviewed commit.
TERMS_VERDICT = "forbidden"  # allowed | forbidden | not checked
PUBLIC_DATA = "no"  # yes | no | unknown
VERDICT_CHECKED = "2026-12-08"
VERDICT_WHY = (
    "TikTok's terms of service (section 5) bar 'automated scripts to collect information'; "
    "the Creative Center trends page shows no trend data without logging in or running its scripts."
)
# The page that was checked. Kenya, hashtags, last 7 days.
TREND_PAGES: tuple[str, ...] = (
    "https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en?countryCode=KE&period=7",
)
TZ = ZoneInfo("Africa/Nairobi")


@dataclass(frozen=True)
class Verdict:
    terms: str = TERMS_VERDICT
    public_data: str = PUBLIC_DATA

    def allows(self) -> bool:
        return self.terms == "allowed" and self.public_data == "yes"

    def refusal(self) -> str | None:
        if self.allows():
            return None
        return (f"terms and robots verdict '{self.terms}', public data '{self.public_data}' "
                f"(checked {VERDICT_CHECKED}): {VERDICT_WHY}")


@dataclass
class RunResult:
    code: int  # 0 done or stopped on purpose, 2 stopped by the site, 1 error
    message: str
    requests: int = 0
    written: int = 0
    rows: list[TrendRow] | None = None


def run_job(
    *,
    source,  # SourceState-like: .id and .refusal()
    verdict: Verdict,
    transport: Transport,
    parser: Parser = no_public_route,
    load_targets: Callable[[], Iterable[Target]],
    load_blocked_tags: Callable[[], Iterable[str]] = lambda: (),
    write: Callable[[list[TrendRow]], int],
    pages: Sequence[str] = TREND_PAGES,
    dry_run: bool = False,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    sleep: Callable[[float], None] | None = None,
    log: Callable[[str], None] = print,
) -> RunResult:
    """One run. Every "no" is checked before the first request, robots.txt included."""
    reasons = [r for r in (verdict.refusal(), source.refusal()) if r]
    if reasons:
        msg = "No request made, nothing written: " + "; ".join(reasons) + "."
        log(msg)
        return RunResult(0, msg)

    client = Client(transport, sleep=sleep) if sleep else Client(transport)
    fetched: list[tuple[str, datetime, list[Mapping[str, object]]]] = []
    try:
        for url in list(pages)[:MAX_PAGES]:
            page = client.page(url)
            fetched.append((url, now(), parser(page)))
    except NoPublicRoute as e:
        msg = f"Stopped after {client.requests} request(s), nothing written: no public route ({e})."
        log(msg)
        return RunResult(0, msg, requests=client.requests)
    except Stop as e:
        msg = f"Stopped by the site after {client.requests} request(s), nothing written: {e}."
        log(msg)
        return RunResult(2, msg, requests=client.requests)
    except GaveUp as e:
        msg = f"Gave up after {client.requests} request(s), nothing written: {e}. Next scheduled run tries again."
        log(msg)
        return RunResult(1, msg, requests=client.requests)

    targets = list(load_targets())
    blocked = set(load_blocked_tags())
    report = MatchReport()
    best: dict[tuple[str, str, str], TrendRow] = {}
    for url, at, raw in fetched:
        matched = match_items(raw, targets, at, report, blocked_tags=blocked)
        for row in shape_rows(matched, day=at.astimezone(TZ).date(), page_url=url, source_id=source.id,
                              fetched_at=at):
            k = (row.kind, row.item_id, row.hashtag)
            if k not in best or row.posts > best[k].posts:
                best[k] = row
    rows = list(best.values())
    log(f"Matched: {report.summary()}.")  # counts only, never a hashtag
    if dry_run:
        msg = f"Dry run: {len(rows)} row(s) would be written; nothing written."
        log(msg)
        return RunResult(0, msg, requests=client.requests, rows=rows)
    try:
        n = write(rows)
    except Exception as e:  # a source switched off mid-run: 55000 from the database
        if getattr(e, "sqlstate", None) == "55000":
            msg = "The source was switched off during the run; nothing written."
            log(msg)
            return RunResult(0, msg, requests=client.requests)
        raise
    msg = f"Wrote {n} row(s) from {client.requests} request(s)."
    log(msg)
    return RunResult(0, msg, requests=client.requests, written=n)


def _cmd_run(args: argparse.Namespace) -> int:
    from . import tiktok_trends_db as db

    conn = db.connect(os.environ.get("DATABASE_URL", ""))
    try:
        src = db.ensure_source(conn)
        res = run_job(
            source=src,
            verdict=Verdict(),
            transport=urllib_transport,
            load_targets=lambda: db.load_targets(conn),
            load_blocked_tags=lambda: db.blocked_hashtags(conn),
            write=lambda rows: db.write_rows(conn, rows),
            dry_run=args.dry_run,
        )
        return res.code
    finally:
        conn.close()


def _cmd_takedown(args: argparse.Namespace) -> int:
    from . import tiktok_trends_db as db

    kind, value = (("place", args.place) if args.place else ("event", args.event) if args.event
                   else ("hashtag", args.hashtag))
    conn = db.connect(os.environ.get("DATABASE_URL", ""))
    try:
        res = db.takedown(conn, kind, value, args.request)
    finally:
        conn.close()
    print(f"Takedown {kind}: {res.get('deleted', 0)} row(s) deleted; opt-out recorded, never added again.")
    return 0


def _cmd_status(args: argparse.Namespace) -> int:
    from . import tiktok_trends_db as db

    v = Verdict()
    print(f"Verdict: terms and robots '{v.terms}', public data '{v.public_data}' (checked {VERDICT_CHECKED}).")
    print("Fetching allowed by verdict: " + ("yes" if v.allows() else "no"))
    conn = db.connect(os.environ.get("DATABASE_URL", ""))
    try:
        st = db.status(conn)
    finally:
        conn.close()
    src = st["source"]
    print(f"Source {src.key}: paused={src.paused} opted_out={src.opted_out} market_on={src.market_on}")
    print(f"Rows: {st['rows']}, newest fetch: {db.fmt_time(st['newest'])}, opt-outs: {st['optouts']}")
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m tonightly_ingest.tiktok_trends",
                                 description="TikTok Creative Center trend counts (off; see TIKTOK_TRENDS.md).")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="fetch trend counts (makes no request while the verdict forbids it)")
    r.add_argument("--dry-run", action="store_true", help="fetch and match, write nothing")
    t = sub.add_parser("takedown", help="delete rows and record an opt-out")
    g = t.add_mutually_exclusive_group(required=True)
    g.add_argument("--place")
    g.add_argument("--event")
    g.add_argument("--hashtag")
    t.add_argument("--request", help="takedown_requests id to link")
    sub.add_parser("status", help="verdict, source switch and row counts; no web request")
    args = ap.parse_args(argv)
    return {"run": _cmd_run, "takedown": _cmd_takedown, "status": _cmd_status}[args.cmd](args)


if __name__ == "__main__":
    sys.exit(main())
