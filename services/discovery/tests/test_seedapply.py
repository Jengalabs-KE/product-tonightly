"""Seed apply (pex11): the offline step that turns the feed seed list and the finder's approved rows into the
city's feed and markup lists. Every test runs under the suite's network guard (conftest.no_network) and writes
only into `tmp_path`; the live files are only read."""

from __future__ import annotations

import ast
import difflib
import json
import os
import re
import shutil
import tomllib
from pathlib import Path

import pytest

from discovery import seedapply
from discovery.config import CONFIG_DIR, load_city
from discovery.optout import OptOutList
from discovery.seedapply import (
    BEGIN_MARK,
    END_MARK,
    address_key,
    apply_seeds,
    choose_sources,
    load_finder_rows,
    load_seed_rows,
    main,
    render_city_file,
    render_markup_seeds,
    web_address,
)

FIX = Path(__file__).parent / "fixtures" / "seedapply"
SEED_CSV = FIX / "seed-list.csv"
PROPOSAL = FIX / "finder-proposal.json"
UNTOUCHED = FIX / "finder-untouched.json"
OPTOUT = FIX / "optout.json"
REAL_CSV = Path(__file__).resolve().parents[3] / "ops" / "sources" / "event-feeds.csv"
HELD = {"ticketsasa.com"}


@pytest.fixture
def config(tmp_path) -> Path:
    """A copy of the fixture config folder (cities/ and seeds/) to write into."""
    dest = tmp_path / "config"
    shutil.copytree(FIX / "config", dest)
    return dest


def city_text(config: Path) -> str:
    return (config / "cities" / "nairobi.toml").read_text()


def seeds_text(config: Path) -> str:
    return (config / "seeds" / "nairobi-jsonld-proposed.txt").read_text()


def choose(seed_rows=None, finder_rows=None, optout=None, held=HELD):
    seed_rows = load_seed_rows(SEED_CSV) if seed_rows is None else seed_rows
    return choose_sources(seed_rows, finder_rows or [], optout or OptOutList.load(OPTOUT), held)


def urls_of(chosen, which):
    return [c.url for c in chosen if c.list == which]


def reason_of(left, name):
    return next(l.reason for l in left if l.source_name == name)


def finder_rows():
    return load_finder_rows(PROPOSAL)


def snapshot(config: Path) -> dict[str, bytes]:
    return {str(p.relative_to(config)): p.read_bytes() for p in sorted(config.rglob("*")) if p.is_file()}


# ---------------------------------------------------------------- the inputs

def test_seed_rows_with_no_feed_address_are_skipped_and_counted():
    skipped: list = []
    rows = load_seed_rows(SEED_CSV, skipped)
    assert [s["source_name"] for s in skipped] == ["No Feed Row"]
    assert "No Feed Row" not in [r["source_name"] for r in rows]
    assert len(rows) == 17
    assert rows[0]["source_name"] == "Calendar One"  # file order


def test_finder_file_is_optional_and_must_be_a_proposal(tmp_path):
    assert load_finder_rows(None) == []
    assert load_finder_rows(tmp_path / "nope.json") == []
    wrong = tmp_path / "wrong.json"
    wrong.write_text(json.dumps({"kind": "something-else", "rows": []}))
    with pytest.raises(ValueError, match="seed-proposal"):
        load_finder_rows(wrong)
    broken = tmp_path / "broken.json"
    broken.write_text("{not json")
    with pytest.raises(ValueError):
        load_finder_rows(broken)


# ---------------------------------------------------------------- the rules

def test_finder_row_needs_approval():
    chosen, left = choose(finder_rows=finder_rows())
    got = {c.source_name for c in chosen if c.origin == "finder"}
    assert "Finder Yes" in got  # approved: true and switch: on
    assert "Finder Not Approved" not in got  # approved: false
    assert reason_of(left, "Finder Not Approved") == "not approved"


def test_off_or_loose_approval_is_never_added():
    chosen, left = choose(finder_rows=finder_rows())
    got = {c.source_name for c in chosen}
    for name in ("Finder Off", "Finder String True", "Finder Number One", "Finder No Key", "Finder Loose Switch"):
        assert name not in got, name
    assert "switch is not 'on'" in reason_of(left, "Finder Off")
    assert "switch is not 'on'" in reason_of(left, "Finder Loose Switch")  # "ON" is not "on"
    for name in ("Finder String True", "Finder Number One", "Finder No Key"):  # "true", 1 and no key do not count
        assert reason_of(left, name) == "not approved"
    # approved true but the switch is the string "true" or 1: also not on
    rows = [dict(finder_rows()[0], switch=v) for v in ("true", 1, True, None, "")]
    chosen, _ = choose(finder_rows=rows)
    assert not [c for c in chosen if c.origin == "finder"]


def test_untouched_proposal_adds_nothing():
    rows = load_finder_rows(UNTOUCHED)
    assert len(rows) == 4 and all(r["switch"] == "off" and r["approved"] is False for r in rows)
    chosen, left = choose(finder_rows=rows)
    assert [c for c in chosen if c.origin == "finder"] == []
    assert sum(1 for l in left if l.origin == "finder") == 4
    # and the same through apply_seeds: the lists are the seed list's alone
    with_finder = choose(finder_rows=rows)[0]
    assert with_finder == choose()[0]


def test_robots_not_allowed_is_left_out():
    chosen, left = choose(finder_rows=finder_rows())
    names = {c.source_name for c in chosen}
    for name in ("Blocked Feed", "Other Host Feed", "Finder Disallowed"):
        assert name not in names
        assert "robots.txt result is not 'allowed'" in reason_of(left, name)
    assert "not checked (another host)" in reason_of(left, "Other Host Feed")
    # the seed list's own `switch` column is not read: every row there is `off` and rows are still used
    assert "Calendar One" in names


def test_refused_optout_held_and_no_parser_hosts():
    chosen, left = choose()
    names = {c.source_name for c in chosen}
    assert reason_of(left, "Social Feed").startswith("social-host")
    assert reason_of(left, "Google Calendar").startswith("google-host")
    assert reason_of(left, "Opted Out Venue").startswith("opted out")
    assert reason_of(left, "Held Ticket Site").startswith("held ticket host")
    assert "meetup" in reason_of(left, "No Parser Site")
    for n in ("Social Feed", "Google Calendar", "Opted Out Venue", "Held Ticket Site", "No Parser Site"):
        assert n not in names
    # the held hosts come from the city file when a folder is named instead of a set of hosts
    config_dir = FIX / "config"
    chosen2, left2 = choose_sources(load_seed_rows(SEED_CSV), [], OptOutList.load(OPTOUT), config_dir)
    assert chosen2 == chosen and left2 == left
    # a social host named only in site_url is refused too, and an opted-out URL prefix blocks the page below it
    rows = [
        {"source_name": "A", "site_url": "https://www.tiktok.com/@x", "feed_url": "https://feed-a.example/feed/",
         "feed_type": "rss", "robots_status": "allowed"},
        {"source_name": "B", "site_url": "https://b.example", "feed_url": "https://finder-no.example/feed/exact-page/sub",
         "feed_type": "rss", "robots_status": "allowed"},
    ]
    chosen3, left3 = choose(seed_rows=rows)
    assert chosen3 == []
    assert reason_of(left3, "A").startswith("social-host") and reason_of(left3, "B").startswith("opted out")


def test_optout_added_later_removes_source(tmp_path, config):
    optout = tmp_path / "optout.json"
    optout.write_text(json.dumps({"domains": [], "urls": []}))
    apply_seeds(SEED_CSV, None, config, optout, write=True)
    assert "https://www.feed-one.example/feed/" in city_text(config)
    optout.write_text(json.dumps({"domains": ["feed-one.example"], "urls": []}))  # a takedown arrives
    report = apply_seeds(SEED_CSV, None, config, optout, write=True)
    assert "feed-one.example" not in city_text(config)
    assert report.changed
    assert any(l.source_name == "Feed One" and l.reason.startswith("opted out") for l in report.left_out)
    # the opt-out list comes from the file the caller names: a missing file means nothing is opted out
    apply_seeds(SEED_CSV, None, config, tmp_path / "missing.json", write=True)
    assert "https://www.feed-one.example/feed/" in city_text(config)


def test_types_route_to_the_right_list():
    chosen, left = choose(finder_rows=finder_rows())
    assert urls_of(chosen, "ical") == [
        "https://calendar-one.example/events.ics",
        "https://webcal-one.example/cal.ics",  # webcal:// became https://
        "https://finder-cal.example/events.ics",
    ]
    assert urls_of(chosen, "rss") == [
        "https://www.feed-one.example/feed/",
        "https://atom-one.example/atom.xml",  # atom goes with rss
        "https://finder-atom.example/atom.xml",
        "https://finder-yes.example/feed/",
    ]
    assert urls_of(chosen, "markup") == [
        "https://markup-one.example/events",
        "https://hand-kept.example/events/",
        "https://finder-markup.example/whats-on",
    ]
    assert reason_of(left, "Sitemap One").startswith("no reader for this type yet")
    assert reason_of(left, "Json Feed").startswith("no reader for this type yet")
    assert reason_of(left, "Ftp Feed") == "not a web address"
    assert not any(u.startswith("webcal") for c in chosen for u in [c.url])


def test_web_address_and_address_key():
    assert web_address("webcal://x.example/a.ics") == "https://x.example/a.ics"
    assert web_address("WEBCALS://x.example/a.ics") == "https://x.example/a.ics"
    assert web_address(" http://x.example/a ") == "http://x.example/a"
    for bad in ("ftp://x.example/a", "mailto:a@b.example", "https://", "x.example/a", "", None, 5, "https://x.example/a b",
                "https://x.example:99999/a"):
        assert web_address(bad) is None, bad
    keys = {address_key(u) for u in ("https://Feed.Example/a/", "https://www.feed.example/a", "https://FEED.example/a#top")}
    assert len(keys) == 1
    assert address_key("https://x.example/a?ical=1") != address_key("https://x.example/a")  # the query is part of it
    assert address_key("https://x.example/A") != address_key("https://x.example/a")  # the path keeps its case


def test_same_address_is_one_source():
    chosen, left = choose(finder_rows=finder_rows())
    feed_one = [c for c in chosen if address_key(c.url) == address_key("https://feed-one.example/feed/")]
    assert len(feed_one) == 1 and feed_one[0].source_name == "Feed One"  # first row wins
    assert reason_of(left, "Feed One Again").startswith("same address as an earlier row")
    # the seed-list row wins over a finder row for the same address
    winner = [c for c in chosen if address_key(c.url) == address_key("https://calendar-one.example/events.ics")]
    assert [(c.source_name, c.origin) for c in winner] == [("Calendar One", "seed-list")]
    assert reason_of(left, "Finder Copy Of Calendar One").startswith("same address as an earlier row")
    # the same address in two lists (an .ics named as rss) is still one source
    rows = [
        {"source_name": "X", "site_url": "https://x.example", "feed_url": "https://x.example/f", "feed_type": "ical", "robots_status": "allowed"},
        {"source_name": "Y", "site_url": "https://x.example", "feed_url": "https://www.x.example/f/", "feed_type": "rss", "robots_status": "allowed"},
    ]
    chosen2, _ = choose(seed_rows=rows)
    assert [(c.source_name, c.list) for c in chosen2] == [("X", "ical")]


# ---------------------------------------------------------------- the files

def named_key_line(line: str) -> bool:
    s = line.strip()
    return bool(re.match(r"^(urls\s*=|enabled\s*=|\]$|\"[^\"]*\",$)", s)) or s == ""


def test_city_file_still_loads_and_only_named_keys_change(config):
    old = city_text(config)
    report = apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    new = city_text(config)
    assert report.written and report.changed
    # the new file loads, with the chosen urls in order, and both feed sources off
    city = load_city("nairobi", config)
    assert city.source("ical:venues").options["urls"] == [
        "https://calendar-one.example/events.ics", "https://webcal-one.example/cal.ics", "https://finder-cal.example/events.ics"]
    assert city.source("rss:organisers").options["urls"] == [
        "https://www.feed-one.example/feed/", "https://atom-one.example/atom.xml",
        "https://finder-atom.example/atom.xml", "https://finder-yes.example/feed/"]
    assert city.source("ical:venues").enabled is False and city.source("rss:organisers").enabled is False
    assert city.source("jsonld:seeds").enabled is True  # not touched: it never had the key
    # line by line: every changed line is one of the named keys
    changed = [l for l in difflib.ndiff(old.split("\n"), new.split("\n")) if l[:2] in ("- ", "+ ")]
    assert changed and all(named_key_line(l[2:]) for l in changed), changed
    # comments, other sources and key order are as they were
    assert "# Venue and organiser .ics feeds (fixture: an old list over three lines, to be replaced)." in new
    assert "enabled = false   # fixture: this one starts switched on" in new  # set, comment kept
    before, after = tomllib.loads(old), tomllib.loads(new)
    for b, a in zip(before["sources"], after["sources"]):
        if b["id"] in ("ical:venues", "rss:organisers"):
            assert [k for k in a if k not in ("urls", "enabled")] == [k for k in b if k not in ("urls", "enabled")]
        else:
            assert a == b
    assert [s["id"] for s in before["sources"]] == [s["id"] for s in after["sources"]]
    assert {k: v for k, v in before.items() if k != "sources"} == {k: v for k, v in after.items() if k != "sources"}
    # the jsonld:seeds table is byte for byte the same text
    tail = lambda t: t[t.index('id = "jsonld:seeds"'):]
    assert tail(new) == tail(old)
    # enabled = false is added where it was missing (ical:venues), after `cadence`
    assert 'cadence = "nightly"\nenabled = false\n# Venue and organiser' in new


def test_render_city_file_empty_lists_and_errors():
    text = (FIX / "config" / "cities" / "nairobi.toml").read_text()
    out = render_city_file(text, [], [])
    data = tomllib.loads(out)
    got = {s["id"]: s for s in data["sources"]}
    assert got["ical:venues"]["urls"] == [] and got["rss:organisers"]["urls"] == []
    assert got["ical:venues"]["enabled"] is False and got["rss:organisers"]["enabled"] is False
    assert render_city_file(out, [], []) == out  # the same input twice: no change
    with pytest.raises(ValueError, match="ical:venues"):
        render_city_file(text.replace('id = "ical:venues"', 'id = "ical:other"'), [], [])
    with pytest.raises(ValueError, match="urls"):
        render_city_file(re.sub(r"urls = \[\]\n", "", text), [], [])
    # a url with a quote in it cannot break the file
    odd = render_city_file(text, ['https://x.example/a"b\\c'], [])
    assert tomllib.loads(odd)["sources"][1]["urls"] == ['https://x.example/a"b\\c']


def test_markup_seed_block_keeps_hand_lines(config):
    old = seeds_text(config)
    apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    new = seeds_text(config)
    lines = new.split("\n")
    # hand-kept lines and comments outside the block are as they were
    assert lines[:4] == old.split("\n")[:4]
    assert "https://hand-kept.example/events" in lines
    assert "# Another hand-kept comment after the block." in lines
    # one generated block, the old generated line gone, the hand-kept url not repeated inside it
    assert lines.count(BEGIN_MARK) == 1 and lines.count(END_MARK) == 1
    block = lines[lines.index(BEGIN_MARK) + 1: lines.index(END_MARK)]
    assert block == ["https://markup-one.example/events", "https://finder-markup.example/whats-on"]
    assert "old-generated.example" not in new
    assert not any("hand-kept.example" in l for l in block)


def test_render_markup_seeds_first_run_and_errors():
    first = render_markup_seeds("# hand\nhttps://a.example/x\n", ["https://b.example/y", "https://www.a.example/x/"])
    assert first == f"# hand\nhttps://a.example/x\n{BEGIN_MARK}\nhttps://b.example/y\n{END_MARK}\n"
    assert render_markup_seeds(first, ["https://b.example/y", "https://www.a.example/x/"]) == first
    assert render_markup_seeds("", ["https://b.example/y"]) == f"{BEGIN_MARK}\nhttps://b.example/y\n{END_MARK}\n"
    assert render_markup_seeds("no newline at the end", []) == f"no newline at the end\n{BEGIN_MARK}\n{END_MARK}\n"
    for broken in (f"{BEGIN_MARK}\n", f"{END_MARK}\n{BEGIN_MARK}\n", f"{BEGIN_MARK}\n{END_MARK}\n{BEGIN_MARK}\n{END_MARK}\n"):
        with pytest.raises(ValueError):
            render_markup_seeds(broken, [])


def test_missing_markup_file_is_created_with_a_header(config):
    (config / "seeds" / "nairobi-jsonld-proposed.txt").unlink()
    apply_seeds(SEED_CSV, None, config, OPTOUT, write=True)
    text = seeds_text(config)
    assert text.startswith("# Proposed seed pages")
    assert BEGIN_MARK in text and "https://markup-one.example/events" in text
    assert not (config / "seeds" / "nairobi-jsonld.txt").exists()  # the live hand-kept file is never created or touched


def test_rerun_changes_nothing(config):
    first = apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    assert first.changed
    snap = snapshot(config)
    stamps = {p: p.stat().st_mtime_ns for p in config.rglob("*") if p.is_file()}
    second = apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    assert second.changed is False and second.changed_files == []
    assert snapshot(config) == snap  # not a byte
    assert {p: p.stat().st_mtime_ns for p in config.rglob("*") if p.is_file()} == stamps  # not even touched


def test_finder_row_order_does_not_change_the_lists(tmp_path, config):
    rows = finder_rows()
    flipped = json.loads(PROPOSAL.read_text())
    flipped["rows"] = list(reversed(rows))
    other = tmp_path / "flipped.json"
    other.write_text(json.dumps(flipped))
    second = tmp_path / "config2"
    shutil.copytree(FIX / "config", second)
    apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    apply_seeds(SEED_CSV, other, second, OPTOUT, write=True)
    assert snapshot(config) == snapshot(second)


def test_removed_row_leaves_the_lists(tmp_path, config):
    apply_seeds(SEED_CSV, None, config, OPTOUT, write=True)
    assert "feed-one.example" in city_text(config) and "markup-one.example" in seeds_text(config)
    kept = [l for l in SEED_CSV.read_text().splitlines(keepends=True)
            if not l.startswith(("Feed One,", "Markup One,", "Hand Kept Venue,", "Calendar One,"))]
    smaller = tmp_path / "smaller.csv"
    smaller.write_text("".join(kept))
    report = apply_seeds(smaller, None, config, OPTOUT, write=True)
    assert report.changed
    assert "feed-one.example" not in city_text(config) and "calendar-one.example" not in city_text(config)
    assert "markup-one.example" not in seeds_text(config)
    assert "https://hand-kept.example/events" in seeds_text(config).split("\n")  # a hand-kept line stays
    assert "https://atom-one.example/atom.xml" in city_text(config)  # the others stay


def test_failed_apply_changes_no_file(config):
    city_file = config / "cities" / "nairobi.toml"
    text = city_file.read_text()
    broken = re.sub(r'\[\[sources\]\]\nid = "rss:organisers".*?(?=\[\[sources\]\])', "", text, flags=re.S)
    assert 'id = "rss:organisers"' not in broken
    city_file.write_text(broken)
    before, names = snapshot(config), sorted(os.listdir(config / "cities")) + sorted(os.listdir(config / "seeds"))
    with pytest.raises(ValueError, match="rss:organisers"):
        apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    assert snapshot(config) == before
    assert sorted(os.listdir(config / "cities")) + sorted(os.listdir(config / "seeds")) == names  # no temp file left


def test_failed_replace_puts_the_first_file_back(config, monkeypatch):
    before = snapshot(config)
    real, calls = os.replace, []

    def flaky(src, dst):
        calls.append(dst)
        if len(calls) == 2:
            raise OSError("disk full")
        return real(src, dst)

    monkeypatch.setattr(seedapply.os, "replace", flaky)
    with pytest.raises(OSError):
        apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    assert len(calls) == 2
    assert snapshot(config) == before  # the first file was put back, no temp file is left


def test_new_city_file_is_checked_before_it_is_put_in_place(config, monkeypatch):
    before = snapshot(config)

    def refuse(city, config_dir=None):
        if city.startswith("."):  # the temporary copy
            raise ValueError("does not load")
        return load_city(city, config_dir)

    monkeypatch.setattr(seedapply, "load_city", refuse)
    with pytest.raises(ValueError, match="does not load"):
        apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    assert snapshot(config) == before


def test_dry_run_writes_nothing(config, tmp_path, capsys):
    before = snapshot(config)
    report = apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT)  # write defaults to False
    assert report.changed and report.written is False
    assert snapshot(config) == before
    code = main(["--seed-list", str(SEED_CSV), "--proposal", str(PROPOSAL), "--city", "nairobi",
                 "--config-dir", str(config), "--optout", str(OPTOUT)])
    out = capsys.readouterr().out
    assert code == 0 and "dry run" in out and "chosen:" in out and "Feed One Again" in out
    assert "enabled = false" in out  # says no source was turned on
    assert snapshot(config) == before
    # --write writes
    assert main(["--seed-list", str(SEED_CSV), "--city", "nairobi", "--config-dir", str(config), "--optout", str(OPTOUT), "--write"]) == 0
    assert snapshot(config) != before
    assert "written:" in capsys.readouterr().out


def test_main_reports_a_failure_and_changes_nothing(config, capsys):
    city_file = config / "cities" / "nairobi.toml"
    city_file.write_text(city_file.read_text().replace('id = "ical:venues"', 'id = "ical:gone"'))
    before = snapshot(config)
    code = main(["--seed-list", str(SEED_CSV), "--config-dir", str(config), "--optout", str(OPTOUT), "--write"])
    assert code == 2 and "nothing changed" in capsys.readouterr().out
    assert snapshot(config) == before


# ---------------------------------------------------------------- the real files

def real_sources():
    city = load_city("nairobi")
    return choose_sources(load_seed_rows(REAL_CSV), [], OptOutList(), city)


def test_real_seed_list_gives_40_or_more_sources():
    chosen, left = real_sources()
    assert len(chosen) >= 40
    urls = {address_key(c.url) for c in chosen}
    disallowed = [r for r in load_seed_rows(REAL_CSV) if r["robots_status"] == "disallowed"]
    assert len(disallowed) == 2  # Business Today and Ghafla
    for r in disallowed:
        assert address_key(r["feed_url"]) not in urls
        assert any(l.source_name == r["source_name"] and "robots.txt" in l.reason for l in left)
    assert len(chosen) + len(left) == len(load_seed_rows(REAL_CSV))


def test_live_city_file_loads_with_the_generated_lists():
    city = load_city("nairobi")  # the live file: it raises if any url names a site we never read
    ical, rss = city.source("ical:venues"), city.source("rss:organisers")
    chosen, _ = real_sources()
    assert ical.options["urls"] == [c.url for c in chosen if c.list == "ical"] and len(ical.options["urls"]) == 2
    assert rss.options["urls"] == [c.url for c in chosen if c.list == "rss"] and len(rss.options["urls"]) >= 40
    assert ical.enabled is False and rss.enabled is False  # nothing reads a feed before decision 3
    # jsonld:seeds is untouched: still on its one hand-kept line
    jsonld = city.source("jsonld:seeds")
    assert jsonld.options["seeds_file"] == "config/seeds/nairobi-jsonld.txt" and jsonld.enabled is True
    assert (CONFIG_DIR / "seeds" / "nairobi-jsonld.txt").read_text().splitlines()[-1] == "https://kicc.co.ke/kicc-events/"
    # the markup list is in the new file, and the committed files are what the apply gives today
    proposed = (CONFIG_DIR / "seeds" / "nairobi-jsonld-proposed.txt").read_text()
    for c in chosen:
        if c.list == "markup":
            assert c.url in proposed
    again = apply_seeds(REAL_CSV, None, CONFIG_DIR, CONFIG_DIR / "optout.json")
    assert again.changed is False, "the committed lists are out of date: run python -m discovery.seedapply --write"


# ---------------------------------------------------------------- no network, no model, no personal data

def test_no_network_no_model_imports():
    tree = ast.parse(Path(seedapply.__file__).read_text())
    modules = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            modules.update(a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom):
            modules.add(("." * node.level) + (node.module or ""))
    assert modules <= {"__future__", "argparse", "csv", "json", "os", "re", "tempfile", "tomllib", "dataclasses",
                       "pathlib", "typing", "urllib.parse", ".config", ".optout", ".seedprobe", ".sites"}, modules
    banned = ("socket", "http", "urllib.request", "urllib3", "requests", "httpx", "aiohttp", "anthropic", "openai",
              "datetime", "time", ".fetch", ".extract", ".db", ".store", "psycopg")
    assert not [m for m in modules if m in banned or m.startswith(("http.", "anthropic", "openai"))]
    # a run makes no request: the suite's guard would raise NetworkInTest on any lookup or connection
    choose()


PHONE = re.compile(r"(?<![\w.])\+?\d[\d ()\-]{8,}\d(?![\w.])")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def generated_lines(city: str, seeds: str) -> list[str]:
    out = [l for l in city.split("\n") if l.strip().startswith(('"http', "urls", "enabled"))]
    block = seeds.split(BEGIN_MARK)[1].split(END_MARK)[0] if BEGIN_MARK in seeds else ""
    return out + block.split("\n")


def test_no_personal_data_in_output(config):
    apply_seeds(SEED_CSV, PROPOSAL, config, OPTOUT, write=True)
    fixture_lines = generated_lines(city_text(config), seeds_text(config))
    real_lines = generated_lines((CONFIG_DIR / "cities" / "nairobi.toml").read_text(),
                                 (CONFIG_DIR / "seeds" / "nairobi-jsonld-proposed.txt").read_text())
    assert len(fixture_lines) > 10 and len(real_lines) > 40
    for line in fixture_lines + real_lines:
        assert not EMAIL.search(line), line
        assert not PHONE.search(line), line
    # the fixtures themselves carry none either
    for f in (SEED_CSV, PROPOSAL, UNTOUCHED, OPTOUT):
        text = f.read_text()
        assert not EMAIL.search(text) and not re.search(r"(?<![\w.:/-])\+?\d[\d ()\-]{8,}\d(?![\w.:-])", text.replace("2026-12-03", "")), f.name
