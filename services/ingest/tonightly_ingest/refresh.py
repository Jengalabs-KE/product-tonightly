"""Open data on a timetable: one command runs what is due and keeps a record of every run.

    python -m tonightly_ingest.cli refresh --area nairobi

The timetable (plan row pbp23, freshness table in the build plan):

    OpenStreetMap   run weekly (7 days),   late after 8 days
    Overture Maps   checked weekly (7 days), late after 8 days; it downloads and loads only when
                    a new monthly release is out, and an unchanged release is a good run, also
                    under --force; --reload loads it again (after a database rebuild, or a purge and
                    unpause)
    Foursquare      run weekly (7 days),   late after 8 days; read from a local file only (this job
                    never downloads it). Skipped (not an error) while no file is named; an unchanged
                    file is a good run, like an unchanged Overture release
    Wikidata        run monthly (30 days), late after 35 days; skipped (not an error) while its source
                    is switched off or INGEST_CONTACT is unset (wikidata.py)

A run pulls the source, compares it with the last accepted run (added, changed, vanished), loads it
with the existing importers, and writes a run record. Nothing is ever deleted. A place that is no
longer in the new extract is sent to a person: a `candidates` row and a `verification_queue` item
with the `closure` reason, worded "may have closed". The place stays as it was.

Safety check: if the number of places is more than 5% away from the last accepted run, nothing is
loaded or marked, the run is recorded as `drift`, and the command exits non-zero. A person who has
looked at it can run again with `--accept-drift`.

The counting, due-date and drift logic needs no database and no network, so tests run on saved
extracts. Only `mark_may_have_closed` and the importers' `apply` steps touch the database.

The kill switch (public.sources.paused / opted_out) is read before any request to a source. A stopped
source is reported as `skipped`: nothing is downloaded or written, and the other source still runs.
The loaders read it again, locked, inside the write, so a switch flipped after the download stops the
load too. OpenStreetMap comes from a Geofabrik extract (geofabrik.py); the automatic download is off
while Geofabrik's robots.txt disallows it (config/open-data.json), and Overpass is an explicit option.
"""

from __future__ import annotations

import hashlib
import inspect
import json
import uuid
from collections.abc import Callable, Iterable, Mapping, Sequence
from contextlib import AbstractContextManager
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime, timedelta
from functools import partial
from pathlib import Path
from typing import Any, Literal

import duckdb

from . import fsq, geofabrik, osm, overture, polite, wikidata
from .areas import BBox
from .load import load_overture
from .switch import is_stopped_error
from .wikidata import SourceSkipped

DRIFT_LIMIT_PERCENT = 5  # a count more than this far from the last accepted run stops the run
REVIEW_DAYS = 7  # a "may have closed" item is due for a person within this many days

# Order matters: Overture first, so the OpenStreetMap step can join places to it; Foursquare after
# both, so it can join the places they hold.
ORDER = ("overture", "osm", "fsq", "wikidata")


@dataclass(frozen=True)
class Schedule:
    interval: timedelta  # run again once this much time has passed
    late_after: timedelta  # the freshness limit: older than this and the data is late
    has_importer: bool = True


SCHEDULE: dict[str, Schedule] = {
    "fsq": Schedule(timedelta(days=7), timedelta(days=8)),
    "osm": Schedule(timedelta(days=7), timedelta(days=8)),
    "overture": Schedule(timedelta(days=7), timedelta(days=8)),  # weekly check of a monthly release
    "wikidata": Schedule(timedelta(days=30), timedelta(days=35)),
}

Freshness = Literal["never", "fresh", "due", "late"]


# Due dates -----------------------------------------------------------------------------------


def parse_time(text: str) -> datetime:
    value = datetime.fromisoformat(text)
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def freshness(source: str, last_run_at: datetime | None, now: datetime) -> Freshness:
    """never: no accepted run yet. fresh: ran inside its interval. due: the interval has passed.
    late: past the freshness limit (also due)."""
    if last_run_at is None:
        return "never"
    age = now - last_run_at
    sched = SCHEDULE[source]
    if age > sched.late_after:
        return "late"
    if age >= sched.interval:
        return "due"
    return "fresh"


def is_due(source: str, last_run_at: datetime | None, now: datetime) -> bool:
    return freshness(source, last_run_at, now) != "fresh"


# Snapshots and the added / changed / vanished count ---------------------------------------------
# A snapshot is {source id: short hash of the facts we keep}. It is small, and it is what the next
# run compares against, so no old extract has to be kept.


def fingerprint(values: Mapping[str, Any]) -> str:
    return hashlib.sha256(json.dumps(values, sort_keys=True, default=str).encode()).hexdigest()[:16]


def snapshot_osm(places: Iterable[osm.OsmPlace]) -> dict[str, str]:
    return {p.osm_id: fingerprint({**p.fields(), "lng": p.lng, "lat": p.lat}) for p in places}


OVERTURE_FACTS = (
    "name", "category", "subcategory", "lng", "lat", "address", "locality", "country", "phone", "website",
    "confidence", "status",
)


def snapshot_overture(rows: Iterable[overture.PlaceRow]) -> dict[str, str]:
    return {r.overture_id: fingerprint({k: getattr(r, k) for k in OVERTURE_FACTS}) for r in rows}


@dataclass(frozen=True)
class Diff:
    added: tuple[str, ...] = ()
    changed: tuple[str, ...] = ()
    vanished: tuple[str, ...] = ()

    def counts(self) -> dict[str, int]:
        return {"added": len(self.added), "changed": len(self.changed), "vanished": len(self.vanished)}


def diff_snapshots(old: Mapping[str, str], new: Mapping[str, str]) -> Diff:
    """What a new extract has against the last one. Nothing here removes anything."""
    return Diff(
        added=tuple(sorted(set(new) - set(old))),
        changed=tuple(sorted(i for i in set(old) & set(new) if old[i] != new[i])),
        vanished=tuple(sorted(set(old) - set(new))),
    )


# The 5% check ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class Drift:
    state: Literal["first_run", "ok", "drift"]
    total: int
    last_total: int | None
    percent: float | None  # how far the count is from the last run, in percent


def check_drift(last_total: int | None, total: int, limit_percent: int = DRIFT_LIMIT_PERCENT) -> Drift:
    """Compare the place count with the last accepted run. More than the limit away is drift;
    exactly the limit passes. No last count (first run) passes."""
    if last_total is None:
        return Drift("first_run", total, None, None)
    if last_total == 0:
        # A last run with no places cannot say what normal is: only an empty run passes.
        return Drift("ok" if total == 0 else "drift", total, 0, None)
    percent = abs(total - last_total) * 100 / last_total
    over = abs(total - last_total) * 100 > last_total * limit_percent  # whole numbers, no rounding
    return Drift("drift" if over else "ok", total, last_total, round(percent, 2))


# Run record and snapshot files (in the data folder, no database change needed) ---------------------


@dataclass
class RunRecord:
    run_id: str
    source: str
    area: str
    started_at: str
    finished_at: str
    status: str  # ok | accepted | drift | error | skipped
    version: str | None = None  # the extract's version: OSM timestamp or Overture release
    total: int = 0
    added: int = 0
    changed: int = 0
    vanished: int = 0
    marked: int = 0  # vanished places sent to a person as "may have closed"
    last_total: int | None = None
    drift_percent: float | None = None
    note: str = ""


GOOD = ("ok", "accepted")  # a run counts for the timetable and as the next baseline only if it was one of these


class RunLog:
    """One JSON line per run in <data>/refresh/runs.jsonl, plus a snapshot file per source and area."""

    def __init__(self, folder: Path):
        self.folder = Path(folder)
        self.path = self.folder / "runs.jsonl"

    def append(self, record: RunRecord) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        with self.path.open("a") as fh:
            fh.write(json.dumps(asdict(record)) + "\n")

    def records(self) -> list[RunRecord]:
        if not self.path.exists():
            return []
        return [RunRecord(**json.loads(line)) for line in self.path.read_text().splitlines() if line.strip()]

    def last_good(self, source: str, area: str) -> RunRecord | None:
        found = [r for r in self.records() if r.source == source and r.area == area and r.status in GOOD]
        return found[-1] if found else None

    def last_drift(self, source: str, area: str) -> RunRecord | None:
        """The drift record a person has to have looked at: the newest one since the last good run."""
        for r in reversed(self.records()):
            if r.source != source or r.area != area:
                continue
            if r.status in GOOD:
                return None  # a good run since: that drift is old news
            if r.status == "drift":
                return r
        return None

    def snapshot_path(self, source: str, area: str) -> Path:
        return self.folder / f"{source}-{area}.snapshot.json"

    def load_snapshot(self, source: str, area: str) -> dict[str, str]:
        path = self.snapshot_path(source, area)
        return json.loads(path.read_text()) if path.exists() else {}

    def save_snapshot(self, source: str, area: str, snapshot: Mapping[str, str]) -> None:
        self.folder.mkdir(parents=True, exist_ok=True)
        path = self.snapshot_path(source, area)
        tmp = path.with_suffix(".part")
        tmp.write_text(json.dumps(snapshot, sort_keys=True))
        tmp.rename(path)


# Pulling a source ---------------------------------------------------------------------------------


@dataclass
class Pulled:
    version: str
    snapshot: dict[str, str]
    apply: Callable[[Any], str] | None = None  # loads it into the database in the caller's transaction
    fetched_at: str | None = None  # when the extract was downloaded


Puller = Callable[[str], Pulled]  # area name -> what was pulled
Probe = Callable[[str], str]  # area name -> the source's current version, without downloading it
Gate = Callable[[str], str | None]  # source -> why it must not run (switch off), or None


def _mtime(path: Path) -> str:
    return datetime.fromtimestamp(path.stat().st_mtime, UTC).isoformat(timespec="seconds")


OSM_FETCHES = ("geofabrik", "overpass")


def osm_extract(area: str, bbox: BBox, data_dir: Path, fetch: str = "geofabrik",
                http: polite.Http | None = None) -> tuple[Path, str]:
    """Get the OSM extract for this run: (file, fetched_at). Geofabrik unless Overpass is asked for."""
    if fetch == "overpass":
        path = Path(data_dir) / f"osm-{area}.json"
        osm.fetch_overpass(bbox, path)  # one request; an explicit option only
        return path, _mtime(path)
    if fetch != "geofabrik":
        raise ValueError(f"unknown OSM fetch {fetch!r}; use one of {OSM_FETCHES}")
    conf = geofabrik.config()["osm"]
    if not conf.get("automatic_download"):
        raise geofabrik.DownloadOff(f"automatic OSM download is off in config/open-data.json: {conf.get('why_off')}")
    kwargs = {"http": http} if http else {}
    got = geofabrik.download(conf.get("geofabrik_url", geofabrik.KENYA_URL), Path(data_dir), **kwargs)
    return got.path, got.fetched_at


def read_osm_file(path: Path, bbox: BBox) -> tuple[list[dict], str]:
    """Overpass JSON, or a Geofabrik-style .osm.pbf / .osm file cut to the box."""
    if path.suffix in (".pbf", ".osm") or path.name.endswith(".osm.pbf"):
        return geofabrik.read_elements(path, bbox)
    return osm.read_complete_elements(path)  # a partial reply raises: the run ends as `error`


def pull_osm(area: str, bbox: BBox, data_dir: Path, input_path: str | None = None,
             fetch: str = "geofabrik") -> Pulled:
    if input_path:
        path = Path(input_path)
        fetched_at = _mtime(path)
    else:
        path, fetched_at = osm_extract(area, bbox, data_dir, fetch)
    elements, version = read_osm_file(path, bbox)
    places = list(osm.shape(elements, bbox, version))

    def apply(conn: Any) -> str:
        report, _ = osm.load_osm(conn, places, bbox, version, fetched_at)
        return ", ".join(f"{k} {v}" for k, v in report.__dict__.items() if v)

    return Pulled(version, snapshot_osm(places), apply, fetched_at)


def pull_overture(area: str, bbox: BBox, data_dir: Path, input_path: str | None = None,
                  release: str | None = None) -> Pulled:
    if input_path:
        path, release = Path(input_path), "local-file"
    else:
        release = release or overture.latest_release()
        path = Path(data_dir) / f"overture-{release}-{area}.parquet"
        if not path.exists():
            overture.extract_area(overture.connect(), release, bbox, path)
    fetched_at = _mtime(path)
    con = duckdb.connect()
    if path.suffix == ".parquet":
        overture.load_parquet_as_src(con, path)
    else:
        con.execute(f"CREATE OR REPLACE TABLE src AS SELECT * FROM read_json('{path}', format = 'newline_delimited')")
    rows = overture.transform(con, bbox, release)

    def apply(conn: Any) -> str:
        return load_overture(conn, rows, release, fetched_at).note()

    return Pulled(release, snapshot_overture(rows), apply, fetched_at)


FSQ_NO_FILE = ("no Foursquare open places file (pass --fsq-input or set INGEST_FSQ_PATH); the download needs "
               "a Foursquare or Hugging Face account, which is not set up")


def snapshot_fsq(places: Iterable[fsq.FsqPlace]) -> dict[str, str]:
    return {p.fsq_id: fingerprint({**p.fields(), "lng": p.lng, "lat": p.lat, "closed_on": p.closed_on})
            for p in places}


def pull_fsq(bbox: BBox, input_path: str | None = None) -> Pulled:
    """A local file only. With none named it is skipped; a named file that is not there is a failure."""
    if not input_path:
        raise SourceSkipped(FSQ_NO_FILE)
    places, version = fsq.read_file(Path(input_path), bbox)

    def apply(conn: Any) -> str:
        report, _ = fsq.load_fsq(conn, places, bbox, version)
        return ", ".join(f"{k} {v}" for k, v in report.__dict__.items() if v)

    return Pulled(version, snapshot_fsq(places), apply, _mtime(Path(input_path)))


def snapshot_wikidata(places: Iterable[wikidata.WikidataPlace]) -> dict[str, str]:
    return {p.qid: fingerprint({**p.fields(), "lng": p.lng, "lat": p.lat}) for p in places}


def pull_wikidata(
    area: str, bbox: BBox, data_dir: Path, input_path: str | None = None, *, contact: str | None = None,
    source_check: Callable[[], str | None] | None = None, http: wikidata.Http | None = None,
) -> Pulled:
    """The switch is read first; a stopped source or a missing contact raises SourceSkipped before
    any request. With no way to read the switch (a dry run with no database), only --input runs."""
    if source_check is not None:
        stopped = source_check()
        if stopped:
            raise SourceSkipped(f"{stopped}; nothing fetched or written")
    if input_path:
        path = Path(input_path)
    else:
        if source_check is None:
            raise SourceSkipped("no database to read the source switch from, so nothing is fetched; "
                                "pass --wikidata-input or set DATABASE_URL")
        path = Path(data_dir) / f"wikidata-{area}.json"
        wikidata.fetch(bbox, path, contact=contact, **({"http": http} if http else {}))
    rows, fetched_at, version = wikidata.read_reply(path)  # a partial reply raises: the run ends as `error`
    places = list(wikidata.shape(rows, bbox, fetched_at, version))

    def apply(conn: Any) -> str:
        report = wikidata.load_wikidata(conn, places, bbox)
        return ", ".join(f"{k} {v}" for k, v in report.__dict__.items() if v)

    return Pulled(version, snapshot_wikidata(places), apply)


def make_pullers(
    bbox: BBox, data_dir: Path, osm_input: str | None = None, overture_input: str | None = None,
    osm_fetch: str = "geofabrik", *, wikidata_input: str | None = None, contact: str | None = None,
    wikidata_check: Callable[[], str | None] | None = None, fsq_input: str | None = None,
) -> dict[str, Puller]:
    return {
        "fsq": lambda area: pull_fsq(bbox, fsq_input),
        "osm": lambda area: pull_osm(area, bbox, data_dir, osm_input, osm_fetch),
        "overture": lambda area, release=None: pull_overture(area, bbox, data_dir, overture_input, release),
        "wikidata": lambda area: pull_wikidata(area, bbox, data_dir, wikidata_input, contact=contact,
                                               source_check=wikidata_check),
    }


def make_probes(overture_input: str | None = None, fsq_input: str | None = None) -> dict[str, Probe]:
    """Cheap version checks run before a pull. Overture: the newest release name in the public bucket
    listing (one small request). A saved Overture input file has no probe: it is always read.
    Foursquare is always a local file: its probe is the file's own version, so no download is involved."""
    probes: dict[str, Probe] = {} if overture_input else {"overture": lambda area: overture.latest_release()}
    if fsq_input and Path(fsq_input).exists():
        probes["fsq"] = lambda area: fsq.file_version(Path(fsq_input))
    return probes


# The "may have closed" mark -----------------------------------------------------------------------
# For a person, not a delete: a candidate and a verification_queue item with the `closure` reason
# (the same queue osm.py uses for doubtful places). The place row is not touched. No migration.

FIND_VANISHED_PLACES = """
SELECT s.source_id, p.id::text, p.name,
       (SELECT array_agg(o.source ORDER BY o.source) FROM public.place_sources o
         WHERE o.place_id = p.id AND o.source <> s.source)
FROM public.place_sources s
JOIN public.places h ON h.id = s.place_id
-- A record merged into another is hidden: the mark goes to the record people see.
LEFT JOIN public.merges m ON m.kind = 'place' AND m.merged_id = h.id AND m.undone_at IS NULL
JOIN public.places p ON p.id = COALESCE(m.kept_id, h.id)
WHERE s.source = %(source)s AND s.source_id = ANY(%(ids)s)
  AND p.listing_status <> 'removed' AND p.status <> 'closed_permanently'
"""

ALREADY_WAITING = """
SELECT DISTINCT c.match_id::text
FROM public.candidates c JOIN public.verification_queue q ON q.candidate_id = c.id
WHERE c.kind = 'venue_change' AND c.fields ->> 'type' = 'closure_permanent'
  AND c.evidence ->> 'kind' = 'may_have_closed'
  AND c.match_id = ANY(%(places)s::uuid[]) AND q.state <> 'decided'
"""

INSERT_MARK_CANDIDATE = """
INSERT INTO public.candidates (kind, fields, evidence, source_id, match_id, decision)
VALUES ('venue_change', %(fields)s::jsonb, %(evidence)s::jsonb, %(src)s, %(place)s::uuid, 'queued')
RETURNING id
"""

INSERT_MARK_QUEUE = """
INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by)
VALUES (%(cand)s, ARRAY['closure'], now() + make_interval(days => %(days)s))
"""


def mark_may_have_closed(conn: Any, source: str, vanished: Sequence[str], *, run_id: str, version: str) -> int:
    """Send places that dropped out of a new extract to a person as "may have closed". Returns how
    many were sent. Never deletes or changes a place. A place already waiting is not sent twice."""
    if not vanished:
        return 0
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM public.sources WHERE key = %s", (source,))
        row = cur.fetchone()
        if row is None:
            raise RuntimeError(f"the {source!r} source is missing from public.sources; run the migrations")
        src_id = row[0]
        cur.execute(FIND_VANISHED_PLACES, {"source": source, "ids": list(vanished)})
        found = cur.fetchall()
        if not found:
            return 0
        cur.execute(ALREADY_WAITING, {"places": [r[1] for r in found]})
        waiting = {r[0] for r in cur.fetchall()}
        marked = 0
        for source_id, place_id, name, others in found:
            if place_id in waiting:
                continue
            sentence = f"Not in the new {source} extract ({version}). It may have closed."
            evidence = {
                "kind": "may_have_closed",
                "text": sentence,  # the console reads evidence.text
                "note": sentence,
                "source": source, "source_id": source_id, "version": version, "run_id": run_id,
                "other_sources": others or [],
            }
            cur.execute(INSERT_MARK_CANDIDATE, {
                "fields": json.dumps({"place_id": place_id, "type": "closure_permanent", "name": name}),
                "evidence": json.dumps(evidence),
                "src": src_id, "place": place_id,
            })
            cur.execute(INSERT_MARK_QUEUE, {"cand": cur.fetchone()[0], "days": REVIEW_DAYS})
            waiting.add(place_id)
            marked += 1
    return marked


# The run ------------------------------------------------------------------------------------------

ACCEPT_DRIFT_NEEDS_ONE_SOURCE = (
    "--accept-drift needs exactly one --source, so it cannot let another source past the 5% stop"
)

Marker = Callable[..., int]
Connect = Callable[[], AbstractContextManager[Any]]


@dataclass
class Outcome:
    source: str
    state: str  # not_due | no_importer | skipped | unchanged | ok | accepted | drift | error | dry_run
    freshness: Freshness = "never"
    record: RunRecord | None = None
    diff: Diff = field(default_factory=Diff)
    total: int | None = None
    drift: Drift | None = None
    message: str = ""


def utc_now() -> datetime:
    return datetime.now(UTC)


def run_due(
    *,
    area: str,
    data_dir: Path,
    pullers: Mapping[str, Puller],
    clock: Callable[[], datetime] = utc_now,
    sources: Sequence[str] | None = None,
    force: bool = False,
    reload: bool = False,
    dry_run: bool = False,
    accept_drift: bool = False,
    connect: Connect | None = None,
    marker: Marker = mark_may_have_closed,
    gate: Gate | None = None,
    probes: Mapping[str, Probe] | None = None,
) -> list[Outcome]:
    """Run each source that is due, in order. A dry run pulls and counts but writes nothing.
    `gate` is asked before any request to a source; a reason back means the source is skipped.
    `probes` give a source's current version cheaply; an unchanged version is a good run, not a pull.
    `force` runs a source that is not due but still probes it. `reload` runs it and loads it even if
    its version is unchanged."""
    if connect is None and not dry_run:
        raise ValueError("a database connection is needed unless this is a dry run")
    if accept_drift and len(set(sources or ())) != 1:
        raise ValueError(ACCEPT_DRIFT_NEEDS_ONE_SOURCE)
    log =RunLog(Path(data_dir) / "refresh")
    outcomes: list[Outcome] = []
    for source in ORDER:
        if sources and source not in sources:
            continue
        now = clock()
        last = log.last_good(source, area)
        state = freshness(source, parse_time(last.finished_at) if last else None, now)
        if state == "fresh" and not (force or reload):
            outcomes.append(Outcome(source, "not_due", state, message=_next_due(source, last)))
            continue
        if not SCHEDULE[source].has_importer or source not in pullers:
            outcomes.append(Outcome(source, "no_importer", state, message="due, but no importer given; not run"))
            continue
        try:
            why_stopped = gate(source) if gate else None
        except Exception as exc:  # the switch could not be read: no request, and the run fails as a source
            outcomes.append(_switch_unread(source, area, state, log, now, exc, dry_run=dry_run))
            continue
        if why_stopped:
            outcomes.append(_skipped(source, area, state, log, now, why_stopped, dry_run=dry_run))
            continue
        outcomes.append(_run_one(
            source, area, state, last, log, pullers[source], clock, now,
            dry_run=dry_run, accept_drift=accept_drift, connect=connect, marker=marker,
            probe=(probes or {}).get(source), reload=reload,
        ))
    return outcomes


def _skipped(source: str, area: str, state: Freshness, log: RunLog, now: datetime, why: str, *,
             dry_run: bool) -> Outcome:
    """A stopped source: nothing requested, loaded or marked. Recorded (not dry runs) so the run log shows
    why the data is getting old; it is not a good run, so the timetable does not move."""
    record = RunRecord(uuid.uuid4().hex, source, area, now.isoformat(), now.isoformat(), "skipped", note=why)
    if not dry_run:
        log.append(record)
    return Outcome(source, "skipped", state, record, message=why)


def _switch_unread(source: str, area: str, state: Freshness, log: RunLog, now: datetime, exc: Exception, *,
                   dry_run: bool) -> Outcome:
    """The database did not answer the switch read. Exit 3 (a source failed), never 1 (the drift stop)."""
    why = f"could not read the source switch; nothing requested: {type(exc).__name__}: {exc}"
    record = RunRecord(uuid.uuid4().hex, source, area, now.isoformat(), now.isoformat(), "error", note=why)
    if not dry_run:
        log.append(record)
    return Outcome(source, "error", state, record, message=why)


def _next_due(source: str, last: RunRecord | None) -> str:
    if last is None:
        return "not due"
    next_run = (parse_time(last.finished_at) + SCHEDULE[source].interval).date()
    return f"last ran {last.finished_at[:10]}, due again {next_run}"


def _run_one(
    source: str, area: str, state: Freshness, last: RunRecord | None, log: RunLog, pull: Puller,
    clock: Callable[[], datetime], started: datetime, *, dry_run: bool, accept_drift: bool,
    connect: Connect | None, marker: Marker, probe: Probe | None = None, reload: bool = False,
) -> Outcome:
    run_id = uuid.uuid4().hex
    record = RunRecord(run_id, source, area, started.isoformat(), started.isoformat(), "error")

    def finish(status: str, **changes: Any) -> RunRecord:
        for key, value in {"status": status, "finished_at": clock().isoformat(), **changes}.items():
            setattr(record, key, value)
        if not dry_run:
            log.append(record)
        return record

    try:
        if probe is not None and last is not None and not reload:
            current = probe(area)
            if current == last.version:
                # Same release as the last good run: nothing to download, load, diff or mark.
                note = f"release {current} unchanged; nothing downloaded"
                finish("ok", version=current, total=last.total, last_total=last.total, drift_percent=0.0, note=note)
                return Outcome(source, "unchanged", state, record, Diff(), last.total, None, message=note)
            pull = partial(pull, release=current) if _takes_release(pull) else pull
        pulled = pull(area)
        diff = diff_snapshots(log.load_snapshot(source, area), pulled.snapshot)
        drift = check_drift(last.total if last else None, len(pulled.snapshot))
        facts = {
            "version": pulled.version, "total": drift.total, "last_total": drift.last_total,
            "drift_percent": drift.percent, **diff.counts(),
        }
        if drift.state == "drift":
            note = f"{drift.total:,} places is {drift.percent}% away from the last run's {drift.last_total:,}"
            seen = log.last_drift(source, area) if accept_drift else None
            if not accept_drift:
                finish("drift", note=f"{note}; nothing loaded or marked. Check it, then run with --accept-drift.",
                       **facts)
                return Outcome(source, "drift", state, record, diff, drift.total, drift, message=note)
            refusal = ""
            if seen is None:
                refusal = ": there is no drift record to accept (run once without --accept-drift first)"
            elif check_drift(seen.total, drift.total).state == "drift":  # not within 5% of the checked count
                refusal = f": the drift record a person checked named {seen.total:,} places"
            if refusal:
                finish("drift", note=f"{note}{refusal}; nothing loaded or marked.", **facts)
                return Outcome(source, "drift", state, record, diff, drift.total, drift, message=note + refusal)
        if dry_run:
            return Outcome(source, "dry_run", state, None, diff, drift.total, drift, message="dry run: nothing written")

        if connect is None:  # run_due refuses this earlier; kept so the type is known
            raise ValueError("a database connection is needed unless this is a dry run")
        with connect() as conn:
            note = pulled.apply(conn) if pulled.apply else ""
            marked = marker(conn, source, diff.vanished, run_id=run_id, version=pulled.version)
            conn.commit()
        log.save_snapshot(source, area, pulled.snapshot)
        status = "accepted" if drift.state == "drift" else "ok"
        finish(status, marked=marked, note=note, **facts)
        return Outcome(source, status, state, record, diff, drift.total, drift, message=note)
    except geofabrik.DownloadOff as exc:  # switched off by config: not a failure
        finish("skipped", note=str(exc))
        return Outcome(source, "skipped", state, record, message=str(exc))
    except SourceSkipped as skip:  # switched off or no contact: not an error, no run record, stays due
        return Outcome(source, "skipped", state, message=f"skipped: {skip}")
    except Exception as exc:  # one source failing must not stop the others
        if is_stopped_error(exc):  # the switch was flipped after the download: nothing was written
            finish("skipped", note=f"stopped before the load: {exc}")
            return Outcome(source, "skipped", state, record, message=record.note)
        finish("error", note=f"{type(exc).__name__}: {exc}")
        return Outcome(source, "error", state, record, message=record.note)


def _takes_release(pull: Puller) -> bool:
    """A puller that accepts the probed release, so it does not ask for the release a second time."""
    try:
        return "release" in inspect.signature(pull).parameters
    except (TypeError, ValueError):
        return False


LOADED_STATES = ("ok", "accepted", "unchanged")  # a source that was read and is now current


def exit_code(outcomes: Iterable[Outcome], *, require_load: bool = False) -> int:
    """0 all well. 1 a count drifted more than 5%. 3 a source failed. Drift wins when both.
    With `require_load` (the scheduled job), a run in which no source was loaded or confirmed current is 4:
    every source paused, skipped or not due is a silent stop, and a job that exits 0 would look fresh."""
    outcomes = list(outcomes)
    states = {o.state for o in outcomes}
    if "drift" in states:
        return 1
    if "error" in states:
        return 3
    if require_load and not states.intersection(LOADED_STATES):
        return 4
    return 0


def describe(o: Outcome) -> str:
    own_skip = o.state == "skipped" and o.message.startswith("skipped")  # the puller's own words (Wikidata)
    if o.state in ("not_due", "no_importer", "unchanged") or own_skip:
        return f"{o.source:<9} {o.message}"
    if o.state == "skipped":
        return f"{o.source:<9} SKIPPED: {o.message}"
    if o.state == "error":
        return f"{o.source:<9} FAILED: {o.message}"
    c = o.diff.counts()
    line = (f"{o.source:<9} {o.total:,} places  added {c['added']:,}  changed {c['changed']:,}  "
            f"vanished {c['vanished']:,}")
    if o.state == "drift":
        return f"{line}\n          STOPPED: {o.message}. Nothing was loaded or marked."
    if o.record and o.state in ("ok", "accepted"):
        line += f"  may-have-closed {o.record.marked:,}"
    if o.state == "dry_run":
        line += "  (dry run: nothing written)"
    if o.drift and o.drift.state == "first_run":
        line += "  (first run: this is the baseline)"
    return line
