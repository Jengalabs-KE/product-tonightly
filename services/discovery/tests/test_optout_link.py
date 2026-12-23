"""The opt-out link rule, in Python and in SQL, against one list of examples (fixtures/optout_links.json)."""

from __future__ import annotations

import json
import os
import random
from datetime import UTC, datetime
from pathlib import Path

import pytest

from discovery.models import ItemKind, RawItem, SourceType
from discovery.optout import ORGANISER_OPTED_OUT, OptOutList, norm_handle
from discovery.optout_link import NO_ACCOUNT, domain_covers, link_covered, link_hits, url_key

EXAMPLES = json.loads((Path(__file__).parent / "fixtures" / "optout_links.json").read_text())
HELD = "https://www.instagram.com/testrooftop"
SAME = ["https://www.instagram.com/testrooftop/", "https://instagram.com/testrooftop", "http://www.instagram.com/testrooftop",
        "https://WWW.Instagram.COM/testrooftop", "https://www.instagram.com/testrooftop?igsh=abc",
        "https://m.instagram.com/testrooftop#top"]
OTHER = ["https://www.instagram.com/testroof", "https://www.instagram.com/testrooftopbar", "https://www.instagram.com/othervenue"]


@pytest.mark.parametrize("link, key", EXAMPLES["keys"])
def test_key(link, key):
    assert url_key(link) == key


@pytest.mark.parametrize("scope, pattern, link, want", EXAMPLES["covers"])
def test_covers(scope, pattern, link, want):
    assert (domain_covers if scope == "domain" else link_covered)(pattern, link) is want


@pytest.mark.parametrize("scope, pattern, text, want", EXAMPLES["hits"])
def test_hits(scope, pattern, text, want):
    assert link_hits(scope, pattern, text) is want


@pytest.mark.parametrize("link, key", EXAMPLES["keys"])
def test_a_key_reads_back_as_itself(link, key):
    assert url_key(key) == key


def test_the_words_that_name_no_account_are_the_shared_ones():
    assert {site: set(words) for site, words in EXAMPLES["no_account"].items()} == {s: set(w) for s, w in NO_ACCOUNT.items()}


# Pieces that links are made of, put together in every way: Python and SQL must give the same key and answer.
HOSTS = ["pages.example", "https://WWW.Pages.example:8443", "*.pages.example", "m.caf\u00e911.example", "https:\\\\xn--caf11-dsa.example",
         "facebook.com", "https://m.instagram.com.", "https://lu.ma", "luma.com", "*.lu.ma", "https://www.threads.com"]
PATHS = ["", "/people/A/1/", "/events/", "/sharer/sharer.php", "/", "/bar", "//Bar/*", "\\b%61r\\menu", "/x/../bar", "/caf%C3%A9%20bar", "/caf\u00e9 bar/", "/caf%E9 bar", "/profile.php", "/p/Ab1", "/barn"]
QUERIES = ["", "?id=1", "?b=2&id=1&utm_source=x", "?id=12", "?ref=1", "?id=*", "?q=%C3%89+a%26b", "#top",
           "?id=1&mibextid=x", "?_rdc=1&_rdr", "?gad_source=1&site=2", "?aff=x", "?affiliate=x", "?s%69=1",
           "?id=1&__cft__[0]=A&__tn__=-UC", "?locale=en_GB", "?rdid=x&%69d=1&set=a.1", "?img_index=1&idx=2",
           "?id=1&lang=sw", "?hl=en", "?eid=1&v=2", "?v=2&id=1", "?_ga_X=1&_gl=2", "?pid=1&b=2"]
LINKS = [h + p + q for h in HOSTS for p in PATHS for q in QUERIES]


@pytest.mark.postgres
def test_the_sql_rule_gives_the_same_answers_on_made_up_links():
    url = os.environ.get("DISCOVERY_TEST_DATABASE_URL")
    if not url:
        pytest.skip("DISCOVERY_TEST_DATABASE_URL is not set")
    psycopg = pytest.importorskip("psycopg")
    rng = random.Random(20261223)
    pairs = [(rng.choice(["url", "domain", "handle"]), rng.choice(LINKS), rng.choice(LINKS)) for _ in range(5000)]
    with psycopg.connect(url) as conn:
        rows = conn.execute("select v, private.optout_url_key(v) from unnest(%s::text[]) v", (LINKS,)).fetchall()
        assert [(v, k, url_key(v)) for v, k in rows if k != url_key(v)] == []
        got = conn.execute(
            """select s, p, l, private.optout_link_hits(s, p, l), private.optout_link_covered(p, l), private.optout_domain_covers(p, l)
                 from unnest(%s::text[], %s::text[], %s::text[]) t(s, p, l)""", tuple(map(list, zip(*pairs)))).fetchall()
        conn.rollback()
    wrong = [r for r in got if r[3:] != (link_hits(*r[:3]), link_covered(r[1], r[2]), domain_covers(r[1], r[2]))]
    assert wrong == [] and sum(r[4] for r in got) > 100


@pytest.mark.postgres
def test_the_sql_rule_gives_the_same_answers():
    url = os.environ.get("DISCOVERY_TEST_DATABASE_URL")
    if not url:
        pytest.skip("DISCOVERY_TEST_DATABASE_URL is not set")
    psycopg = pytest.importorskip("psycopg")
    wrong = []
    with psycopg.connect(url) as conn:
        for link, key in EXAMPLES["keys"]:
            got = conn.execute("select private.optout_url_key(%s)", (link,)).fetchone()[0]
            if got != key:
                wrong.append((link, key, got))
        for scope, pattern, link, want in EXAMPLES["covers"]:
            fn = "optout_domain_covers" if scope == "domain" else "optout_link_covered"
            got = conn.execute(f"select private.{fn}(%s, %s)", (pattern, link)).fetchone()[0]
            if got is not want:
                wrong.append((fn, pattern, link, want, got))
        for scope, pattern, text, want in EXAMPLES["hits"]:
            got = conn.execute("select private.optout_link_hits(%s, %s, %s)", (scope, pattern, text)).fetchone()[0]
            if got is not want:
                wrong.append((scope, pattern, text, want, got))
        for site, words in EXAMPLES["no_account"].items():
            for word in [*words, "testrooftop"]:
                got = conn.execute("select private.optout_key_handle(%s, true)", (f"{site}/{word}",)).fetchone()[0]
                if got != ("testrooftop" if word == "testrooftop" else ""):
                    wrong.append((site, word, got))
        conn.rollback()
    assert wrong == []


# The discovery list (discovery/optout.py) ------------------------------------------------------------------


def listed(kind: str, value: str) -> OptOutList:
    out = OptOutList()
    out.add(kind, value)
    return out


def item(**fields) -> RawItem:
    return RawItem(source="src", source_type=SourceType.TICKETING, url="https://guide.example/a", licence="test-made-up",
                   fetched_at=datetime(2026, 12, 23, tzinfo=UTC), kind=ItemKind.PLACE, fields=fields)


@pytest.mark.parametrize("pattern", SAME)
def test_discovery_url_forms_are_the_same_link(pattern):
    # Staff opt-outs are stored in lower case; the page's own path may have capitals.
    out = listed("urls", pattern.lower())
    assert out.url_blocked(HELD) and out.url_blocked(HELD.replace("testrooftop", "TestRooftop"))


@pytest.mark.parametrize("pattern", OTHER)
def test_discovery_leaves_other_accounts_alone(pattern):
    assert not listed("urls", pattern).url_blocked(HELD)
    assert listed("urls", pattern).item_blocked(item(name="X", instagram=HELD)) is None


@pytest.mark.parametrize("pattern", SAME)
@pytest.mark.parametrize("instagram", [HELD, "@testrooftop", "TestRooftop"])
def test_discovery_reads_the_instagram_field_too(pattern, instagram):
    assert listed("urls", pattern).item_blocked(item(name="X", instagram=instagram))


def test_a_domain_optout_of_a_social_site_does_not_take_every_venue_with_an_account():
    for kind in ("domains", "urls"):
        assert listed(kind, "https://www.instagram.com/").item_blocked(item(name="X", instagram="@testrooftop")) is None


@pytest.mark.parametrize("scope, pattern, link, want", EXAMPLES["covers"])
def test_the_saved_discovery_list_gives_the_shared_answers(scope, pattern, link, want, tmp_path):
    out = OptOutList(path=tmp_path / "optout.json")
    out.add(f"{scope}s", pattern)
    out.save()
    again = OptOutList.load(out.path)
    assert again == out
    assert out.url_blocked(link) is want and again.url_blocked(link) is want


def test_an_old_saved_list_blocks_as_before(tmp_path):
    path = tmp_path / "optout.json"  # as main wrote it: no query, "?" kept escaped
    path.write_text(json.dumps({"urls": ["pages.example/venue.php", "other.example", "*.star.example/bar", "pages.example/who%3f"],
                                "domains": ["gone.example"], "handles": ["testrooftop", "profile.php"]}))
    out = OptOutList.load(path)
    for link in ("https://pages.example/venue.php?id=7", "https://other.example/any?p=2", "https://a.star.example/bar/menu",
                 "https://pages.example/who%3F", "https://www.gone.example/", "https://instagram.com/testrooftop",
                 "https://facebook.com/profile.php?id=7"):
        assert out.url_blocked(link), link
    assert not out.url_blocked("https://pages.example/other")


NO_NAME = [("https://facebook.com/profile.php?id=1000001", "https://m.facebook.com/profile.php?id=1000001&fbclid=x", "https://www.facebook.com/profile.php?id=2000002"),
           ("https://facebook.com/p/Test-Rooftop-1000001/", "http://facebook.com/p/Test-Rooftop-1000001", "https://www.facebook.com/p/Other-Venue-2000002/"),
           ("https://facebook.com/people/Test-Rooftop/1000001/", "https://facebook.com/people/test-rooftop/1000001", "https://www.facebook.com/people/Other-Venue/2000002/"),
           ("https://facebook.com/pages/Test-Rooftop/1000001", "https://facebook.com/pages/Test-Rooftop/1000001/", "https://www.facebook.com/pages/Other-Venue/2000002"),
           ("https://instagram.com/p/AbC123/", "https://www.instagram.com/p/AbC123", "https://www.instagram.com/p/XyZ789/")]


@pytest.mark.parametrize("typed, same, other", NO_NAME)
def test_a_handle_typed_as_a_link_that_names_no_account(typed, same, other, tmp_path):
    assert norm_handle(typed) == ""
    out = OptOutList(path=tmp_path / "optout.json")
    out.add("handles", typed)
    out.save()
    for listed_ in (out, OptOutList.load(out.path)):
        assert listed_.url_blocked(same) and listed_.item_blocked(item(name="X", website=same))
        assert not listed_.url_blocked(other) and listed_.item_blocked(item(name="X", website=other)) is None
        assert listed_.item_blocked(item(name="X", instagram="@othervenue")) is None


SOCIAL_EXTRAS = [(f"https://www.facebook.com/profile.php?id=1000001{extra}", "https://www.facebook.com/profile.php?id=1000001",
                  "https://www.facebook.com/profile.php?id=2000002")
                 for extra in ("&__cft__[0]=AZW&__tn__=-UC", "&locale=en_GB", "&rdid=AbC&share_url=x")]


@pytest.mark.parametrize("typed, plain, other", SOCIAL_EXTRAS)
@pytest.mark.parametrize("kind", ["urls", "handles"])
def test_a_place_taken_down_with_extra_parameters_stays_down_under_the_plain_link(kind, typed, plain, other, tmp_path):
    out = OptOutList(path=tmp_path / "optout.json")
    out.add(kind, typed)
    out.save()
    for listed_ in (out, OptOutList.load(out.path)):
        assert listed_.url_blocked(plain) and listed_.item_blocked(item(name="X", website=plain))
        assert not listed_.url_blocked(other) and listed_.item_blocked(item(name="X", website=other)) is None


def test_norm_handle_reads_a_profile_link():
    assert norm_handle("https://www.TikTok.com/@TestRooftop?x=1") == norm_handle("@TestRooftop") == norm_handle("instagram.com\\testrooftop") == "testrooftop"


def test_a_host_read_two_ways_is_blocked_either_way():
    for link in ("https://fine.example\\@gone.example/x", "https://gone.example\\@fine.example/x"):
        assert listed("domains", "gone.example").url_blocked(link)


def test_discovery_domain_typed_with_the_mobile_host():
    out = listed("domains", "https://m.venue.example/")
    assert out.url_blocked("https://venue.example/menu") and not out.url_blocked("https://othervenue.example/menu")


def test_luma_has_two_hosts_and_one_list():
    for typed in ("https://lu.ma/made-up", "https://www.luma.com/Made-Up/?utm_source=x"):
        for link in ("https://lu.ma/made-up", "https://luma.com/made-up?tk=1"):
            assert listed("urls", typed).url_blocked(link)
            assert listed("urls", typed).item_blocked(item(name="X", ticket_url=link)) == "opted-out link in ticket_url"
        assert not listed("urls", typed).url_blocked("https://luma.com/another")


def test_an_organiser_the_adapter_flagged_is_dropped():
    raw = item(name="X")
    raw.flags.add(ORGANISER_OPTED_OUT)
    assert OptOutList().item_blocked(raw) == "opted-out organiser"
