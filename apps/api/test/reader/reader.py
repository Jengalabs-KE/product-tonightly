"""The real event reader and writer (services/discovery), driven by event-source-orders.test.ts.

One JSON line in is one night: the sources with what each one sends. It is read, cleaned, matched, scored,
stored and written to the test database by the pipeline's own code. One JSON line out says what went wrong,
if anything. The feeds are made up and handed over here, so nothing is fetched from any network.
"""

import json
import os
import sys
import tempfile
from datetime import date, datetime
from pathlib import Path

from discovery.config import CityConfig, Rules, SourceConfig
from discovery.db import connect_postgres
from discovery.fetch import PoliteFetcher, Response
from discovery.models import SourceType
from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.store import Store
from discovery.writer import LiveWriter


def ics(events: list[dict]) -> str:
    out = ["BEGIN:VCALENDAR", "VERSION:2.0"]
    for e in events:
        start = datetime.fromisoformat(e["start"]).strftime("%Y%m%dT%H%M%SZ")
        out += ["BEGIN:VEVENT", f"UID:{e['id']}", f"SUMMARY:{e['title']}", f"DTSTART:{start}", f"LOCATION:{e['venue']}"]
        out += [f"URL:{e['ticket_url']}"] if e.get("ticket_url") else []
        out.append("END:VEVENT")
    return "\r\n".join([*out, "END:VCALENDAR", ""])


def source(s: dict, folder: Path, web: dict[str, tuple[str, str]]) -> SourceConfig:
    """A partner's feed goes through the partner reader and its settings file; any other source is a calendar feed."""
    if s["partner"]:
        web[s["feed"]] = (json.dumps(s["events"]), "application/json")
        settings = folder / f"{s['id'].replace(':', '-')}.json"
        settings.write_text(json.dumps({"partner": s["name"], "format": "json", "feed": s["feed"]}))
        return SourceConfig(s["id"], "partner", SourceType.PARTNER_FEED, "partner-agreement", onboarded=not s["new"],
                            options={"name": s["name"], "agreement": {"ref": "PF-TEST", "signed": date(2026, 1, 1)}, "settings": str(settings)})
    web[s["feed"]] = (ics(s["events"]), "text/calendar")
    return SourceConfig(s["id"], "ical", SourceType.TICKETING, "public-calendar-facts", onboarded=not s["new"],
                        options={"url": s["feed"], "cleared": [{"url": s["feed"], "note": "made-up feed of a test"}]})


def night(url: str, job: dict, folder: Path) -> dict:
    now = datetime.fromisoformat(job["now"])
    web: dict[str, tuple[str, str]] = {}
    # A low bar for publishing: these tests are about where a link comes from, not about scores.
    city = CityConfig(id="nairobi", name="Nairobi", country="KE", timezone="Africa/Nairobi", currency="KES",
                      bbox=(-1.45, 36.65, -1.16, 37.10), areas=[], sources=[source(s, folder, web) for s in job["sources"]],
                      rules=Rules(publish_at=0.5, queue_at=0.1, spot_check_share=0.0))

    def saved(address: str, headers: dict, timeout: float) -> Response:
        text, kind = web.get(address, ("", "text/plain"))
        return Response(url=address, status=200 if address in web else 404, text=text, content_type=kind, final_url=address)

    conn = connect_postgres(url)
    try:
        store, optout = Store(conn=conn), OptOutList()
        writer = LiveWriter(store, city)
        writer.ensure_sources(now)
        writer.load_optouts(optout)
        pulled = writer.pull(now)
        report = run(city, "all", store=store, fetcher=PoliteFetcher(transport=saved, optout=optout, min_interval=0, sleep=lambda s: None),
                     optout=optout, now=now, data_dir=folder, dry_run=False, link_check=False, known_venues=writer.known_venues(),
                     stopped=writer.stopped(), human_only=writer.human_only())
        synced = writer.sync(now, optout)
        ours = {s["id"] for s in job["sources"]}
        errors = [e for e in report.errors if "paused or opted out by staff" not in e and "purged by the kill switch" not in e
                  and "no enabled source matches" not in e]
        return {"errors": errors + pulled.errors + synced.errors, "refused": [list(x) for x in synced.refused],
                "rows": [[r.id, r.decision, r.stored, r.reasons] for r in report.rows if set(r.sources) & ours]}
    finally:
        conn.close()


with tempfile.TemporaryDirectory() as tmp:
    for line in sys.stdin:
        try:
            answer = night(os.environ["READER_DATABASE_URL"], json.loads(line), Path(tmp))
        except Exception as e:  # noqa: BLE001 (the test shows it)
            answer = {"errors": [f"{type(e).__name__}: {e}"], "refused": [], "rows": []}
        print(json.dumps(answer), flush=True)
