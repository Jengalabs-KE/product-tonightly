"""Facts by rules: hours, menu items and prices from made-up pages; nothing uncertain or personal kept."""

from __future__ import annotations

import pytest
from conftest import FIXTURES

from venue_crawl import facts
from venue_crawl.text import page_text

WEB = FIXTURES / "web"


def read(name: str, url: str, kind: str) -> facts.Facts:
    html = (WEB / name).read_text()
    return facts.extract(html, page_text(html, url).markdown, url, kind)


def test_schema_org_menu_hours_and_price_band():
    f = read("jiko-menu.html", "https://jiko.example/menu", "menu")
    assert f.hours == {"0": ["11:00-22:00"], "1": ["11:00-22:00"]}
    assert f.menu_url == "https://jiko.example/menu"
    assert [(i.name, i.section, i.price_minor, i.currency) for i in f.items] == [
        ("Nyama Choma (500g)", "Grill", 120000, "KES"), ("Kachumbari", "Grill", 25050, "KES")]
    assert f.left_out == 2  # "market price" and the item that carries a phone number
    assert f.price_band == 2


def test_hours_page_text():
    f = read("jiko-hours.html", "https://jiko.example/hours", "hours")
    week = {str(d): ["10:00-23:00"] for d in range(5)}
    assert f.hours == {**week, "5": ["12:00-02:00"], "6": ["12:00-02:00"]}


def test_price_table_keeps_only_certain_prices():
    f = read("rooftop-drinks.html", "https://rooftop.example/drinks", "prices")
    assert [(i.name, i.section, i.price_minor, i.currency) for i in f.items] == [
        ("Dawa", "Cocktails", 65000, "KES"), ("Mojito", "Cocktails", 110000, "KES"), ("Soda", "Soft drinks", 15000, "KES")]
    assert f.left_out == 3  # a range, a "from" price and a price with no currency


@pytest.mark.parametrize("text, want", [
    ("KES 350", (35000, "KES")), ("Ksh 1,250", (125000, "KES")), ("KShs. 99.5", (9950, "KES")),
    ("350 KES", (35000, "KES")), ("KES 350/-", (35000, "KES")), ("USD 12", (1200, "USD")),
    ("350", None), ("$12", None), ("KES 300 - 500", None), ("from KES 800", None), ("KES 300–500", None),
    ("market price", None), ("KES 100 each", None), ("", None), (None, None),
])
def test_price_parsing(text, want):
    assert facts.parse_price(text) == want


@pytest.mark.parametrize("line, want", [
    ("Mo-Fr 10:00-22:00", {str(d): ["10:00-22:00"] for d in range(5)}),
    ("Fri - Sun 6pm-2am", {"4": ["18:00-02:00"], "5": ["18:00-02:00"], "6": ["18:00-02:00"]}),
    ("Sunday 12.30 to 16.00", {"6": ["12:30-16:00"]}),
    ("Open daily", {}),
    ("Since 2010-2020", {}),
    ("Mon 25:00-26:00", {}),
])
def test_hours_lines(line, want):
    assert facts.hours_from_line(line) == want


def test_nothing_personal_or_descriptive_is_kept():
    for name, url, kind in [("jiko-menu.html", "https://jiko.example/menu", "menu"),
                            ("jiko-hours.html", "https://jiko.example/hours", "hours"),
                            ("rooftop-drinks.html", "https://rooftop.example/drinks", "prices")]:
        f = read(name, url, kind)
        blob = repr(f).lower()
        for bad in ("achieng", "wanjiru", "kamau", "0712", "0722", "@", "slow grilled", "manager"):
            assert bad not in blob, (name, bad)


@pytest.mark.parametrize("name", ["Call 0712 345 678", "mail me@x.example", "x" * 81, "see www.x.example", "  ", None])
def test_clean_name_drops_contacts_and_descriptions(name):
    assert facts.clean_name(name) is None


def test_broken_json_ld_gives_nothing_not_an_error():
    html = '<script type="application/ld+json">{not json</script><script type="application/ld+json">[1,2]</script>'
    f = facts.extract(html, "", "https://jiko.example/menu", "menu")
    assert f.empty()


def test_schema_org_wins_and_text_only_fills_gaps():
    a = facts.Facts(hours={"0": ["10:00-11:00"]})
    b = facts.Facts(hours={"1": ["09:00-10:00"]}, items=[facts.MenuItem("Tea", None, 10000, "KES")])
    m = facts.merge(a, b)
    assert m.hours == {"0": ["10:00-11:00"]} and len(m.items) == 1
