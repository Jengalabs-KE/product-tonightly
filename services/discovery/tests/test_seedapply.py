"""Seed apply: the feed seed list and the finder's approved rows become the city's lists. Offline, made-up places."""

from __future__ import annotations

import ast
import json
import re
import shutil
from pathlib import Path

import pytest

from discovery import seedapply
from discovery.config import CONFIG_DIR, load_city
from discovery.optout import OptOutList
from discovery.seedapply import (
    BEGIN,
    END,
    LeftOut,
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
SEED_LIST = FIX / "seed-list.csv"
PROPOSAL = FIX / "proposal.json"
UNTOUCHED = FIX / "proposal-untouched.json"
REAL_SEED_LIST = Path(__file__).resolve().parents[3] / "ops" / "sources" / "event-feeds.csv"
HAND_KEPT = "https://kicc.co.ke/kicc-events/"


@pytest.fixture
def work(tmp_path):
    """A copy of the fixture config folder (city file, live markup list) and of the opt-out list to write into."""
    cfg = tmp_path / "config"
    shutil.copytree(FIX / "config", cfg)
    shutil.copy(FIX / "optout.json", tmp_path / "optout.json")
    return tmp_path


def city_path(work) -> Path:
    return work / "config" / "cities" / "nairobi.toml"


def proposed_path(work) -> Path:
    return work / "config" / "seeds" / "nairobi-jsonld-proposed.txt"


def live_markup_path(work) -> Path:
    return work / "config" / "seeds" / "nairobi-jsonld.txt"


def run(work, proposal=PROPOSAL, seed_list=SEED_LIST, write=True, optout=True):
    return apply_seeds(seed_list, proposal, work / "config", (work / "optout.json") if optout else None, write=write)


def held():
    return load_city("nairobi", FIX / "config")


def choose(seed=SEED_LIST, proposal=PROPOSAL, optout=None):
    rows, _ = load_seed_rows(seed)
    return choose_sources(rows, load_finder_rows(proposal), optout or OptOutList.load(FIX / "optout.json"), held())


def names(sources):
    return [s.source_name for s in sources]


def codes(left, origin=None):
    return {lo.source_name: lo.code for lo in left if origin is None or lo.origin == origin}


def urls(sources, target):
    return [s.url for s in sources if s.target == target]


def table_urls(text_or_path, source_id):
    # read through load_city on a scratch folder, the same way the service reads the file
    import tempfile

    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "cities").mkdir()
        (Path(d) / "cities" / "nairobi.toml").write_text(text_or_path if isinstance(text_or_path, str) else text_or_path.read_text())
        src = load_city("nairobi", Path(d)).source(source_id)
    return list(src.options.get("urls") or []), src.enabled


# ------------------------------------------------------------------ approval

def test_finder_row_needs_approval():
    chosen, left = choose()
    finder = [s for s in chosen if s.origin == "finder"]
    assert "Finder Rss Zulu" in names(finder)  # approved true, switch on
    assert "Finder Not Approved" not in names(chosen)  # approved false
    assert codes(left)["Finder Not Approved"] == "not-approved"


def test_off_or_loose_approval_is_never_added():
    chosen, left = choose()
    c = codes(left, "finder")
    assert c["Finder Approved Off"] == "switch-not-on"       # approved true, switch off
    assert c["Finder Approved String"] == "not-approved"     # "true" is text
    assert c["Finder Approved One"] == "not-approved"        # 1 is a number
    assert c["Finder No Approved Key"] == "not-approved"     # key missing
    assert c["Finder Switch Text"] == "switch-not-on"        # "ON" is not exactly on
    assert c["Finder Switch True"] == "switch-not-on"        # a boolean is not "on"
    for n in ("Approved Off", "Approved String", "Approved One", "No Approved Key", "Switch Text", "Switch True"):
        assert f"Finder {n}" not in names(chosen)


def test_untouched_proposal_adds_nothing():
    chosen, left = choose(proposal=UNTOUCHED)
    assert [s for s in chosen if s.origin == "finder"] == []
    assert len([lo for lo in left if lo.origin == "finder"]) == 5
    assert {lo.code for lo in left if lo.origin == "finder"} == {"not-approved"}


def test_untouched_proposal_gives_the_same_files_as_no_proposal(tmp_path):
    """The files come out as if there were no finder file at all."""
    outs = []
    for name, proposal in (("with", UNTOUCHED), ("without", None)):
        d = tmp_path / name
        shutil.copytree(FIX / "config", d / "config")
        apply_seeds(SEED_LIST, proposal, d / "config", None, write=True)
        outs.append((city_path(d).read_bytes(), proposed_path(d).read_bytes()))
    assert outs[0] == outs[1]


def test_missing_finder_file_gives_no_rows(tmp_path):
    assert load_finder_rows(None) == []
    assert load_finder_rows(tmp_path / "nothing-here.json") == []


def test_finder_file_of_another_kind_is_an_error(tmp_path):
    bad = tmp_path / "other.json"
    bad.write_text(json.dumps({"kind": "something-else", "rows": []}))
    with pytest.raises(ValueError):
        load_finder_rows(bad)
    notjson = tmp_path / "broken.json"
    notjson.write_text("{nope")
    with pytest.raises(ValueError):
        load_finder_rows(notjson)


# ------------------------------------------------------------------ robots and hosts

def test_robots_not_allowed_is_left_out():
    chosen, left = choose()
    c = codes(left)
    assert c["Fixture Disallowed"] == "robots-not-allowed"
    assert c["Fixture Another Host"] == "robots-not-allowed"
    assert c["Finder Disallowed"] == "robots-not-allowed"
    assert c["Finder Other Host"] == "robots-not-allowed"
    for n in ("Fixture Disallowed", "Fixture Another Host", "Finder Disallowed", "Finder Other Host"):
        assert n not in names(chosen)
    # the seed list's own switch column is not read: every fixture row says `off` and the allowed ones are used
    assert "Fixture Rss One" in names(chosen)


def test_refused_optout_held_and_no_parser_hosts():
    chosen, left = choose()
    c = codes(left)
    assert c["Fixture Social Page"] == "social-host"
    assert c["Finder Social"] == "social-host"
    assert c["Fixture Google Calendar"] == "google-host"
    assert c["Fixture Opted Out Domain"] == "opted-out"
    assert c["Fixture Opted Out Url"] == "opted-out"
    assert c["Fixture Held Ticket Host"] == "held-host"
    assert c["Fixture Held Ticket Host Feed Only"] == "held-host"
    assert c["Fixture No Parser Site"] == "no-parser-site"
    for n in ("Fixture Social Page", "Fixture Google Calendar", "Fixture Opted Out Domain", "Fixture Opted Out Url",
              "Fixture Held Ticket Host", "Fixture Held Ticket Host Feed Only", "Fixture No Parser Site"):
        assert n not in names(chosen)


GOOD_FEED = "https://good-feed.example/events.ics"
BAD_SITES = [
    "facebook.com/somevenue",            # social, no scheme
    "optedout.example",                  # opted out, no scheme
    "ticketsasa.com/e/1",                # held ticket host, no scheme
    "meetup.com/group",                  # no-parser site, no scheme
    "https://good-site.example/a b",     # a space
    "ftp://good-site.example/page",      # not http or https
]


def judge_rows(site_url, origin):
    seed = {"source_name": "Row", "site_url": site_url, "feed_url": GOOD_FEED, "feed_type": "ical",
            "robots_status": "allowed"}
    if origin == "finder":
        seed.update(approved=True, switch="on")
        return choose_sources([], [seed], OptOutList.load(FIX / "optout.json"), held())
    return choose_sources([seed], [], OptOutList.load(FIX / "optout.json"), held())


@pytest.mark.parametrize("origin", ["seed-list", "finder"])
@pytest.mark.parametrize("site", BAD_SITES)
def test_a_site_address_that_cannot_be_read_leaves_the_row_out(site, origin):
    chosen, left = judge_rows(site, origin)
    assert chosen == []
    assert [lo.code for lo in left] == ["bad-site-address"]


@pytest.mark.parametrize("origin", ["seed-list", "finder"])
@pytest.mark.parametrize("site", ["", "https://good-site.example"])
def test_an_empty_or_good_site_address_is_still_chosen(site, origin):
    chosen, left = judge_rows(site, origin)
    assert names(chosen) == ["Row"]
    assert left == []


def test_the_opt_out_list_comes_from_the_file_the_caller_names(work):
    with_list = run(work, write=False)
    without = run(work, write=False, optout=False)
    assert "Fixture Opted Out Domain" not in names(with_list.chosen)
    assert "Fixture Opted Out Domain" in names(without.chosen)


def test_optout_added_later_removes_source(work):
    run(work)
    assert "https://rss-one.example/feed/" in table_urls(city_path(work), "rss:organisers")[0]
    opt = OptOutList.load(work / "optout.json")
    opt.add("domains", "rss-one.example")
    opt.save()
    report = run(work)
    assert report.changed
    assert "https://rss-one.example/feed/" not in table_urls(city_path(work), "rss:organisers")[0]
    assert codes(report.left_out)["Fixture Rss One"] == "opted-out"


# ------------------------------------------------------------------ types and duplicates

def test_types_route_to_the_right_list():
    chosen, left = choose()
    assert urls(chosen, "ical") == [
        "https://ical-one.example/calendar/?ical=1",
        "https://ical-two.example/events.ics",      # webcal:// became https://
        "https://finder-alpha.example/calendar.ics",
    ]
    assert urls(chosen, "rss") == [
        "https://rss-one.example/feed/",
        "https://atom-one.example/atom.xml",        # atom goes with rss
        "https://frag.example/feed/",               # the fragment is dropped
        "https://finder-zulu.example/feed/",
    ]
    assert urls(chosen, "markup") == [
        "https://markup-one.example/events",
        HAND_KEPT,
        "https://finder-mike.example/whats-on",
    ]
    c = codes(left)
    assert c["Fixture Sitemap One"] == "no-reader-for-type"
    assert c["Fixture Odd Type"] == "no-reader-for-type"
    assert c["Fixture Ftp Address"] == "not-a-web-address"


def test_a_row_with_no_feed_address_is_skipped_and_counted():
    rows, skipped = load_seed_rows(SEED_LIST)
    assert skipped == 1
    assert "Fixture No Feed Address" not in [r["source_name"] for r in rows]


def test_web_address_rules():
    assert web_address("webcal://x.example/a.ics") == "https://x.example/a.ics"
    assert web_address("WEBCALS://x.example/a.ics") == "https://x.example/a.ics"
    assert web_address("http://x.example/a#frag") == "http://x.example/a"
    for bad in ("", "ftp://x.example/a", "mailto:a@x.example", "x.example/a", "https:///a", "https://user:pw@x.example/a",
                "https://x.example/a b", "https://x.example:notaport/a", "javascript:alert(1)"):
        assert web_address(bad) is None, bad


def test_same_address_is_one_source():
    chosen, left = choose()
    # spelling does not make a new source: host case, www., trailing slash, fragment
    assert names(chosen).count("Fixture Rss One") == 1
    assert "Fixture Rss One Again" not in names(chosen)
    assert codes(left)["Fixture Rss One Again"] == "duplicate"
    # the seed-list row wins over a finder row
    assert codes(left)["Finder Same As Seed List"] == "duplicate"
    # the first row wins over a later one, in the seed list and in the finder
    assert codes(left)["Fixture Rss Fragment Again"] == "duplicate"
    assert codes(left)["Finder Same As Zulu"] == "duplicate"
    assert address_key("https://WWW.Example.com/a/#x") == address_key("http://example.com/a") == "example.com/a"
    assert address_key("https://example.com/a?x=1") != address_key("https://example.com/a")


def test_a_row_that_is_not_a_row_is_left_out():
    chosen, left = choose()
    assert [lo.code for lo in left if lo.source_name == "" and lo.origin == "finder"] == ["malformed-row"]


# ------------------------------------------------------------------ the output files

def strip_named_keys(text: str) -> str:
    """The city file without the `urls` and `enabled` keys of the two feed tables (everything else as written)."""
    out, table, skipping = [], None, False
    for line in text.split("\n"):
        m = re.match(r'^id = "([^"]*)"', line)
        if line.strip() == "[[sources]]":
            table = None
        elif m:
            table = m.group(1)
        if skipping:
            if line.strip() == "]":
                skipping = False
            continue
        if table in ("ical:venues", "rss:organisers"):
            if line.startswith("enabled ="):
                continue
            if line.startswith("urls ="):
                skipping = line.rstrip().endswith("[")
                continue
        out.append(line)
    return "\n".join(out)


def test_city_file_still_loads_and_only_named_keys_change(work):
    before = city_path(work).read_text()
    cfg_before = load_city("nairobi", work / "config")
    report = run(work)
    after = city_path(work).read_text()
    assert report.changed and str(city_path(work)) in report.written
    cfg = load_city("nairobi", work / "config")  # still loads
    chosen, _ = choose()
    ical, ical_on = table_urls(after, "ical:venues")
    rss, rss_on = table_urls(after, "rss:organisers")
    assert ical == urls(chosen, "ical") and rss == urls(chosen, "rss")  # the chosen urls, in order
    assert ical_on is False and rss_on is False  # both sources are off
    assert cfg.source("ical:venues").enabled is False and cfg.source("rss:organisers").enabled is False
    # jsonld:seeds is not touched, so it is as enabled as before (and its options are the same)
    assert cfg.source("jsonld:seeds").enabled == cfg_before.source("jsonld:seeds").enabled
    assert cfg.source("jsonld:seeds").options == cfg_before.source("jsonld:seeds").options
    # every other line, comment and key is as it was
    assert strip_named_keys(after) == strip_named_keys(before)
    for s in cfg_before.sources:
        if s.id not in ("ical:venues", "rss:organisers"):
            assert cfg.source(s.id) == s
    assert "# Venue and organiser .ics feeds. Add public feed URLs here as ops finds them (B38)." in after


def test_render_city_file_sets_enabled_when_the_key_is_there_or_missing():
    text = (FIX / "config" / "cities" / "nairobi.toml").read_text()
    with_key = text.replace('urls = []\n\n[[sources]]\nid = "rss:organisers"', 'enabled = true\nurls = []\n\n[[sources]]\nid = "rss:organisers"')
    assert with_key != text
    out = render_city_file(with_key, ["https://a.example/x.ics"], [])
    assert table_urls(out, "ical:venues") == (["https://a.example/x.ics"], False)
    assert out.count("enabled = true") == 0
    out2 = render_city_file(text, [], ["https://b.example/feed/"])
    assert table_urls(out2, "rss:organisers") == (["https://b.example/feed/"], False)
    assert table_urls(out2, "ical:venues") == ([], False)  # added where it was missing


def test_render_city_file_raises_when_a_table_is_missing():
    text = (FIX / "config" / "cities" / "nairobi.toml").read_text()
    with pytest.raises(ValueError):
        render_city_file(text.replace('"rss:organisers"', '"rss:other"'), [], [])
    with pytest.raises(ValueError):
        render_city_file(text.replace('"ical:venues"', '"ical:other"'), [], [])


def test_markup_seed_block_keeps_hand_lines(work):
    live_before = live_markup_path(work).read_bytes()
    run(work)
    text = proposed_path(work).read_text()
    lines = text.split("\n")
    assert lines.count(HAND_KEPT) == 1  # the hand-kept line is there once, and not repeated in the block
    assert text.startswith(live_before.decode().rstrip("\n"))  # everything of the hand-kept file stays, in place
    b, e = lines.index(BEGIN), lines.index(END)
    assert lines[b + 1:e] == ["https://markup-one.example/events", "https://finder-mike.example/whats-on"]
    assert e == len(lines) - 2 and lines[-1] == ""
    # the live list is never touched
    assert live_markup_path(work).read_bytes() == live_before


def test_render_markup_seeds_replaces_the_block_in_place():
    text = f"# header\nhttps://hand.example/a\n\n{BEGIN}\nhttps://old.example/x\n{END}\nhttps://hand.example/after  # note\n"
    out = render_markup_seeds(text, ["https://new.example/y", "https://HAND.example/a/", "https://hand.example/after"])
    assert out == f"# header\nhttps://hand.example/a\n\n{BEGIN}\nhttps://new.example/y\n{END}\nhttps://hand.example/after  # note\n"
    assert render_markup_seeds(out, ["https://new.example/y"]) == out
    with pytest.raises(ValueError):
        render_markup_seeds(f"{BEGIN}\nhttps://a.example/\n", [])


def test_rerun_changes_nothing(work):
    first = run(work)
    assert first.changed
    saved = (city_path(work).read_bytes(), proposed_path(work).read_bytes())
    second = run(work)
    assert not second.changed and second.written == []
    assert (city_path(work).read_bytes(), proposed_path(work).read_bytes()) == saved
    leftovers = [p.name for p in (work / "config").rglob("*") if p.name.endswith(".tmp")]
    assert leftovers == []


def test_finder_row_order_does_not_change_the_lists(tmp_path):
    data = json.loads(PROPOSAL.read_text())
    data["rows"] = list(reversed(data["rows"]))
    reordered = tmp_path / "reordered.json"
    reordered.write_text(json.dumps(data))
    outs = []
    for name, proposal in (("a", PROPOSAL), ("b", reordered)):
        d = tmp_path / name
        shutil.copytree(FIX / "config", d / "config")
        apply_seeds(SEED_LIST, proposal, d / "config", None, write=True)
        outs.append((city_path(d).read_bytes(), proposed_path(d).read_bytes()))
    assert outs[0] == outs[1]


def test_removed_row_leaves_the_lists(work, tmp_path):
    run(work)
    # a hand-kept line added later, outside the block, stays
    with open(proposed_path(work), "a") as fh:
        fh.write("https://hand.example/added-later\n")
    text = proposed_path(work).read_text()
    assert "https://markup-one.example/events" in text and "https://finder-mike.example/whats-on" in text
    # take one seed row and one finder row out of the input
    seed = tmp_path / "smaller.csv"
    seed.write_text("".join(ln for ln in SEED_LIST.read_text().splitlines(True) if not ln.startswith(("Fixture Atom One", "Fixture Markup One"))))
    data = json.loads(PROPOSAL.read_text())
    data["rows"] = [r for r in data["rows"] if not (isinstance(r, dict) and r["source_name"] in ("Finder Rss Zulu", "Finder Markup Mike"))]
    prop = tmp_path / "smaller.json"
    prop.write_text(json.dumps(data))
    run(work, proposal=prop, seed_list=seed)
    rss = table_urls(city_path(work), "rss:organisers")[0]
    assert "https://atom-one.example/atom.xml" not in rss and "https://finder-zulu.example/feed/" not in rss
    assert "https://rss-one.example/feed/" in rss
    after = proposed_path(work).read_text()
    assert "https://markup-one.example/events" not in after and "https://finder-mike.example/whats-on" not in after
    assert "https://hand.example/added-later" in after and HAND_KEPT in after


def test_failed_apply_changes_no_file(work):
    broken = city_path(work).read_text().replace('id = "rss:organisers"', 'id = "rss:renamed"')
    city_path(work).write_text(broken)
    before = {p: p.read_bytes() for p in (work / "config").rglob("*") if p.is_file()}
    with pytest.raises(ValueError):
        run(work)
    after = {p: p.read_bytes() for p in (work / "config").rglob("*") if p.is_file()}
    assert after == before  # no file changed, none added (no proposed list, no temporary file)


def test_failed_replace_puts_the_files_back(work, monkeypatch):
    before = {p: p.read_bytes() for p in (work / "config").rglob("*") if p.is_file()}
    real = seedapply.os.replace
    calls = []

    def flaky(src, dst):
        calls.append(dst)
        if len(calls) == 2:
            raise OSError("disk full")
        return real(src, dst)

    monkeypatch.setattr(seedapply.os, "replace", flaky)
    with pytest.raises(OSError):
        run(work)
    after = {p: p.read_bytes() for p in (work / "config").rglob("*") if p.is_file()}
    assert after == before


def test_dry_run_writes_nothing(work, capsys):
    before = {p: p.read_bytes() for p in (work / "config").rglob("*") if p.is_file()}
    report = run(work, write=False)
    assert report.changed and report.written == []
    assert {p: p.read_bytes() for p in (work / "config").rglob("*") if p.is_file()} == before
    assert not proposed_path(work).exists()
    # the command line is a dry run unless --write is given, and it prints the report
    args = ["--seed-list", str(SEED_LIST), "--proposal", str(PROPOSAL), "--city", "nairobi",
            "--config-dir", str(work / "config"), "--optout", str(work / "optout.json")]
    assert main(args) == 0
    out = capsys.readouterr().out
    assert "chosen:" in out and "left out:" in out and "sources turned on: 0" in out
    assert not proposed_path(work).exists()
    assert main(args + ["--write"]) == 0
    assert proposed_path(work).exists()


def test_the_report_counts_and_reasons(work):
    r = run(work, write=False)
    assert r.counts() == {"ical": 3, "rss": 4, "markup": 3}
    assert r.skipped_no_feed == 1 and r.seed_rows == 21 and r.finder_rows == 16
    assert r.left_out_counts()["not-approved"] == 4
    assert all(isinstance(lo, LeftOut) and lo.reason for lo in r.left_out)


# ------------------------------------------------------------------ the real lists

def real_choice():
    rows, _ = load_seed_rows(REAL_SEED_LIST)
    return choose_sources(rows, [], OptOutList(), load_city("nairobi"))


def test_real_seed_list_gives_40_or_more_sources():
    chosen, left = real_choice()
    assert len(chosen) >= 40
    bad = {lo.source_name for lo in left if lo.code == "robots-not-allowed"}
    assert bad == {"Business Today", "Ghafla"}  # the two `disallowed` rows
    for s in chosen:
        assert "businesstoday" not in s.url and "ghafla" not in s.url
    assert {lo.source_name: lo.code for lo in left}["Meetup Nairobi"] == "no-parser-site"


def test_live_city_file_loads_with_the_generated_lists():
    chosen, _ = real_choice()
    cfg = load_city("nairobi")  # the live file
    ical, rss = cfg.source("ical:venues"), cfg.source("rss:organisers")
    assert ical.options["urls"] == urls(chosen, "ical") and rss.options["urls"] == urls(chosen, "rss")
    assert len(ical.options["urls"]) >= 1 and len(rss.options["urls"]) >= 1
    assert ical.enabled is False and rss.enabled is False  # nothing is read before decision 3
    jsonld = cfg.source("jsonld:seeds")
    assert jsonld.options["seeds_file"] == "config/seeds/nairobi-jsonld.txt"  # still the hand-kept list
    assert jsonld.enabled is True  # unchanged: today's live behaviour
    live = (CONFIG_DIR / "seeds" / "nairobi-jsonld.txt").read_text()
    assert BEGIN not in live and live.count(HAND_KEPT) == 1  # the live markup list is as it was
    proposed = (CONFIG_DIR / "seeds" / "nairobi-jsonld-proposed.txt").read_text().split("\n")
    assert proposed.count(HAND_KEPT) == 1
    block = proposed[proposed.index(BEGIN) + 1:proposed.index(END)]
    # Luma is held (D6), so a regenerated list has no Luma page; the committed proposal still has one until
    # it is regenerated (config/seeds is outside ps206 fix1's files: named in its hand-over).
    assert [u for u in block if "luma.com" not in u] == [u for u in urls(chosen, "markup") if u != HAND_KEPT]
    assert len(block) >= 1


def test_real_files_are_up_to_date():
    """Applying the real seed list again changes nothing: the committed files are what the module makes."""
    report = apply_seeds(REAL_SEED_LIST, None, CONFIG_DIR, None, write=False)
    # The one difference allowed: the committed proposal still lists a Luma page, which a regenerated list
    # drops now that Luma's hosts are held (ps206 fix1). Regenerate config/seeds/nairobi-jsonld-proposed.txt.
    stale = report.markup_file
    assert [Path(p).name for p in report.would_change] in ([], [Path(stale).name])
    assert "luma.com" not in "".join(s.url for s in report.chosen)


# ------------------------------------------------------------------ no network, no model, no personal data

def test_no_network_no_model_imports():
    tree = ast.parse(Path(seedapply.__file__).read_text())
    mods = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            mods.update(a.name.split(".")[0] for a in node.names)
        elif isinstance(node, ast.ImportFrom):
            mods.add(("." * node.level) + (node.module or "").split(".")[0])
    allowed = {"__future__", "argparse", "csv", "json", "os", "re", "tempfile", "tomllib", "dataclasses", "pathlib",
               "typing", "urllib", ".config", ".optout", ".seedprobe", ".sites"}
    assert mods <= allowed, mods - allowed
    imported_from_urllib = {n.module for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) and n.module and n.module.startswith("urllib")}
    assert imported_from_urllib == {"urllib.parse"}  # string parsing only, no urllib.request
    src = Path(seedapply.__file__).read_text().lower()
    for word in ("anthropic", "openai", "requests", "httpx", "socket", "urlopen"):
        assert word not in src


PHONE = re.compile(r"\+?\d[\d ()-]{8,}\d")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def test_no_personal_data_in_output(work):
    run(work)
    texts = [city_path(work).read_text(), proposed_path(work).read_text()]
    chosen, _ = real_choice()
    real_urls = [s.url for s in chosen]
    texts.append("\n".join(real_urls))
    texts.append((CONFIG_DIR / "seeds" / "nairobi-jsonld-proposed.txt").read_text())
    for t in texts:
        assert not EMAIL.search(t) and not PHONE.search(t)
    # and the fixtures themselves
    for f in FIX.rglob("*"):
        if f.is_file() and f.suffix in (".csv", ".json", ".txt"):
            assert not EMAIL.search(f.read_text()), f
