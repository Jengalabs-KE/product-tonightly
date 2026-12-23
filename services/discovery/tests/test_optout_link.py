"""The opt-out link rule, in Python and in SQL, against one list of examples (fixtures/optout_links.json)."""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path

import pytest

from discovery.models import ItemKind, RawItem, SourceType
from discovery.optout import OptOutList
from discovery.optout_link import domain_covers, link_covered, link_hits, url_key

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


def test_discovery_domain_typed_with_the_mobile_host():
    out = listed("domains", "https://m.venue.example/")
    assert out.url_blocked("https://venue.example/menu") and not out.url_blocked("https://othervenue.example/menu")
