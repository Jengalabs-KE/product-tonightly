"""One record per place: find places that are in the store twice and join them.

The same venue can be in the store more than once: once per source (an Overture place and an
OpenStreetMap or Foursquare place that the loader did not join on arrival), or twice from one
source. This job reads the live places in an area box and sorts every close pair into one of three:

- merge: clearly the same venue. The merged record is hidden, never deleted, by
  `private.auto_merge_places`; staff can split it again with `admin_merge_undo`.
- ask: maybe the same venue. It goes to the review list (candidates + verification_queue) once.
- leave: not the same venue, or a pair the job must not touch (removed, under a takedown, split
  before, or already on the review list).

The name, distance, category and contact rules are the loader's own (`match.py`). On top of them,
a pair is merged automatically only when nothing about it is in doubt: a `match` verdict, no second
close candidate, no type-word clash ("Sky Bar" / "Sky Restaurant"), no number difference
("Java House 2"), no open/closed clash, and a record to hide that nobody uses (no saves, Takes,
pitches, bookings, claim or venue staff). Three or more copies of one venue all go into one kept
record, so merges never form a chain.

Run: python -m tonightly_ingest.dedupe --area nairobi [--dry-run] [--limit N]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import Counter, defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime

from .areas import AREAS, BBox
from .going_out import SOURCE_CATEGORY
from .match import CLOSED, Pair, Venue, _contact_keys, _Grid, _numbers, _pair, _rank, verdict

CLOSE_GAP = 0.05  # a second candidate whose name score is this close to the best one: ask a person
SAME_SOURCE_M = 30  # two records of one source merge by themselves only this close (or with a unique contact)
STAFF_SOURCE = "staff"  # the job's queue rows are our own checks


@dataclass(frozen=True)
class Place:
    """One record in the store, with what the planner needs to pick the keeper."""

    venue: Venue  # key = the place id; venue.blocked = removed or under a takedown
    created: datetime | str = ""  # older records are kept first
    overture: bool = False  # keyed by Overture: its reloads keep refreshing this record
    used: bool = False  # saves, Takes, pitches, bookings, a claim or venue staff
    holds_merged: bool = False  # other records are already merged into this one
    sources: frozenset[str] = frozenset()  # outside IDs the record holds (overture, osm, fsq)

    @property
    def key(self) -> str:
        return self.venue.key


def keeper_rank(p: Place) -> tuple:
    """Lower is kept: the used or claimed record, then the one keyed by Overture (its reloads keep
    refreshing it), then one that already holds merged records, then the oldest. A record that
    holds merged records is never the one hidden (that would chain merges): a person decides."""
    return (not p.used, not p.overture, not p.holds_merged, str(p.created), p.key)


@dataclass
class Merge:
    kept: str
    merged: str
    score: float
    evidence: dict


@dataclass
class Ask:
    keep: str
    hide: str
    reason: str
    score: float
    evidence: dict

    @property
    def pair_key(self) -> str:
        return pair_key(self.keep, self.hide)


@dataclass
class DedupePlan:
    merges: list[Merge] = field(default_factory=list)
    asks: list[Ask] = field(default_factory=list)
    left: Counter = field(default_factory=Counter)  # reason -> pairs left alone

    def counts(self) -> dict[str, int]:
        left = {f"left_{k}": v for k, v in sorted(self.left.items())}
        return {"merge": len(self.merges), "ask": len(self.asks), **left}


def pair_key(a: str, b: str) -> str:
    """The same text for a pair in either order."""
    return "|".join(sorted((a, b)))


class _Union:
    def __init__(self) -> None:
        self.parent: dict[str, str] = {}

    def find(self, x: str) -> str:
        self.parent.setdefault(x, x)
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def join(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[max(ra, rb)] = min(ra, rb)


def _evidence(p: Pair, reason: str, a: Place, b: Place) -> dict:
    ev = p.evidence()
    ev["reason"] = reason
    ev["names"] = {a.key: a.venue.name, b.key: b.venue.name}
    return ev


def plan(
    places: Iterable[Place],
    *,
    split_pairs: Iterable[str] = (),
    asked_pairs: Iterable[str] = (),
) -> DedupePlan:
    """Sort every close pair of places into merge, ask or leave. Pure: no database.

    `split_pairs` are pairs staff split before (`merges.undone_at` set); `asked_pairs` are pairs
    already on the review list, whatever was decided there. Both are `pair_key` texts, and both
    are left alone: never merged automatically, never asked again.
    """
    places = list(places)
    by_key = {p.key: p for p in places}
    split, asked = set(split_pairs), set(asked_pairs)
    result = DedupePlan()

    # A phone or website proves the same venue only if these two places alone hold it.
    held: Counter[str] = Counter(k for p in places for k in _contact_keys(p.venue))

    def proof(a: Venue, b: Venue) -> bool:
        return any(held[k] == 2 for k in _contact_keys(a) & _contact_keys(b))

    grid = _Grid(p.venue for p in places)
    auto: dict[str, Pair] = {}  # pair key -> a pair that may be merged automatically
    others: dict[str, list[tuple[str, Pair]]] = defaultdict(list)  # place -> its pairs that are not `auto`
    asks: dict[str, Ask] = {}
    tainted: set[str] = set()  # the certain twin of a removed or held place: never merged

    def ask(p: Pair, reason: str) -> None:
        a, b = by_key[p.osm.key], by_key[p.other.key]
        keep, hide = sorted((a, b), key=keeper_rank)
        k = pair_key(a.key, b.key)
        if k not in asks:
            asks[k] = Ask(keep.key, hide.key, reason, round(p.name_score, 3), _evidence(p, reason, a, b))

    weak: dict[str, list[Pair]] = defaultdict(list)
    for a in places:
        for v in grid.near(a.venue):
            if v.key <= a.key:
                continue  # each pair once
            p = _pair(a.venue, v, proof(a.venue, v))
            grade = verdict(p)
            if grade == "none":
                continue
            k = pair_key(a.key, v.key)
            if a.venue.blocked or v.blocked:
                result.left["removed_or_held"] += 1
                if grade == "match":
                    tainted.update(x.key for x in (a.venue, v) if not x.blocked)
                continue
            if k in split:
                result.left["split_before"] += 1
                continue
            if k in asked:
                result.left["already_asked"] += 1
                continue
            if grade == "match":
                if p.type_clash:
                    reason = "type_clash"
                elif _numbers(a.venue.name) != _numbers(v.name):
                    reason = "numbered_branch"
                elif (a.venue.status == CLOSED) != (v.status == CLOSED):
                    reason = "status_conflict"
                elif a.sources & by_key[v.key].sources and p.distance_m > SAME_SOURCE_M and not p.contact:
                    # Two records of one source are more often two real outlets (a food court and
                    # the street outside) than one venue: only a person joins them from afar.
                    reason = "same_source_apart"
                else:
                    auto[k] = p
                    continue
                ask(p, reason)
            else:
                weak[a.key].append(p)
                weak[v.key].append(p)
            others[a.key].append((v.key, p))
            others[v.key].append((a.key, p))

    # Clusters of places joined by pairs that may be merged automatically.
    uf = _Union()
    for p in auto.values():
        if p.osm.key in tainted or p.other.key in tainted:
            result.left["twin_of_removed_or_held"] += 1
            # Still a close candidate: it keeps its partner from being merged blind elsewhere.
            others[p.osm.key].append((p.other.key, p))
            others[p.other.key].append((p.osm.key, p))
            continue
        uf.join(p.osm.key, p.other.key)
    clusters: dict[str, list[str]] = defaultdict(list)
    for key in sorted(uf.parent):
        clusters[uf.find(key)].append(key)

    hidden: set[str] = set()
    for members in clusters.values():
        pairs = {pair_key(x, y): auto.get(pair_key(x, y)) for i, x in enumerate(members) for y in members[i + 1:]}
        clique = all(pairs.values())
        best = {m: max(p.name_score for k, p in pairs.items() if p and m in k.split("|")) for m in members}
        # A second close candidate: another place near one of these that scores nearly as well.
        crowded = any(
            other not in members and p.name_score >= best[m] - CLOSE_GAP
            for m in members for other, p in others[m]
        )
        if not clique or crowded:
            for p in pairs.values():
                if p:
                    ask(p, "two_candidates")
            continue
        ordered = sorted((by_key[m] for m in members), key=keeper_rank)
        keeper = ordered[0]
        for m in ordered[1:]:
            p = pairs[pair_key(keeper.key, m.key)]
            if m.used:
                ask(p, "used_record")
            elif m.holds_merged:
                ask(p, "holds_merged")
            else:
                result.merges.append(Merge(keeper.key, m.key, round(p.name_score, 3),
                                           _evidence(p, "same_venue", keeper, m)))
                hidden.add(m.key)

    # Maybe the same venue: each place's best weak pair goes to a person, once.
    for key in sorted(weak):
        if key in hidden:
            continue
        for p in sorted(weak[key], key=_rank, reverse=True):
            if p.osm.key in hidden or p.other.key in hidden:
                continue
            ask(p, "weak_match")
            break

    result.merges.sort(key=lambda m: (m.kept, m.merged))
    result.asks = sorted(asks.values(), key=lambda a: a.pair_key)
    return result


# Database ----------------------------------------------------------------------------------------

PLACES_SQL = f"""
SELECT p.id::text, p.name, extensions.st_x(p.location::extensions.geometry),
       extensions.st_y(p.location::extensions.geometry), {SOURCE_CATEGORY}, p.status, p.phone, p.website,
       (p.listing_status = 'removed' OR private.admin_takedown_hold('places', p.id) IS NOT NULL) AS blocked,
       p.created_at, p.source_ids ? 'overture' AS overture, private.place_in_use(p.id) AS used,
       EXISTS (SELECT 1 FROM public.merges m
                WHERE m.kind = 'place' AND m.kept_id = p.id AND m.undone_at IS NULL) AS holds_merged,
       -- a place the OSM loader joined to Overture keeps only its Overture key in source_ids: its OSM
       -- link is in place_sources and place_external_ids, so read all three
       ARRAY(SELECT jsonb_object_keys(p.source_ids)
             UNION SELECT s.source FROM public.place_sources s WHERE s.place_id = p.id
             UNION SELECT e.system FROM public.place_external_ids e WHERE e.place_id = p.id) AS sources,
       -- OSM's brand tag, kept in the source's raw facts: the phone and website are the chain's
       EXISTS (SELECT 1 FROM public.place_sources s
                WHERE s.place_id = p.id AND s.source = 'osm'
                  AND (s.raw_facts -> 'tags' ? 'brand' OR s.raw_facts -> 'tags' ? 'brand:wikidata')) AS brand
FROM public.places p
WHERE p.listing_status IN ('live', 'removed')
  AND p.location OPERATOR(extensions.&&) extensions.st_makeenvelope(%s, %s, %s, %s, 4326)::extensions.geography
"""

SPLIT_SQL = "SELECT kept_id::text, merged_id::text FROM public.merges WHERE kind = 'place' AND undone_at IS NOT NULL"

HOLD_DAYS = 7  # a held item is dropped after this many days (admin_queue_decide)

# A pair counts as asked while its item is open, after a reject, and while a hold lasts. A merge
# leaves one live record, so the pair is not planned again anyway. A hold that was dropped is
# planned again.
ASKED_SQL = f"""
SELECT DISTINCT c.evidence ->> 'dedupe_pair'
FROM public.candidates c
LEFT JOIN public.verification_queue q ON q.candidate_id = c.id
WHERE c.kind = 'place' AND c.evidence ? 'dedupe_pair'
  AND (q.state IS DISTINCT FROM 'decided'
       OR c.decision = 'rejected'
       OR (c.decision = 'held' AND q.decided_at > now() - interval '{HOLD_DAYS} days'))
"""

INSERT_CANDIDATE = """
INSERT INTO public.candidates (kind, fields, evidence, source_id, match_id, match_score, decision)
VALUES ('place', %(fields)s::jsonb, %(evidence)s::jsonb, %(src)s, %(keep)s, %(score)s, 'queued')
RETURNING id
"""

INSERT_QUEUE = """
INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by)
VALUES (%(cand)s, %(reasons)s, now() + interval '7 days')
"""


def load_places(conn, bbox: BBox) -> tuple[list[Place], set[str], set[str]]:
    """(places in the box, split pairs, asked pairs)."""
    with conn.cursor() as cur:
        cur.execute(PLACES_SQL, (bbox.min_lng, bbox.min_lat, bbox.max_lng, bbox.max_lat))
        places = [
            Place(Venue(*r[:8], brand=r[14], blocked=r[8]), created=r[9], overture=r[10], used=r[11],
                  holds_merged=r[12], sources=frozenset(r[13] or ()))
            for r in cur.fetchall()
        ]
        cur.execute(SPLIT_SQL)
        split = {pair_key(a, b) for a, b in cur.fetchall()}
        cur.execute(ASKED_SQL)
        asked = {r[0] for r in cur.fetchall() if r[0]}
    return places, split, asked


@dataclass
class RunReport:
    places: int = 0
    planned: dict[str, int] = field(default_factory=dict)
    merged: int = 0
    asked: int = 0
    failed: list[str] = field(default_factory=list)

    def lines(self) -> list[str]:
        out = [f"places read: {self.places}"]
        out += [f"planned {k}: {v}" for k, v in self.planned.items()]
        out += [f"merged: {self.merged}", f"asked: {self.asked}", f"failed: {len(self.failed)}"]
        out += [f"  {f}" for f in self.failed[:20]]
        return out


REASON_TEXT = {
    "type_clash": "the names say different kinds of place",
    "numbered_branch": "the names differ by a number (two branches?)",
    "status_conflict": "one says closed, the other does not",
    "same_source_apart": "two records of one source, too far apart to join by themselves",
    "two_candidates": "another place nearby fits as well",
    "used_record": "people already use both records",
    "holds_merged": "the record to hide already holds merged places",
    "weak_match": "the names or the distance only half fit",
}


def _ask_fields(a: Ask) -> dict:
    """What the queue bench shows as the item's title."""
    names = a.evidence.get("names", {})
    return {"name": f"{names.get(a.keep, a.keep)} / {names.get(a.hide, a.hide)}"}


def _ask_evidence(a: Ask) -> dict:
    names = a.evidence.get("names", {})
    why = REASON_TEXT.get(a.reason, a.reason)
    text = (
        f"Possible duplicate: {names.get(a.keep, a.keep)} (/places/{a.keep}) and "
        f"{names.get(a.hide, a.hide)} (/places/{a.hide}). Why a person looks: {why}. "
        f"Name match {a.evidence.get('name_score')}, {a.evidence.get('distance_m')} m apart."
    )
    return {
        **a.evidence,
        "text": text,
        "url": f"/places/{a.keep}",
        "dedupe_pair": a.pair_key,
        "keep_id": a.keep,
        "hide_id": a.hide,
        "next_step": "Same venue? Merge: keep_id stays, hide_id is hidden (undo with a split). "
                     "Not the same venue? Reject.",
    }


def run(conn, bbox: BBox, *, dry_run: bool = False, limit: int | None = None) -> RunReport:
    """Plan and, unless `dry_run`, act. Writes happen in the caller's transaction; each pair has its
    own savepoint, so one bad pair does not stop the run. The caller commits."""
    places, split, asked = load_places(conn, bbox)
    p = plan(places, split_pairs=split, asked_pairs=asked)
    report = RunReport(places=len(places), planned=p.counts())
    if dry_run:
        return report
    merges = p.merges if limit is None else p.merges[:limit]
    asks = p.asks if limit is None else p.asks[: max(0, limit - len(merges))]
    with conn.cursor() as cur:
        cur.execute("SELECT id FROM public.sources WHERE key = %s", (STAFF_SOURCE,))
        row = cur.fetchone()
        if row is None:
            raise RuntimeError(f"the '{STAFF_SOURCE}' source is missing from public.sources; run the migrations")
        src = row[0]
        for m in merges:
            try:
                with conn.transaction():
                    cur.execute("SELECT private.auto_merge_places(%s, %s, %s::real)", (m.kept, m.merged, m.score))
                report.merged += 1
            except Exception as exc:  # noqa: BLE001 - one bad pair is reported, the run goes on
                report.failed.append(f"merge {m.merged} into {m.kept}: {str(exc).splitlines()[0]}")
        for a in asks:
            try:
                with conn.transaction():
                    cur.execute(INSERT_CANDIDATE, {
                        "evidence": json.dumps(_ask_evidence(a)), "fields": json.dumps(_ask_fields(a)),
                        "src": src, "keep": a.keep, "score": a.score})
                    reasons = ["mid_confidence"] + (["closure"] if a.reason == "status_conflict" else [])
                    cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0], "reasons": reasons})
                report.asked += 1
            except Exception as exc:  # noqa: BLE001
                report.failed.append(f"ask {a.pair_key}: {str(exc).splitlines()[0]}")
    return report


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m tonightly_ingest.dedupe", description=__doc__.splitlines()[0])
    ap.add_argument("--area", required=True, choices=sorted(AREAS))
    ap.add_argument("--dry-run", action="store_true", help="plan only; write nothing and print the counts")
    ap.add_argument("--limit", type=int, default=None, help="act on at most N pairs (merges first)")
    args = ap.parse_args(argv)
    if args.limit is not None and args.limit < 0:
        ap.error("--limit must be 0 or more")
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("DATABASE_URL is not set", file=sys.stderr)
        return 2
    import psycopg

    with psycopg.connect(url) as conn:
        report = run(conn, AREAS[args.area], dry_run=args.dry_run, limit=args.limit)
        if args.dry_run:
            conn.rollback()
        else:
            conn.commit()
    print(("dry run: nothing written\n" if args.dry_run else "") + "\n".join(report.lines()))
    return 1 if report.failed else 0


if __name__ == "__main__":
    sys.exit(main())
