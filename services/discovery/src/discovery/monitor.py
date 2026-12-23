"""Monitoring and alerts for the nightly discovery runs.

Every check is a small query or a look at the run's own numbers. Each problem has a stable key, so
one open alert stands for it however many ticks see it again; when the problem clears the alert
is resolved. Alerts live in `discovery_alerts` (staff can read them; the console can list them)
and go out through a notifier: a log file always, plus a webhook when DISCOVERY_ALERT_WEBHOOK is
set (any JSON endpoint ops chooses; nothing is signed up for here).

Checks (plan/03 sections 7, 10.2 and 11; docs/product/16):
  source_blocked      a site pushed back (403, 429, captcha, login wall) or robots.txt now refuses us
  source_failed       the adapter could not read the source at all
  source_empty        a source that found items on its last three runs found none
  source_budget       a source's run stopped on its nightly budget
  source_breaker      sampled error rate over 7 days above 3% with at least 20 samples
  city_breaker        corrections above 3 per 100 listings this week: the publish line is 0.95
  company_budget      model spend at 70% (warn) or 100% (breaker) of today's cap
  night_unfinished    the night's crawl did not finish inside the window
  tick_gap            no tick for more than an hour (the schedule stopped)
  optout_violation    a live listing matches an opt-out (should never happen)
  queue_overdue       queue items past their due time
  writer_errors       the live writer could not write some items
  local_reader_silent the model server of the reader on our own server gave no answer
  source_mismatch     the config names a source the database has no row for (or the reverse, or a row not linked)

Source health (pex17s): `source_run_history` and `source_health` give each switched-on source's yield and last
success for the night report; `render_source_health` writes them as a table. `schedule.py` calls them when it
finishes a night, and calls `check_source_agreement` on every tick (raises and clears `source_mismatch`). The matching offline check of the three source lists is
`ops/tools/opscheck.py source-health`.
"""

from __future__ import annotations

import json
import os
import urllib.request
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from .store import _dt, _iso

SEVERITY_ORDER = {"info": 0, "warn": 1, "critical": 2}


@dataclass
class Alert:
    key: str
    severity: str
    kind: str
    message: str
    detail: dict[str, Any] = field(default_factory=dict)


class Notifier:
    """Where alerts go. A log line always; a JSON POST to a webhook when one is configured."""

    def __init__(self, log_path: Path | None = None, webhook: str | None = None, send=None):
        self.log_path = log_path
        self.webhook = webhook if webhook is not None else os.environ.get("DISCOVERY_ALERT_WEBHOOK")
        self._send = send or self._post
        self.sent: list[Alert] = []

    def notify(self, alert: Alert, now: datetime) -> bool:
        line = f"{now.isoformat()} {alert.severity.upper()} {alert.key}: {alert.message}"
        if self.log_path:
            self.log_path.parent.mkdir(parents=True, exist_ok=True)
            with self.log_path.open("a") as f:
                f.write(line + "\n")
        self.sent.append(alert)
        # Kinds the job runner alerts itself (set by deploy/*.sh under infra/jobs/run-job.sh): one notice, not two.
        covered = os.environ.get("PLANSY_JOB_ALERT_COVERS", "").split()
        if self.webhook and alert.kind not in covered:
            try:
                self._send(self.webhook, {"service": "Plansy discovery", "severity": alert.severity, "key": alert.key,
                                          "kind": alert.kind, "message": alert.message, "at": now.isoformat()})
            except Exception:  # noqa: BLE001 (a broken webhook must not stop the run; the log has it)
                return False
        return True

    @staticmethod
    def _post(url: str, body: dict) -> None:
        req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        urllib.request.urlopen(req, timeout=10).read()


class AlertBook:
    """Open, refresh and resolve alerts in discovery_alerts (one open row per key)."""

    def __init__(self, db, notifier: Notifier):
        self.db = db
        self.notifier = notifier

    def raise_(self, alert: Alert, now: datetime) -> bool:
        """Open or refresh. Notifies when the alert is new or got worse. Returns True when new."""
        row = self.db.execute(
            "select id, severity from discovery_alerts where key = ? and resolved_at is null", (alert.key,)).fetchone()
        if row:
            worse = SEVERITY_ORDER[alert.severity] > SEVERITY_ORDER[row["severity"]]
            self.db.execute(
                """update discovery_alerts set last_at = ?, times = times + 1, message = ?, detail = ?,
                          severity = case when ? then ? else severity end where id = ?""",
                (_iso(now), alert.message[:500], json.dumps(alert.detail), worse, alert.severity, row["id"]))
            if worse:
                self._notify(row["id"], alert, now)
            return False
        new = self.db.execute(
            """insert into discovery_alerts (key, severity, kind, message, detail, first_at, last_at)
               values (?, ?, ?, ?, ?, ?, ?) returning id""",
            (alert.key, alert.severity, alert.kind, alert.message[:500], json.dumps(alert.detail), _iso(now), _iso(now)),
        ).fetchone()
        self._notify(new[0], alert, now)
        return True

    def _notify(self, alert_id, alert: Alert, now: datetime) -> None:
        if self.notifier.notify(alert, now):
            self.db.execute("update discovery_alerts set notified_at = ? where id = ?", (_iso(now), alert_id))

    def resolve(self, key_prefix: str, still_open: set[str], now: datetime) -> int:
        """Resolve open alerts whose key is `key_prefix`, or starts with it when it ends in ':' (a family),
        and is not in `still_open`. No SQL pattern: '_' in a key is just a character."""
        rows = self.db.execute("select id, key from discovery_alerts where resolved_at is null").fetchall()
        n = 0
        for r in rows:
            k = r["key"]
            if not (k == key_prefix or (key_prefix.endswith(":") and k.startswith(key_prefix))
                    or k.startswith(key_prefix + ":")):
                continue
            if k not in still_open:
                self.db.execute("update discovery_alerts set resolved_at = ? where id = ?", (_iso(now), r["id"]))
                n += 1
        return n

    def open_alerts(self) -> list[dict[str, Any]]:
        rows = self.db.execute(
            """select key, severity, kind, message, first_at, last_at, times from discovery_alerts
                where resolved_at is null order by case severity when 'critical' then 0 when 'warn' then 1 else 2 end, first_at"""
        ).fetchall()
        return [dict(zip(r.keys(), list(r))) if hasattr(r, "keys") else dict(r) for r in rows]


# ------------------------------------------------------------------ checks


def local_reader_alert(city_id: str, book: AlertBook, flushed: dict[str, Any], now: datetime) -> Alert | None:
    """After the reader on our own server had its turn (`flushed` is the model step's out-dict): raise one
    alert when the server gave no answer and either answered nothing else or the reader had to stop;
    resolve it after a turn in which the server answered. A turn that sent nothing changes nothing."""
    key = f"local_reader_silent:{city_id}"
    silent, answered = flushed.get("no_answer", 0), flushed.get("answered", 0)
    stopped = "no answer" in flushed.get("local_stopped", "")
    if silent and (stopped or not answered):
        alert = Alert(key, "warn", "local_reader_silent",
                      "The model server of the page reader gave no answer. Its pages wait in the queue and are "
                      "asked again.", {"no_answer": silent, "answered": answered})
        book.raise_(alert, now)
        return alert
    if answered:
        book.resolve(key, set(), now)
    return None


def source_run_alerts(source_id: str, summary: dict[str, Any]) -> list[Alert]:
    """Alerts from one source's run (its errors and numbers)."""
    out: list[Alert] = []
    errs = summary.get("errors", [])
    blocked = [e for e in errs if any(w in e.lower() for w in ("pushed back", "captcha", "bot-check", "login",
                                                                   "robots.txt", "http 403", "http 429", "source stopped"))]
    if blocked:
        out.append(Alert(f"source_blocked:{source_id}", "warn", "source_blocked",
                         f"{source_id}: the site pushed back or robots.txt refuses us. We stopped and do not work around it.",
                         {"errors": blocked[:5]}))
    failed = [e for e in errs if "adapter failed" in e or "could not" in e.lower()]
    if failed and summary.get("found", 0) == 0:
        out.append(Alert(f"source_failed:{source_id}", "warn", "source_failed", f"{source_id}: the source could not be read.",
                         {"errors": failed[:5]}))
    if summary.get("stopped_reason"):
        out.append(Alert(f"source_budget:{source_id}", "warn", "source_budget",
                         f"{source_id}: stopped on its nightly budget ({summary['stopped_reason']}).",
                         {"fetches": summary.get("fetches"), "cost_usd": summary.get("cost_usd")}))
    return out


def source_empty_alert(db, source_key: str, found_now: int) -> Alert | None:
    if found_now:
        return None
    rows = db.execute(
        """select fetched from discovery_runs where source_key = ? and trigger = 'nightly' and not dry_run
            and finished_at is not null order by started_at desc limit 4""", (source_key,)).fetchall()
    before = [r[0] for r in rows[1:4]]
    if len(before) == 3 and all(n > 0 for n in before):
        return Alert(f"source_empty:{source_key}", "warn", "source_empty",
                     f"{source_key}: found nothing tonight after finding items on each of the last three runs. "
                     "The page may have changed shape.", {"last_runs": before})
    return None


def breaker_states(db, city_uuid: str | None, now: datetime,
                   since: dict[str, str] | None = None) -> tuple[dict[str, dict], dict[str, Any]]:
    """(source breakers, city breaker) from spot checks and corrections (plan/03 10.2).

    Source: sampled error rate over `days` above `error_rate` with at least `min_samples` samples.
    City: corrections (spot checks found wrong, plus people who reported each of our listings) per 100 listings
    the writer published this week, above `corrections_per_100`: the publish line rises to `raised_line`.
    """
    def cfg(key, default):
        row = db.execute("select private.config_value(?, ?)", (key, city_uuid)).fetchone()
        v = row[0] if row else None
        return (json.loads(v) if isinstance(v, str) else v) or default

    src_rule = cfg("verification.source_breaker", {"error_rate": 0.03, "min_samples": 20, "days": 7})
    city_rule = cfg("verification.city_breaker", {"corrections_per_100": 3, "raised_line": 0.95})
    window = now - timedelta(days=int(src_rule.get("days", 7)))
    resets = since or {}
    sources: dict[str, dict] = {}
    counts: dict[str, list] = {}
    for r in db.execute(
            """select s.key, c.sampled_at, c.correct, s.human_only
                 from spot_checks c join sources s on s.id = c.source_id
                 join discovery_sources d on d.source_ref = s.id
                where c.correct is not null and c.sampled_at > ?""", (_iso(window),)).fetchall():
        reset = resets.get(r["key"])
        if reset and str(r["sampled_at"]) <= str(reset):
            continue  # before staff last reset this source's breaker
        c = counts.setdefault(r["key"], [0, 0, bool(r["human_only"])])
        c[0] += 1
        c[1] += 0 if r["correct"] else 1
    for key, (samples, wrong, human_only) in counts.items():
        r = {"key": key, "samples": samples, "wrong": wrong, "human_only": human_only}
        rate = r["wrong"] / r["samples"] if r["samples"] else 0.0
        tripped = r["samples"] >= int(src_rule["min_samples"]) and rate > float(src_rule["error_rate"])
        sources[r["key"]] = {"samples": r["samples"], "wrong": r["wrong"], "rate": round(rate, 4), "tripped": tripped,
                             "human_only": bool(r["human_only"])}
    week = _iso(now - timedelta(days=7))
    published = db.execute(
        """select count(*) from discovery_history where action = 'listed' and at > ?""", (week,)).fetchone()[0]
    wrong = db.execute(
        """select count(*) from spot_checks c join discovery_items i on i.listing_id = c.item_id
            where c.correct = false and c.sampled_at > ?""", (week,)).fetchone()[0]
    # Different people per listing, not rows: one person can send many facts about one listing.
    reports = db.execute("select private.field_report_people(?::timestamptz)", (week,)).fetchone()[0]
    per100 = (wrong + reports) * 100.0 / published if published else 0.0
    city = {"published": published, "corrections": wrong + reports, "per_100": round(per100, 2),
            "tripped": published >= 20 and per100 > float(city_rule["corrections_per_100"]),
            "raised_line": float(city_rule.get("raised_line", 0.95))}
    return sources, city


# ------------------------------------------------------------------ source health (pex17s)


@dataclass
class SourceHealth:
    """One source's record over the last `days` nights, and its last good run ever (`state` says if it has one)."""

    source_key: str
    state: str                                   # ok | never_ran | never_succeeded
    runs: int = 0                                # good runs in the window
    found: int = 0                               # items those runs found
    published: int = 0                           # items those runs auto-published
    last_run_at: datetime | None = None          # the latest try, good or not
    last_success_at: datetime | None = None
    last_found: int | None = None                # what the last good run found
    days_since_success: int | None = None

    @property
    def yield_per_run(self) -> float:
        return round(self.found / self.runs, 1) if self.runs else 0.0


def _utc(v: Any) -> datetime | None:
    if v is None:
        return None
    d = _dt(v)
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _good_run(r: dict[str, Any]) -> bool:
    """Finished, not given up, and not a blocked night: a run with errors that fetched nothing (HTTP 403, a robots
    refusal, an adapter failure) finishes without raising but is not a success."""
    if not r.get("finished_at") or str(r.get("stopped_reason") or "").startswith("failed:"):
        return False
    return not int(r.get("errors") or 0) or int(r.get("fetched") or 0) > 0


def source_health(runs: list[dict[str, Any]], source_keys: list[str], now: datetime, days: int = 7) -> list[SourceHealth]:
    """One row per named source, in the order given. `runs` are nightly runs with source_key, fetched, published,
    stopped_reason, started_at and finished_at: the last `days` nights, plus each source's last good run however old.
    A run that stopped on its budget is still a good run; one that failed or never finished is not."""
    now = now if now.tzinfo else now.replace(tzinfo=timezone.utc)    # a naive `now` is UTC
    since = now - timedelta(days=days)
    out: list[SourceHealth] = []
    for key in source_keys:
        mine = [r for r in runs if r["source_key"] == key]
        good = [r for r in mine if _good_run(r)]
        row = SourceHealth(key, "ok" if good else ("never_succeeded" if mine else "never_ran"))
        starts = [_utc(r["started_at"]) for r in mine if r.get("started_at")]
        row.last_run_at = max(starts) if starts else None
        if good:
            last = max(good, key=lambda r: _utc(r["finished_at"]))
            row.last_success_at = _utc(last["finished_at"])
            row.last_found = int(last.get("fetched") or 0)
            tz = now.tzinfo or timezone.utc          # calendar days in the report's own time zone
            row.days_since_success = max((now.astimezone(tz).date() - row.last_success_at.astimezone(tz).date()).days, 0)
        recent = [r for r in good if _utc(r["started_at"]) >= since]
        row.runs = len(recent)
        row.found = sum(int(r.get("fetched") or 0) for r in recent)
        row.published = sum(int(r.get("published") or 0) for r in recent)
        out.append(row)
    return out


def source_run_history(db, city: str, source_keys: list[str], now: datetime, days: int = 7) -> list[dict[str, Any]]:
    """The runs `source_health` needs: the last `days` nights, each source's last good run however old, and each
    source's latest try (so a source that fails every night still shows when it was last tried)."""
    cols = "r.source_key, r.fetched, r.published, r.stopped_reason, r.started_at, r.finished_at, r.errors"
    base = "city = ? and trigger = 'nightly' and not dry_run"
    good = ("finished_at is not null and (stopped_reason is null or stopped_reason not like 'failed:%') "
            "and (coalesce(errors, 0) = 0 or fetched > 0)")
    wanted = set(source_keys)
    out: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()

    def add(rows) -> None:
        for r in rows:
            key = r[0]
            if key not in wanted or (key, str(r[4])) in seen:
                continue
            seen.add((key, str(r[4])))
            out.append({"source_key": key, "fetched": r[1], "published": r[2], "stopped_reason": r[3],
                        "started_at": r[4], "finished_at": r[5], "errors": r[6]})

    add(db.execute(f"select {cols} from discovery_runs r where {base} and started_at >= ? order by started_at",
                   (city, _iso(now - timedelta(days=days)))).fetchall())
    add(db.execute(
        f"""select {cols} from discovery_runs r
              join (select source_key, max(finished_at) as f from discovery_runs where {base} and {good}
                     group by source_key) m on m.source_key = r.source_key and m.f = r.finished_at
             where {base}""", (city, city)).fetchall())
    latest = db.execute(
        f"select source_key, max(started_at) from discovery_runs where {base} group by source_key", (city,)).fetchall()
    add([(r[0], 0, 0, None, r[1], None, 0) for r in latest])
    return out


def _ago(days: int | None) -> str:
    return "today" if not days else f"{days} day{'s' if days != 1 else ''} ago"


def render_source_health(rows: list[SourceHealth], now: datetime) -> list[str]:
    """Markdown lines for the night report: each switched-on source's last success and its yield."""
    if not rows:
        return ["No sources are switched on."]
    now = now if now.tzinfo else now.replace(tzinfo=timezone.utc)
    lines = ["| Source | Last success | Found on it | Yield per run (nights) | Published | State |",
             "| --- | --- | --- | --- | --- | --- |"]
    for r in rows:
        if r.last_success_at:
            at = _utc(r.last_success_at).astimezone(now.tzinfo or timezone.utc).strftime("%Y-%m-%d %H:%M")
            last, found = f"{at} ({_ago(r.days_since_success)})", str(r.last_found)
        else:
            last, found = "never", ""
        state = {"ok": "ok", "never_ran": "never ran", "never_succeeded": "never succeeded"}[r.state]
        lines.append(f"| {r.source_key} | {last} | {found} | {r.yield_per_run:g} ({r.runs}) | {r.published} | {state} |")
    return lines


# ------------------------------------------------------------------ the config's sources against the database's


def compare_source_ids(config_ids: list[str], db_keys: list[str], linked: list[str]) -> dict[str, list[str]]:
    """How the config's source ids and the database's source rows differ.

    missing_in_database  in the config, no row yet (the writer makes one the first time it runs)
    not_linked           has a row, but the discovery source is not linked to it (its pause switch would do nothing)
    not_in_config        a row the writer made for a source the config no longer names
    """
    config, db, ok = set(config_ids), set(db_keys), set(linked)
    return {"missing_in_database": sorted(config - db), "not_linked": sorted((config & db) - ok),
            "not_in_config": sorted(db - config)}


def source_mismatch_alert(db, city_id: str, config_ids: list[str]) -> Alert | None:
    """One alert when the config's sources and the database's disagree; None when they agree. `config_ids` are the
    ids of every city file the writer reads, since the database rows are shared."""
    db_keys = [r[0] for r in db.execute("select key from sources where url_or_handle like ?",
                                         ("discovery:%",)).fetchall()]
    linked = [r[0] for r in db.execute("select id from discovery_sources where source_ref is not null").fetchall()]
    diff = compare_source_ids(config_ids, db_keys, linked)
    if not any(diff.values()):
        return None
    parts = [f"{label}: {', '.join(diff[k])}" for k, label in (
        ("missing_in_database", "no database row"), ("not_linked", "row not linked"),
        ("not_in_config", "not in the config")) if diff[k]]
    return Alert(f"source_mismatch:{city_id}", "warn", "source_mismatch",
                 "The config's sources and the database's differ. " + "; ".join(parts) + ".", diff)


def check_source_agreement(book: AlertBook, db, city_id: str, config_ids: list[str], now: datetime) -> Alert | None:
    """Raise `source_mismatch` while they differ; resolve it when they agree."""
    alert = source_mismatch_alert(db, city_id, config_ids)
    if alert:
        book.raise_(alert, now)
    else:
        book.resolve(f"source_mismatch:{city_id}", set(), now)
    return alert


def queue_overdue(db, now: datetime) -> int:
    return db.execute(
        """select count(*) from verification_queue v join discovery_queue q on q.candidate_id = v.candidate_id
            where v.state <> 'decided' and v.due_by < ?""", (_iso(now),)).fetchone()[0]


def optout_violations(db) -> list[dict[str, Any]]:
    rows = db.execute("select kind, item_id, pattern from private.optout_violations()").fetchall()
    return [{"kind": r[0], "item_id": str(r[1]), "pattern": r[2]} for r in rows]
