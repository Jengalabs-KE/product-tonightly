"""Checks for ops/events/weekly-programmes.csv (rules: ops/events/README.md, "Terms rule")."""
import csv
import datetime as dt
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

PATH = Path(__file__).resolve().parents[2] / "events" / "weekly-programmes.csv"
COLUMNS = ["id", "venue", "area", "weekday", "start_time", "title", "price_band", "source_url",
           "date_checked", "robots_txt", "terms_url", "terms_read_on"]
DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
# Matched against the host and its subdomains. Names without a known address are matched as substrings.
REFUSED = ["facebook.com", "instagram.com", "tiktok.com", "x.com", "twitter.com", "ticketsasa.com", "mookh.com",
           "quicket.co.ke", "hustlesasa.com", "luma.com", "meetup.com", "10times.com", "kws.go.ke"]
REFUSED_WORDS = ["eventbrite", "alliancefr", "britishcouncil", "kenyanationaltheatre", "blixen", "nairobi.go.ke",
                 "sarit", "villagemarket", "yayacentre", "gardencity", "angacinema", "westgate", "junction",
                 "thikaroadmall", "prestigeplaza"]


def read():
    with PATH.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames, list(reader)


def refused(url):
    host = (urlsplit(url).hostname or "").lower()
    return any(host == h or host.endswith("." + h) for h in REFUSED) or any(w in host for w in REFUSED_WORDS)


def test_columns():
    assert read()[0] == COLUMNS


def test_sixty_rows():
    assert len(read()[1]) == 60


def test_five_per_weekday():
    counts = Counter(r["weekday"] for r in read()[1])
    assert set(counts) <= set(DAYS)
    assert {d: counts[d] for d in DAYS if counts[d] < 5} == {}


def test_every_row_is_complete_and_traceable():
    for r in read()[1]:
        assert all(r[c].strip() for c in COLUMNS), r["id"]
        dt.datetime.strptime(r["start_time"], "%H:%M")
        for c in ("date_checked", "terms_read_on"):
            dt.date.fromisoformat(r[c])
        for c in ("source_url", "terms_url"):
            assert r[c].startswith("https://"), r["id"]
            assert not refused(r[c]), r["id"]
        assert r["robots_txt"] == "allowed", r["id"]


def test_no_duplicates():
    rows = read()[1]
    assert len({r["id"] for r in rows}) == len(rows)
    keys = [tuple(r[c].strip().lower() for c in ("venue", "weekday", "start_time", "title")) for r in rows]
    assert len(set(keys)) == len(keys)


def test_refused_hosts_are_caught():
    assert refused("https://www.facebook.com/x") and refused("https://www.eventbrite.co.uk/e/1")
    assert not refused("https://thehubkaren.com/events/")
