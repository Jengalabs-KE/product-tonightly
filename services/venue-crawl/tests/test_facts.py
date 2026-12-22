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


WEEK = [str(d) for d in range(7)]


@pytest.mark.parametrize("line, want", [
    ("Mon-Thu 10am-10pm, Fri-Sat 10am-2am, Sun closed",
     {**{d: ["10:00-22:00"] for d in "0123"}, "4": ["10:00-02:00"], "5": ["10:00-02:00"], "6": []}),
    ("Mo-Fr 09:00-17:00, Sa 10:00-14:00", {}),  # two-letter days are read only in schema.org strings
    ("Mon-Fri 09:00-17:00, Sat 10:00-14:00",
     {**{d: ["09:00-17:00"] for d in "01234"}, "5": ["10:00-14:00"]}),
    ("We're open 8am - 10pm every day", {d: ["08:00-22:00"] for d in WEEK}),
    ("Lunch 11 - 3pm Mon-Fri", {d: ["11:00-15:00"] for d in "01234"}),
    ("Open Mon-Sun. Call 0722-123456", {}),
    ("Mon-Fri 9am-12pm, 2pm-5pm", {d: ["09:00-12:00", "14:00-17:00"] for d in "01234"}),
    ("Mon, Wed 10am-4pm", {"0": ["10:00-16:00"], "2": ["10:00-16:00"]}),
    ("Mon closed, Tue-Sun 10am-6pm", {"0": [], **{d: ["10:00-18:00"] for d in "123456"}}),
    ("Closed Mon, Tue-Sun 10am-6pm", {}),
    ("Mon-Fri 9-5", {}),  # no am/pm: 9 to 5 is not a sane stretch, so it is left out
    ("Mon-Fri 9-5 Sat", {}),
    ("Mon-Sat 10am-8pm, Sun", {}),
    ("Mon 10am-5pm, call 0722 123 456", {"0": ["10:00-17:00"]}),
    ("Fri - Sun 6pm-2am", {"4": ["18:00-02:00"], "5": ["18:00-02:00"], "6": ["18:00-02:00"]}),
    ("Sunday 12.30 to 16.00", {"6": ["12:30-16:00"]}),
    ("Open daily", {}),
    ("Since 2010-2020", {}),
    ("Mon 25:00-26:00", {}),
    # bare hours (no am/pm, no minutes) are never read as an overnight stretch
    ("Sat 10-4", {}),
    ("Sun 12-6", {}),
    ("Mon-Fri 11-4", {}),
    ("Sat 10 to 2", {}),
    ("Sat 9 - 1", {}),
    ("Sun 1-6", {}),
    ("Lunch Mon-Fri 11am - 3", {}),
    ("Sat 10 - 2am", {}),
    # what still reads right
    ("Mon-Fri 9-17", {d: ["09:00-17:00"] for d in "01234"}),
    ("Sat 18:00-02:00", {"5": ["18:00-02:00"]}),
    ("Sat 6pm-2am", {"5": ["18:00-02:00"]}),
    ("Sat 10am-2am", {"5": ["10:00-02:00"]}),
    ("Sat 00:00-24:00", {"5": ["00:00-24:00"]}),
])
def test_hours_lines(line, want):
    assert facts.hours_from_line(line) == want


@pytest.mark.parametrize("line, want", [
    ("Mo-Fr 10:00-22:00", {str(d): ["10:00-22:00"] for d in range(5)}),
    ("Mo-Fr 09:00-17:00, Sa 10:00-14:00", {**{d: ["09:00-17:00"] for d in "01234"}, "5": ["10:00-14:00"]}),
    ("Mo,Tu,We 09:00-17:00", {d: ["09:00-17:00"] for d in "012"}),
    ("Mo-Th 11:00-22:00; Fr-Su 11:00-23:30; ", {**{d: ["11:00-22:00"] for d in "0123"},
                                              **{d: ["11:00-23:30"] for d in "456"}}),
    ("Mo-Su 00:00-24:00", {d: ["00:00-24:00"] for d in WEEK}),
])
def test_schema_org_opening_hours_strings_keep_two_letter_days(line, want):
    assert facts.hours_from_line(line, schema=True) == want


def test_schema_org_opening_hours_in_a_page():
    html = ('<script type="application/ld+json">{"@type":"Restaurant","openingHours":'
            '["Mo-Fr 09:00-17:00","Sa 10:00-14:00"]}</script>')
    f = facts.from_jsonld(html, "https://jiko.example/menu")
    assert f.hours == {**{d: ["09:00-17:00"] for d in "01234"}, "5": ["10:00-14:00"]}


def test_a_closed_day_said_by_the_site_is_kept_and_an_unread_day_is_left_out():
    # Sunday's line says closed; Saturday's line cannot be read ("10-4").
    f = facts.from_text("Mon-Fri 9am-5pm\nSat 10-4\nSunday closed", "hours")
    assert f.hours == {**{d: ["09:00-17:00"] for d in "01234"}, "6": []}


def test_times_win_over_closed_read_elsewhere_for_the_same_day():
    for text in ("Sunday closed\nSun 10am-2pm", "Sun 10am-2pm\nSunday closed"):
        assert facts.from_text(text, "hours").hours == {"6": ["10:00-14:00"]}


def test_a_week_with_no_opening_time_is_not_stored():
    assert facts.from_text("Sunday closed", "hours").hours == {}


def test_schema_org_closed_all_day_is_closed_unless_it_has_dates():
    html = ('<script type="application/ld+json">{"@type":"Restaurant","openingHoursSpecification":['
            '{"dayOfWeek":"Monday","opens":"09:00","closes":"17:00"},'
            '{"dayOfWeek":"Sunday","opens":"00:00","closes":"00:00"},'
            '{"dayOfWeek":"Saturday","opens":"00:00","closes":"00:00","validFrom":"2026-12-24"},'
            '{"dayOfWeek":"Friday","opens":"10:00","closes":"10:00"}]}</script>')
    assert facts.from_jsonld(html, "https://jiko.example/hours").hours == {"0": ["09:00-17:00"], "6": []}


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
