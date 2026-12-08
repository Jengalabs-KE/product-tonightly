"""Checks for ops/events/weekly-programmes.csv (rules: ops/events/README.md, "Weekly programmes")."""
import csv
import datetime as dt
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

PATH = Path(__file__).resolve().parents[2] / "events" / "weekly-programmes.csv"
COLUMNS = ["id", "venue", "area", "weekday", "start_time", "title", "price_band", "source", "source_url",
           "date_checked", "robots_txt", "terms_url", "terms_read_on", "active"]
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
# Matched against the host and its subdomains. Names without a known address are matched as substrings.
REFUSED = ["facebook.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "ticketsasa.com", "mookh.com",
           "quicket.co.ke", "hustlesasa.com", "luma.com", "meetup.com", "10times.com", "kws.go.ke",
           "dusit.com", "salsavida.com", "tripadvisor.com", "airbnb.com"]
REFUSED_WORDS = ["eventbrite", "alliancefr", "britishcouncil", "kenyanationaltheatre", "blixen", "nairobi.go.ke",
                 "sarit", "villagemarket", "yayacentre", "gardencity", "angacinema", "westgate", "junction",
                 "thikaroadmall", "prestigeplaza", "thehubkaren"]


def read():
    with PATH.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def refused(url):
    host = (urlsplit(url).hostname or "").lower()
    return any(host == h or host.endswith("." + h) for h in REFUSED) or any(w in host for w in REFUSED_WORDS)


def active_rows():
    return [r for r in read()[1] if r["active"] == "yes"]


def test_columns():
    assert read()[0] == COLUMNS


def test_sixty_rows():
    assert len(active_rows()) == 60


def test_five_per_weekday():
    counts = Counter(r["weekday"] for r in active_rows())
    assert set(counts) <= set(DAYS)
    assert {d: counts[d] for d in DAYS if counts[d] < 5} == {}


def test_every_row_is_complete_and_traceable():
    for r in read()[1]:
        assert all((r[c] or "").strip() for c in COLUMNS), r["id"]
        assert r["id"].startswith("wp-") and r["id"][3:].isdigit(), r["id"]
        assert r["weekday"] in DAYS, r["id"]
        dt.datetime.strptime(r["start_time"], "%H:%M")
        assert r["price_band"] in {"1", "2", "3", "4"}, r["id"]
        assert r["active"] in {"yes", "no"}, r["id"]
        for c in ("date_checked", "terms_read_on"):
            dt.date.fromisoformat(r[c])
        assert r["source_url"].startswith("https://"), r["id"]
        assert not refused(r["source_url"]), r["id"]
        assert r["terms_url"] == "none" or r["terms_url"].startswith("https://"), r["id"]
        if r["terms_url"] != "none":
            assert not refused(r["terms_url"]), r["id"]
        assert r["robots_txt"] == "allowed", r["id"]
        host = (urlsplit(r["source_url"]).hostname or "").lower()
        assert host == r["source"] or host.endswith("." + r["source"]), r["id"]


def test_one_active_value_per_source():
    values = defaultdict(set)
    for r in read()[1]:
        values[r["source"]].add(r["active"])
    assert {s: v for s, v in values.items() if len(v) > 1} == {}


def test_no_duplicates():
    rows = read()[1]
    assert len({r["id"] for r in rows}) == len(rows)
    keys = [tuple(r[c].strip().lower() for c in ("venue", "weekday", "start_time", "title")) for r in rows]
    assert len(set(keys)) == len(keys)


def test_refused_hosts_are_caught():
    assert refused("https://www.facebook.com/x") and refused("https://www.eventbrite.co.uk/e/1")
    assert refused("https://www.dusit.com/x") and refused("https://thehubkaren.com/events/")
    assert not refused("https://www.safaripark-hotel.com/dining/pianobar")
