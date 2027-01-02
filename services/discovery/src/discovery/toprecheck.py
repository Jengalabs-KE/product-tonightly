"""Re-check the most-viewed places on a schedule (plan/13, B26b-lite: "re-check of the top 300").

People look at a few hundred places far more than the rest, so those pages are checked every week
whatever their own re-check date says. Each check goes through the change checks first (a conditional
request with the ETag and Last-Modified we kept, then a hash of the page's main text): an unchanged
page is logged "unchanged" and read no further. Only a changed page is looked at for closure words,
and a place that looks closed goes to a person; a venue is never closed automatically.
The place's facts get a new date only when the page is still the page they were read from.

Views come from the warehouse mart (`mart_place_momentum.views`, summed over the last weeks). The
discovery role reads only the three columns it needs (services/discovery/sql/002). The job never sees
who viewed what. Offline, or before the mart has rows, a ranking can be passed in directly.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Iterable

from .budget import BudgetSpent
from .clearance import NotCleared
from .fetch import FetchError, ReadRecently, SourceBlocked
from .freshness import RecheckResult, date_of_facts, detect_place_status, next_check_at, recheck_url
from .models import Decision, Place
from .optout import OptOutList
from .pages import PageStates, read_time
from .scoring import Verdict

TOP_LIMIT = 300  # the job never re-checks more than this many places in one go


@dataclass
class TopRecheckReport:
    selected: int = 0
    counts: dict[str, int] = field(default_factory=dict)
    results: list[RecheckResult] = field(default_factory=list)
    views_from: str = ""

    def add(self, r: RecheckResult) -> None:
        self.results.append(r)
        key = r.action.split(":")[0]
        self.counts[key] = self.counts.get(key, 0) + 1

    def as_dict(self) -> dict:
        return {"selected": self.selected, "views_from": self.views_from, **self.counts}


def most_viewed_places(db, now: datetime, weeks: int = 4, limit: int = TOP_LIMIT) -> tuple[list[tuple[str, int]], str]:
    """Place ids by views over the last `weeks` weeks, most viewed first (Postgres, the warehouse mart).
    Returns ([], reason) when the mart cannot be read (no grant yet, no mart): the job then has nothing to do."""
    if not db.is_pg:
        return [], "no warehouse mart in a local store: pass a ranking instead"
    since = (now.date() - timedelta(weeks=weeks)).isoformat()
    try:
        with db.savepoint("top_views"):
            rows = db.execute(
                """select place_id::text, sum(views)::bigint from mart_place_momentum where week >= ?
                    group by place_id having sum(views) > 0 order by 2 desc, 1 limit ?""",
                (since, min(int(limit), TOP_LIMIT))).fetchall()
    except Exception as e:  # noqa: BLE001 (permission or a missing mart: nothing to re-check, said in the report)
        return [], f"views not readable: {type(e).__name__}"
    return [(r[0], int(r[1])) for r in rows], "mart_place_momentum"


def select_top(store, ranking: Iterable[tuple[str, int]], limit: int = TOP_LIMIT) -> list[Place]:
    """The live places behind the ranking, most viewed first, at most `limit` (never more than 300).

    A ranking entry is a listing's place id (Postgres: `discovery_items.listing_id`) or a discovery item id."""
    limit = max(0, min(int(limit), TOP_LIMIT))
    out: list[Place] = []
    seen: set[str] = set()
    for place_id, _views in ranking:
        if len(out) >= limit:
            break
        if store.db.is_pg:
            row = store.db.execute(
                """select id from discovery_items where kind = 'place' and visibility = 'live'
                     and (id = ? or (listing_table = 'places' and listing_id::text = ?)) limit 1""",
                (place_id, place_id)).fetchone()
        else:
            row = store.db.execute(
                "select id from discovery_items where kind = 'place' and visibility = 'live' and id = ?", (place_id,)).fetchone()
        if not row or row[0] in seen:
            continue
        item = store.item(row[0])
        if isinstance(item, Place):
            seen.add(row[0])
            out.append(item)
    return out


def run_top_recheck(store, fetcher, pages: PageStates, optout: OptOutList, now: datetime,
                    places: list[Place], gate=None) -> TopRecheckReport:
    """Re-check each place's own website through the change checks. Unchanged pages stop at the check. An address
    nobody opened and found to be the place's own is not read.
    `gate` (clearance.VenueGate): a website only venue-page sources vouch for is read only when cleared,
    redirect hops included; otherwise it is skipped, named, and looked at again in a week."""
    rep = TopRecheckReport(selected=len(places))
    for item in places[:TOP_LIMIT]:
        url = recheck_url(item, store)
        before = str(item.status)
        if url is None or optout.url_blocked(url):
            rep.add(RecheckResult(item.id, item.display_name, url, None, before, before, "skipped"))
            continue
        why = gate.why_not(item, url) if gate is not None else None
        if why:
            rep.add(RecheckResult(item.id, item.display_name, url, None, before, before, f"skipped: not cleared ({why})"))
            store.update_item(item, now, next_check_at=now + timedelta(days=7))
            continue
        src = next((s.source for s in item.sources), None) or "top_recheck"
        try:
            state, resp = pages.check(gate.fetcher_for(item, fetcher) if gate is not None else fetcher, src, url, now)
        except BudgetSpent:
            break  # tonight's page budget for the job is used: the rest wait for the next run
        except NotCleared as e:  # a redirect hop left the cleared pages
            rep.add(RecheckResult(item.id, item.display_name, url, None, before, before, f"skipped: not cleared ({e.why})"))
            store.update_item(item, now, next_check_at=now + timedelta(days=7))
            continue
        except ReadRecently as e:
            rep.add(RecheckResult(item.id, item.display_name, url, None, before, before,
                                  f"not looked up again: read {e.last.minutes} min ago"))
            store.update_item(item, now, next_check_at=e.last.again_at)
            continue
        except (SourceBlocked, FetchError) as e:
            rep.add(RecheckResult(item.id, item.display_name, url, None, before, before, f"error: {e}"))
            continue
        seen_at = read_time(resp, now)
        item.last_checked = date_of_facts(store, pages, item, url, resp, seen_at)
        if state != "changed":
            # The change check stopped here: nothing a person would see is different.
            rep.add(RecheckResult(item.id, item.display_name, url, 304 if state == "not_modified" else 200,
                                  before, before, "unchanged"))
            store.update_item(item, now, next_check_at=next_check_at(item, now), stale=False, checked_at=seen_at)
            store.record_recheck(item.id, seen_at, url, 304 if state == "not_modified" else 200, before, False)
            continue
        detected = detect_place_status(resp.status, resp.text or "")
        action, after = "checked", before
        cols: dict = {"next_check_at": next_check_at(item, now), "stale": False, "checked_at": seen_at}
        if detected and detected != item.status:
            action, after = "queued", f"{before} (reported {detected})"  # a person decides; never auto-closed
            cols.update(visibility="pending", decision="queue", human_resolved=False)
        rep.add(RecheckResult(item.id, item.display_name, url, resp.status, before, after, action))
        store.update_item(item, now, **cols)
        store.record_recheck(item.id, seen_at, url, resp.status, after, action == "queued")
        store.history(item.id, now, "top_recheck", {"url": url, "http_status": resp.status, "after": after,
                                                    "action": action})
        if action == "queued":
            store.enqueue(item, Verdict(Decision.QUEUE, 0.0, {}, {}, [f"top-300 re-check: {after}"]), now)
    store._commit()
    return rep


def last_run(db) -> datetime | None:
    """When the job last checked a page (its page states carry their own parser mark)."""
    from .pages import RECHECK_PARSER

    row = db.execute("select max(checked_at) from discovery_page_state where parser_version = ?",
                     (RECHECK_PARSER,)).fetchone()
    if not row or not row[0]:
        return None
    v = row[0]
    return v if isinstance(v, datetime) else datetime.fromisoformat(str(v))


def is_due(db, now: datetime, every_days: int = 7) -> bool:
    last = last_run(db)
    # A little slack, so a weekly job that ran at 01:10 is due again at 01:00 a week later.
    return last is None or now - last >= timedelta(days=every_days) - timedelta(hours=6)
