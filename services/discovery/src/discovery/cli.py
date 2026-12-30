"""`discovery` command line.

    discovery run --source luma --city nairobi --dry-run          # live public feed, writes nothing
    discovery run --source all --city nairobi --dry-run --fixtures tests/fixtures
    discovery recheck --city nairobi --dry-run
    discovery takedown --domain example.co.ke --reason "organiser asked" --requested-by organiser
    discovery purge-source --source vendor:apify --reason "vendor data switched off"
    discovery queue
    discovery resolve --item evt_... --resolution approved --reviewer ops-1
    discovery sources --city nairobi
    discovery charts --city nairobi             # music charts, daily (both sources off; README "Music charts")
    discovery events-coverage --city nairobi   # live events in the next 14 days, by area and source (counts only)
    discovery seed-probe --sites-file ../../ops/sources/event-feeds.csv --out var/seed-proposals.json   # proposals only, enables nothing

With a Postgres database (DISCOVERY_DATABASE_URL or --database-url) the same commands work on the
real discovery store, and the live writer updates listings and the console's queue after each one.
The schedule (cron, every 15 minutes) calls:

    discovery tick --city nairobi        # the night window's crawl, re-checks, writer, alerts, report
    discovery night --city nairobi       # run every source that is due now, whatever the time
    discovery report --nights 7          # the last 7 night reports and their totals
    discovery health                     # exit 1 when the schedule stopped or a critical alert is open
    discovery alerts                     # open alerts
    discovery ig-hashtags --city nairobi # once a day: Instagram hashtag counts (off until Meta verifies the app)
"""

from __future__ import annotations

import argparse
import itertools
import json
import os
import sys
import textwrap
from datetime import datetime, timezone
from pathlib import Path

from .config import CONFIG_DIR, PACKAGE_ROOT, load_city
from .extract import provider_from_env
from .fetch import PoliteFetcher, fixture_transport, urllib_transport
from .clearance import venue_gate
from .freshness import run_rechecks
from .optout import OptOutList
from .pipeline import RunReport, load_state, run, seed_history
from .db import connect_postgres, database_url
from .sites import check_permissions
from .store import Store

DEFAULT_DB = PACKAGE_ROOT / "var" / "discovery.db"
DEFAULT_OPTOUT = CONFIG_DIR / "optout.json"
DEFAULT_PROPOSAL = PACKAGE_ROOT / "var" / "seed-proposals.json"


def _now(args, tz) -> datetime:
    if getattr(args, "now", None):
        d = datetime.fromisoformat(args.now)
        return d.astimezone(tz) if d.tzinfo else d.replace(tzinfo=tz)
    return datetime.now(tz)


def live_store(args, url: str | None, db_path: str | None, asks: bool = True) -> Store:
    """The database of a run that asks real pages. The hourly limit per page, the resting sites and the opt-outs
    live in it, so a run with none to share refuses to start: it could ask for a page the schedule has just read.
    `--db FILE` names a file on purpose (a machine without the shared database): the limit then holds for every
    run on that file, and for no other. `asks=False`: the job knows already that it will ask for nothing (every site
    switched off), so a dry run may say why without a database."""
    if url:
        return Store(conn=connect_postgres(url))
    if not asks and getattr(args, "dry_run", False) and not (db_path and Path(db_path).exists()):
        return Store(":memory:")
    if not db_path:
        raise SystemExit("not started: this command reads real pages, and the limit of one read an hour per page is kept "
                         "in the database. Set DISCOVERY_DATABASE_URL (or pass --database-url where the command has it), "
                         "or name a file of your own with --db where nothing else reads pages.")
    if getattr(args, "dry_run", False) and not Path(db_path).exists():
        raise SystemExit(f"not started: {db_path} does not exist, a dry run creates no database, and without one the limit "
                         "of one read an hour per page can not be kept.")
    print(f"The limit of one read an hour per page is kept in {db_path} only: not for a machine where the schedule runs.",
          file=sys.stderr)
    return Store(db_path)


def _setup(args):
    """City, store, fetcher, opt-outs, data folder and known venues for live or fixture mode."""
    fixtures = Path(args.fixtures).resolve() if getattr(args, "fixtures", None) else None
    config_dir = fixtures / "config" if fixtures else (Path(args.config_dir) if getattr(args, "config_dir", None) else CONFIG_DIR)
    city = load_city(args.city, config_dir)
    check_permissions(city)  # a ticket site or Luma switched on with no recorded yes is refused (plan/18 2c)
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
        db_path = args.db
        data_dir = PACKAGE_ROOT
        venues, checks = load_state(Path(args.state) if getattr(args, "state", None) else None)
    if fixtures:
        if getattr(args, "dry_run", False) and db_path != ":memory:" and not Path(db_path).exists():
            db_path = ":memory:"  # a dry run never creates a database
        store = Store(db_path)
    else:
        store = live_store(args, database_url(getattr(args, "database_url", None)), db_path)
    if fixtures:
        seed_history(store, checks, now)
    fetcher = PoliteFetcher(transport=transport, optout=optout, min_interval=min_interval,
                            sleep=(lambda s: None) if fixtures else __import__("time").sleep,
                            held_hosts=city.held_hosts(data_dir))
    if not fixtures:  # a run by hand keeps the same limit, rests and opt-outs as the schedule
        store.join(fetcher)
    return city, store, fetcher, optout, now, data_dir, venues


def _writer(store, city):
    """The live writer, when the store is the real database."""
    if not store.db.is_pg:
        return None
    from .writer import LiveWriter

    return LiveWriter(store, city)


def cmd_run(args) -> int:
    city, store, fetcher, optout, now, data_dir, venues = _setup(args)
    writer = _writer(store, city)
    extra = {}
    if writer is not None:
        writer.ensure_sources(now) if not args.dry_run else writer.load_controls()
        writer.load_optouts(optout)
        extra = {"stopped": writer.stopped(), "human_only": writer.human_only()}
        venues = venues + writer.known_venues()
    report = run(
        city, args.source, store=store, fetcher=fetcher, optout=optout, now=now, data_dir=data_dir,
        dry_run=args.dry_run, link_check=not args.no_link_check, known_venues=venues, **extra,
    )
    if writer is not None and not args.dry_run:
        sync = writer.sync(now, optout)
        store.db.commit()
        print(f"Live writer: {json.dumps({k: v for k, v in sync.as_dict().items() if v})}", file=sys.stderr)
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
    if report.not_cleared:
        lines.append(f"VENUE PAGES NOT CLEARED, NOT READ ({len(report.not_cleared)})")
        lines.extend(textwrap.fill(f"{u}: {w}", width=110, initial_indent="  ", subsequent_indent="    ")
                     for _, u, w in report.not_cleared)
        lines.append("")
    if report.errors:
        lines.append(f"SOURCE NOTES ({len(report.errors)})")
        lines.extend(textwrap.fill(e, width=110, initial_indent="  ", subsequent_indent="    ") for e in report.errors)
    return "\n".join(lines).rstrip() + "\n"


def cmd_recheck(args) -> int:
    city, store, fetcher, optout, now, data_dir, _ = _setup(args)
    loader = _writer(store, city)
    loader.load_optouts(optout) if loader is not None else store.load_optouts_into(optout)
    results = run_rechecks(store, fetcher, optout, now, dry_run=args.dry_run, gate=venue_gate(city, data_dir))
    writer = _writer(store, city)
    if writer is not None and not args.dry_run:
        writer.load_controls()
        writer.sync(now, optout)
        store.db.commit()
    if args.json:
        print(json.dumps([r.__dict__ for r in results], indent=2, default=str))
        return 0
    print(f"Re-check {city.id} as of {now:%a %d %b %H:%M} ({'dry run' if args.dry_run else 'saved'}): {len(results)} due")
    for r in results:
        print(f"  {r.action:<12} {r.title[:50]:<50} {r.before} -> {r.after}  {r.url or ''}")
    return 0


def _store(args) -> Store:
    url = database_url(getattr(args, "database_url", None))
    return Store(conn=connect_postgres(url)) if url else Store(args.db or str(DEFAULT_DB))


def _after(store, city, now, optout=None) -> None:
    writer = _writer(store, city)
    if writer is not None:
        writer.load_controls()
        writer.sync(now, optout)
        store.db.commit()


def cmd_takedown(args) -> int:
    city = load_city(args.city)
    now = _now(args, city.tz)
    store = _store(args)
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    res = store.takedown(
        optout, now, reason=args.reason, requested_by=args.requested_by, item_id=args.item, domain=args.domain,
        url=args.url, venue=args.venue, organiser=args.organiser,
    )
    _after(store, city, now, optout)
    trend_rows = 0
    note = ""
    if args.organiser:
        note = (" Luma events hold no organiser name, so stored Luma events could not be matched and may still show."
                " Take each one down now with --url (its Luma link) or --item. The next Luma run drops this"
                " organiser's events and takes down stored ones that are still in the feed.")
    if args.url:
        from .trends.job import record_instagram_takedown

        if record_instagram_takedown(store, optout, args.url, now, args.reason) == "none":
            note = " That Instagram URL matched no trends target (a post, reel or other page): no trend rows touched."
    if args.venue or args.url or args.domain:
        # The trends job's counts for that venue, URL or domain go too (its opt-out list is this same list).
        from .trends.config import TRENDS_CONFIG_DIR, load_trends
        from .trends.job import forget_by_url, forget_venue_by_name

        if (TRENDS_CONFIG_DIR / f"{args.city}.toml").exists():
            tcfg = load_trends(args.city)
            if args.venue:
                trend_rows += forget_venue_by_name(tcfg, store, args.venue)
            trend_rows += forget_by_url(tcfg, store, url=args.url, domain=args.domain)
    print(f"Taken down {res.target_kind} {res.target}: {res.items_hidden} items and {res.sources_hidden} source links hidden "
          f"at {res.completed_at:%H:%M:%S}. Added to the opt-out list."
          + (f" {trend_rows} trend rows deleted." if trend_rows else "") + note)
    return 0


def cmd_purge(args) -> int:
    city = load_city(args.city)
    store = _store(args)
    res = store.purge_source(args.source, _now(args, city.tz), args.reason)
    from .charts import ChartStore, load_charts

    if any(s.id == args.source for s in load_charts(args.city, CONFIG_DIR).sources):  # a music chart source (pdmus)
        charts = ChartStore(store.db).purge(args.source, _now(args, city.tz))
        store.db.commit()
        print(f"Purged {charts} stored charts of {args.source}; the source stays stopped.")
    _after(store, city, _now(args, city.tz))
    print(f"Purged {res.target}: {res.sources_hidden} source links removed, {res.items_hidden} items had no other source and are hidden.")
    return 0


def cmd_charts(args) -> int:
    """Music charts (charts.py): the one command the scheduler calls, daily."""
    from .charts import ChartStore, load_charts, run_charts
    from .monitor import Alert, AlertBook, Notifier

    fixtures = Path(args.fixtures).resolve() if args.fixtures else None
    config_dir = fixtures / "config" if fixtures else (Path(args.config_dir) if args.config_dir else CONFIG_DIR)
    cfg = load_charts(args.city, config_dir)
    now = _now(args, cfg.tz)
    if fixtures:
        optout = OptOutList.load(fixtures / "optout.json") if (fixtures / "optout.json").exists() else OptOutList()
        optout.path = None
        transport, min_interval, db_path = fixture_transport(fixtures), 0.0, args.db or ":memory:"
    else:
        optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
        transport, min_interval, db_path = urllib_transport, max(args.min_interval, 5.0), args.db
    if fixtures:
        if args.dry_run and db_path != ":memory:" and not Path(db_path).exists():
            db_path = ":memory:"  # a dry run never creates a database
        store = Store(db_path)
    else:
        store = live_store(args, database_url(args.database_url), db_path)
    fetcher = PoliteFetcher(transport=transport, optout=optout, min_interval=min_interval,
                            sleep=(lambda s: None) if fixtures else __import__("time").sleep)
    if fixtures:
        store.load_optouts_into(optout)
        fetcher.cooldowns = store.host_blocks(now)
        fetcher.on_block = None if args.dry_run else store.block_host
    else:
        store.join(fetcher)
    raised: list[tuple[str, str, str]] = []
    results = run_charts(cfg, ChartStore(store.db), fetcher, now, dry_run=args.dry_run,
                         alert=lambda k, s, m: raised.append((k, s, m)), only=args.source)
    if raised and not args.dry_run:
        notifier = Notifier(log_path=PACKAGE_ROOT / "var" / "alerts.log" if not fixtures else None)
        book = AlertBook(store.db, notifier) if store.db.is_pg else None
        for k, s, m in raised:
            book.raise_(Alert(k, s, "music_chart", m), now) if book else notifier.notify(Alert(k, s, "music_chart", m), now)
        store.db.commit()
    if args.json:
        print(json.dumps({"dry_run": args.dry_run, "results": [r.__dict__ for r in results],
                          "alerts": [list(a) for a in raised]}, indent=2))
    else:
        print(f"Music charts: {cfg.city} ({'DRY RUN, nothing saved' if args.dry_run else 'saved'})")
        for r in results:
            counts = ", ".join(f"{g} {n}" for g, n in r.genre_counts.items())
            print(f"  {r.source_id:<22} {r.outcome:<15} {r.chart_date or '':<10} {counts or r.detail}")
        for k, s, m in raised:
            print(f"  ALERT {s} {k}: {m}", file=sys.stderr)
    return 1 if any(r.outcome in ("blocked", "failed", "rejected") for r in results) else 0


def cmd_queue(args) -> int:
    store = _store(args)
    rows = store.queue()
    print(f"{len(rows)} items waiting for a person")
    for r in rows:
        print(f"  p{r['priority']} due {r['due_by'][:16]}  {r['confidence']:.2f}  {r['kind']:<12} {r['title'][:50]}  ({r['item_id']})")
        for why in json.loads(r["reasons"]):
            print(f"        - {why}")
    return 0


def cmd_resolve(args) -> int:
    city = load_city(args.city)
    store = _store(args)
    store.resolve(args.item, args.resolution, args.reviewer, _now(args, city.tz), same_as=args.same_as)
    _after(store, city, _now(args, city.tz))
    print(f"{args.item}: {args.resolution} by {args.reviewer}")
    return 0


def cmd_undo_merge(args) -> int:
    city = load_city(args.city)
    store = _store(args)
    ids = store.undo_merge(args.item, _now(args, city.tz), args.reviewer)
    _after(store, city, _now(args, city.tz))
    print(f"Split {args.item} into {len(ids)} records, each sent to a person: {', '.join(ids)}")
    return 0


def cmd_events_coverage(args) -> int:
    """Live events starting in the next 14 days, counted by area and by source (plan/19 item 2.6)."""
    from .event_coverage import count_events, count_rows, live_events, public_event_rows, render

    city = load_city(args.city, Path(args.config_dir) if getattr(args, "config_dir", None) else None)
    store = _store(args)
    now = _now(args, city.tz)
    if store.db.is_pg:
        # What people see: public.events (live listings, including published form submissions), not the
        # discovery store. The store is the offline and fixture path only.
        rows = public_event_rows(store.db, city.id, now, city.tz, days=args.days)
        cov = count_rows(rows, now, city.tz, city.areas, days=args.days)
    else:
        cov = count_events(live_events(store), now, city.tz, city.areas, days=args.days)
    print(json.dumps(cov.as_dict(), indent=2) if args.json else render(cov, city.name))
    return 0


def cmd_sources(args) -> int:
    city = load_city(args.city, Path(args.fixtures) / "config" if args.fixtures else None)
    print(f"{city.name}: {len(city.sources)} sources")
    for s in city.sources:
        state = "on" if s.enabled else "off"
        print(f"  {s.id:<18} {s.adapter:<12} {s.source_type:<18} risk {s.risk_tier:<22} {state}, "
              f"{'onboarded' if s.onboarded else 'first 20 to a person'}")
    return 0


# ------------------------------------------------------------------ the schedule (Postgres only)


def _scheduler(args, clock=None):
    from .schedule import Scheduler

    url = database_url(args.database_url)
    if not url:
        raise SystemExit("this command needs the database: set DISCOVERY_DATABASE_URL or pass --database-url")
    city = load_city(args.city, Path(args.config_dir) if args.config_dir else None)
    check_permissions(city)
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    store = Store(conn=connect_postgres(url))
    fetcher = PoliteFetcher(transport=urllib_transport, optout=optout, min_interval=args.min_interval,
                           held_hosts=city.held_hosts(PACKAGE_ROOT))
    var = Path(args.var_dir) if args.var_dir else PACKAGE_ROOT / "var"
    # The reader for pages with no markup: none unless the city file's [reader.local] names an endpoint on
    # our own server. A setting that is there but refused is said on stderr, so it is not a silent "off".
    provider, why = provider_from_env(os.environ, city.zero_spend, city.local_reader)
    if provider is None and city.local_reader.endpoint:
        print(why, file=sys.stderr)
    return Scheduler(city, store, fetcher, optout, PACKAGE_ROOT, var, clock=clock, provider=provider), var


TICK_FAILED = 3  # the exit code of a failed night or step; infra/jobs/run-job.sh alerts on it and does not retry


def _tick_failed(sched, city: str) -> bool:
    """True while a failed night or step is open for this city. The alert book is read, not only this tick's
    answer: the tick after a failure may have nothing left to try, and that is not a good run. One source
    that failed (source_failed, source_blocked) is not a failed night."""
    exact = f"night_failed:{city}"
    prefixes = (f"tick_step_failed:{city}:", f"night_unfinished:{city}:")
    return any(a["key"] == exact or a["key"].startswith(prefixes) for a in sched.alerts.open_alerts())


def cmd_tick(args) -> int:
    from .schedule import tick_lock

    sched, var = _scheduler(args)
    with tick_lock(var / f"tick-{args.city}.lock") as got:
        if not got:
            # Still running is fine; still running without a heartbeat is a hung tick.
            if sched.gap_check():
                print("The previous tick holds the lock and has not beaten for too long: it looks hung.")
                return 2
            print("The previous tick is still running; this one does nothing.")
            return TICK_FAILED if _tick_failed(sched, args.city) else 0
        out = sched.tick()
    print(json.dumps(out, indent=2, default=str))
    # An alert raised by this tick counts even if it could not be saved (the database is what failed).
    raised = any(k.split(":")[0] in ("night_failed", "tick_step_failed", "night_unfinished") for k in out["alerts"])
    return TICK_FAILED if raised or _tick_failed(sched, args.city) else 0


def cmd_night(args) -> int:
    from .schedule import tick_lock

    sched, var = _scheduler(args)
    night = datetime.fromisoformat(args.date).date() if args.date else sched.cfg.local(sched.clock()).date()
    with tick_lock(var / f"tick-{args.city}.lock") as got:
        if not got:
            print("A tick is running; try again when it ends.")
            return 1
        out = sched.tick(force_night=night)
        if args.finish:
            out["night_report"] = sched.finish_night(night)
            sched.db.commit()
    print(json.dumps(out, indent=2, default=str))
    return 0


def cmd_report(args) -> int:
    from .schedule import nights_report

    sched, _ = _scheduler(args)
    rep = nights_report(sched.db, args.city, args.nights)
    if args.json:
        print(json.dumps(rep, indent=2, default=str))
        return 0
    t = rep["totals"]
    print(f"{args.city}: last {len(rep['nights'])} nights")
    print(f"  found {t['found']:.0f}, auto-published {t['auto_published']:.0f}, queued {t['queued']:.0f}, held {t['held']:.0f}, "
          f"rejected {t['rejected']:.0f}, errors {t['errors']:.0f}, pages {t['pages_fetched']:.0f}, cost ${t['cost_usd']:.2f}")
    for n in rep["per_night"]:
        print(f"  {n['night']}: found {n['found']}, published {n['auto_published']}, queued {n['queued']}, held {n['held']}, "
              f"errors {n['errors']}, cost ${float(n['cost_usd'] or 0):.2f}")
    return 0


def cmd_alerts(args) -> int:
    sched, _ = _scheduler(args)
    rows = sched.alerts.open_alerts()
    print(f"{len(rows)} open alerts")
    for a in rows:
        print(f"  {a['severity']:<8} {a['key']}: {a['message']} (since {str(a['first_at'])[:16]}, seen {a['times']}x)")
    return 0


def cmd_health(args) -> int:
    from datetime import timedelta

    sched, _ = _scheduler(args)
    row = sched.db.execute("select seen_at from worker_heartbeats where worker_id = ?", (f"discovery:{args.city}",)).fetchone()
    problems = []
    if not row:
        problems.append("the schedule has never run")
    else:
        gap = sched.clock() - datetime.fromisoformat(row[0])
        if gap > timedelta(minutes=sched.cfg.tick_gap_minutes):
            problems.append(f"no tick for {gap.total_seconds() / 60:.0f} minutes")
    problems += [f"critical alert: {a['message']}" for a in sched.alerts.open_alerts() if a["severity"] == "critical"]
    print("ok" if not problems else "\n".join(problems))
    return 0 if not problems else 1


def cmd_pii_scan(args) -> int:
    from .pii import scan

    store = _store(args)
    rep = scan(store.db)
    print(f"Scanned {rep.rows} rows: {'no personal data found' if rep.clean else f'{len(rep.findings)} findings'}"
          f" ({rep.business_phones} business phone numbers on venue-sent places, allowed).")
    for f in rep.findings[:200]:
        print(f"  {f['kind']}: {f['table']} {f['row']} {f['field']}")
    return 0 if rep.clean else 1


def cmd_seed_probe(args) -> int:
    """Seed finder: read robots.txt and one page of each known website once, write a proposal file.

    It writes the proposal file and nothing else: no source is enabled, no source list or database is changed.
    It needs no key and no database."""
    from .seedprobe import Seed, load_sites, probe_sites, write_proposal

    out_path = Path(args.out).resolve()
    lowered = [p.lower() for p in out_path.parts]
    if any(a == "ops" and b == "sources" for a, b in itertools.pairwise(lowered)):
        print("Seed finder: the proposal file is never written inside ops/sources. Pick another --out.", file=sys.stderr)
        return 2
    left_out: list[str] = []
    try:
        seeds = load_sites(args.sites_file or [], left_out)
    except OSError as e:
        print(f"Seed finder: cannot read the site list ({e}).", file=sys.stderr)
        return 2
    seeds += [Seed(url=s if "://" in s else f"https://{s}") for s in args.site or []]
    if not seeds:
        print("Seed finder: no sites. Name a list with --sites-file (for example ops/sources/event-feeds.csv) or a site with --site.",
              file=sys.stderr)
        return 2
    if args.fixtures:
        fetcher = PoliteFetcher(transport=fixture_transport(Path(args.fixtures).resolve()), optout=OptOutList.load(args.optout),
                                min_interval=0.0, sleep=lambda s: None)
    else:
        fetcher = PoliteFetcher(transport=urllib_transport, optout=OptOutList.load(args.optout or DEFAULT_OPTOUT),
                                min_interval=max(args.min_interval, 5.0))
        live_store(args, database_url(None), None).join(fetcher)
    now = datetime.fromisoformat(args.now) if args.now else datetime.now().astimezone()
    report = probe_sites(seeds, fetcher, now)
    out = write_proposal(report, Path(args.out))
    c = report.counts()
    if args.json:
        print(json.dumps(c, indent=2))
        return 0
    print(f"Seed finder: {c['sites']} sites, {c['probed']} read, {c['skipped']} skipped "
          f"({c['refused_social']} social hosts refused, {c['refused_google']} Google hosts refused, "
          f"{c['robots_unreadable']} robots.txt unreadable).")
    print(f"Proposed: {c['feeds']} feeds, {c['event_blocks']} event blocks, {c['event_sitemaps']} event sitemaps, "
          f"{c['social_handles']} social handles (text only); {c['refused_links']} links to refused hosts dropped.")
    for line in report.lines():
        print(f"  {line}")
    if left_out or c["errors"]:
        print(f"Left out of the list (not a web address): {len(left_out)}. Sites that failed with an error: {c['errors']}.")
    for line in left_out:
        print(f"  left out {line}")
    print(f"Proposal file: {out} ({c['rows']} rows, all switched off). Nothing was enabled.")
    return 0


# ------------------------------------------------------------------ pdrdt: Reddit mention counts (own hourly job)


def cmd_reddit_counts(args) -> int:
    """Count mentions of known places and live events in the configured subreddits (official API only)."""
    from .monitor import Alert, AlertBook, Notifier
    from .reddit_counts import RedditCounts
    from .schedule import tick_lock

    city = load_city(args.city, Path(args.config_dir) if args.config_dir else None)
    now = _now(args, city.tz)
    var = Path(args.var_dir) if args.var_dir else PACKAGE_ROOT / "var"
    source_id = args.source or f"reddit:{city.id}"
    db_path = args.db or str(DEFAULT_DB)
    if args.dry_run and not Path(db_path).exists():
        db_path = ":memory:"
    url = database_url(args.database_url)
    store = Store(conn=connect_postgres(url)) if url else Store(db_path)
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    store.load_optouts_into(optout)
    fetcher = PoliteFetcher(transport=urllib_transport, optout=optout, min_interval=max(args.min_interval, 1.0),
                            held_hosts=city.held_hosts(), cooldowns=store.host_blocks(now), on_block=store.block_host)
    stopped, ref = set(), None
    writer = _writer(store, city)
    if writer is not None and city.source(source_id) is not None:
        controls = writer.ensure_sources(now) if not args.dry_run else writer.load_controls()
        stopped = writer.stopped()
        if source_id in controls:
            ref = (lambda u=controls[source_id].uuid: u)
    notifier = Notifier(log_path=var / "log" / f"reddit-counts-{city.id}-alerts.log")
    book = AlertBook(store.db, notifier) if store.db.is_pg else None

    def alert(key: str, severity: str, message: str) -> None:
        a = Alert(key, severity, "reddit_counts", message)
        book.raise_(a, now) if book is not None else notifier.notify(a, now)
        store.db.commit()

    def resolve_alert(key: str) -> None:
        if book is not None:
            book.resolve(key, set(), now)
            store.db.commit()

    with tick_lock(var / f"reddit-counts-{city.id}.lock") as got:
        if not got:
            print("The previous Reddit counts run is still going; this one does nothing.")
            return 0
        rep = RedditCounts(city, store, fetcher, optout, source_id=source_id, var_dir=None if args.dry_run else var,
                           stopped=stopped, source_ref=ref, alert=alert,
                           resolve_alert=resolve_alert).run(now, dry_run=args.dry_run)
    print(json.dumps(rep.as_dict(), indent=2) if args.json else rep.render(), end="" if not args.json else "\n")
    return 1 if rep.failed else 0


def cmd_ig_hashtags(args) -> int:
    """Instagram hashtag counts (source ig:hashtag): the one daily command a scheduler calls. Counts only.
    Off until Meta verifies the app (enabled and app_verified in the city file); then it prints one skipped line."""
    from .adapters.base import AdapterContext
    from .adapters.ig_hashtag import IgHashtagAdapter, LocalBuzzSink, PgBuzzSink

    city = load_city(args.city, Path(args.config_dir) if args.config_dir else CONFIG_DIR)
    now = _now(args, city.tz)
    src = city.source(args.source)
    if src is None or src.adapter != "ig_hashtag":
        print(f"no ig_hashtag source {args.source!r} in {city.id}", file=sys.stderr)
        return 2
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    store = _store(args)
    writer = _writer(store, city)
    if writer is not None:
        writer.ensure_sources(now) if not args.dry_run else writer.load_controls()
        writer.load_optouts(optout)
        sink = PgBuzzSink(writer)
    else:
        store.ensure_sources(city, now)
        store.load_optouts_into(optout)
        sink = LocalBuzzSink(store)
    fetcher = PoliteFetcher(transport=urllib_transport, optout=optout, min_interval=args.min_interval,
                            held_hosts=city.held_hosts())
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=optout, now=now, data_dir=PACKAGE_ROOT)
    rep = IgHashtagAdapter(src, ctx).count(sink, dry_run=args.dry_run)
    print(json.dumps(rep.as_dict()) if args.json else "\n".join(rep.lines))
    return 1 if rep.failed else 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="discovery", description="Plansy discovery pipeline")
    sub = p.add_subparsers(dest="cmd", required=True)

    def common(sp, fixtures=True):
        sp.add_argument("--city", default="nairobi")
        sp.add_argument("--db", help="a SQLite store of your own, on a machine without the shared database")
        sp.add_argument("--now", help="pretend it is this time (ISO 8601), for tests and replays")
        sp.add_argument("--database-url", help="the real database (default: DISCOVERY_DATABASE_URL; a run that asks real pages needs it, or a file named with --db)")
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

    ch = sub.add_parser("charts", help="music charts: dated genre counts per chart (daily; off sources make no request)")
    ch.add_argument("--source", default="all", help="a chart source id (music:apple:ke), a provider, or all")
    ch.add_argument("--dry-run", action="store_true", help="fetch and parse, save nothing")
    ch.add_argument("--json", action="store_true")
    common(ch)
    ch.set_defaults(func=cmd_charts)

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

    def sched_args(sp):
        sp.add_argument("--city", default="nairobi")
        sp.add_argument("--database-url", help="default: DISCOVERY_DATABASE_URL")
        sp.add_argument("--config-dir", help="use cities/<city>.toml from this folder instead of config/")
        sp.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
        sp.add_argument("--var-dir", help="where locks, logs and reports go (default var/)")
        sp.add_argument("--min-interval", type=float, default=5.0, help="seconds between requests to one host")

    tk = sub.add_parser("tick", help="one scheduled tick (cron, every 15 minutes)")
    sched_args(tk)
    tk.set_defaults(func=cmd_tick)
    nt = sub.add_parser("night", help="run every source that is due for a night now, whatever the time")
    nt.add_argument("--date", help="the night (YYYY-MM-DD, server time); default today")
    nt.add_argument("--finish", action="store_true", help="write the night report straight after")
    sched_args(nt)
    nt.set_defaults(func=cmd_night)
    rp = sub.add_parser("report", help="the last nights' reports and totals")
    rp.add_argument("--nights", type=int, default=7)
    rp.add_argument("--json", action="store_true")
    sched_args(rp)
    rp.set_defaults(func=cmd_report)
    al = sub.add_parser("alerts", help="open alerts")
    sched_args(al)
    al.set_defaults(func=cmd_alerts)
    hl = sub.add_parser("health", help="exit 1 when the schedule stopped or a critical alert is open")
    sched_args(hl)
    hl.set_defaults(func=cmd_health)

    pii = sub.add_parser("pii-scan", help="prove no personal data is stored (exit 1 if any is found)")
    common(pii, fixtures=False)
    pii.set_defaults(func=cmd_pii_scan)

    sp = sub.add_parser("seed-probe", help="find feeds, schema.org events, event sitemaps and social handles on known websites; writes proposals only")
    sp.add_argument("--sites-file", action="append",
                    help="the sites to look at: a CSV with a site_url, website or url column (ops/sources/event-feeds.csv), "
                         "or one address per line (repeatable); never changed")
    sp.add_argument("--site", action="append", help="one more website (repeatable)")
    sp.add_argument("--out", default=str(DEFAULT_PROPOSAL), help="the proposal file to write")
    sp.add_argument("--fixtures", help="run offline against saved pages in this folder (web/index.json)")
    sp.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
    sp.add_argument("--min-interval", type=float, default=5.0, help="seconds between requests to one host (never under 5)")
    sp.add_argument("--now", help="pretend it is this time (ISO 8601)")
    sp.add_argument("--json", action="store_true", help="print the counts as JSON")
    sp.set_defaults(func=cmd_seed_probe)

    # pdrdt: Reddit mention counts, its own hourly job (deploy/reddit-counts.sh), not part of the nightly loop.
    rd = sub.add_parser("reddit-counts", help="count mentions of known places and live events on Reddit (official API; off by default)")
    rd.add_argument("--source", help="the source id (default reddit:<city>)")
    rd.add_argument("--dry-run", action="store_true", help="make the calls if every gate is open, save nothing")
    rd.add_argument("--json", action="store_true")
    rd.add_argument("--config-dir", help="use cities/<city>.toml from this folder instead of config/")
    rd.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
    rd.add_argument("--var-dir", help="where the lock, state and alert log go (default var/)")
    rd.add_argument("--min-interval", type=float, default=2.0, help="seconds between calls (never under 1)")
    common(rd, fixtures=False)
    rd.set_defaults(func=cmd_reddit_counts)

    ec = sub.add_parser("events-coverage", help="count live events in the next 14 days by area and source (counts only)")
    ec.add_argument("--days", type=int, default=14)
    ec.add_argument("--json", action="store_true")
    ec.add_argument("--config-dir", help="use cities/<city>.toml from this folder instead of config/")
    common(ec, fixtures=False)
    ec.set_defaults(func=cmd_events_coverage)

    ih = sub.add_parser("ig-hashtags", help="count posts per day for venue and event hashtags (official API; off by default)")
    ih.add_argument("--source", default="ig:hashtag", help="the ig_hashtag source id")
    ih.add_argument("--dry-run", action="store_true", help="say what would be searched; call nothing, write nothing")
    ih.add_argument("--json", action="store_true")
    ih.add_argument("--config-dir", help="use cities/<city>.toml from this folder instead of config/")
    ih.add_argument("--optout", help=f"opt-out list (default {DEFAULT_OPTOUT})")
    ih.add_argument("--min-interval", type=float, default=5.0, help="seconds between requests to one host")
    common(ih, fixtures=False)
    ih.set_defaults(func=cmd_ig_hashtags)

    s = sub.add_parser("sources", help="list configured sources")
    s.add_argument("--city", default="nairobi")
    s.add_argument("--fixtures")
    s.set_defaults(func=cmd_sources)

    from .search_trends import add_commands as add_search_trends  # pdgtr: hourly search-trend counts

    add_search_trends(sub)

    # The Instagram trends job (P2, decision 46): its own commands, its own client, off by default.
    from .trends.cli import add_parser as add_trends

    add_trends(sub)
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
