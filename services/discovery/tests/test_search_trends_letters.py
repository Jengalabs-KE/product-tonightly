"""pdseed-p1: letter-shaped symbols and Latin letters with no plain form in the search-trend filter.

Offline: SQLite and a made-up feed built here; no live call anywhere. Every name is made up.
"""

from __future__ import annotations

from datetime import datetime, timezone
from xml.sax.saxutils import escape

import pytest

from discovery import search_trends as st
from discovery.config import load_city
from discovery.fetch import PoliteFetcher, Response
from discovery.optout import OptOutList
from discovery.store import Store

FEED = "https://trends.google.com/trending/rss?geo=KE"
NOW = datetime(2026, 12, 8, 14, 20, tzinfo=timezone.utc)
SID = "gtrends:nairobi"


def known(*names: str) -> Store:
    s = Store()
    for i, name in enumerate(names):
        s.db.execute(
            """insert into discovery_items (id, kind, title, category, status, confidence, decision, visibility, payload,
                 first_seen, last_checked, updated_at)
               values (?, 'place', ?, 'music', 'scheduled', 0.95, 'publish', 'live', '{}', ?, ?, ?)""",
            (f"pl_{i}", name, NOW.isoformat(), NOW.isoformat(), NOW.isoformat()))
    s.db.commit()
    return s


def city():
    c = load_city("nairobi")
    c.source(SID).enabled = True
    return c


def read(s: Store, titles: list[str], optout: OptOutList | None = None) -> st.TrendRun:
    """One whole hourly run over a made-up feed holding these titles."""
    items = "".join(f"<item><title>{escape(t)}</title><ht:approx_traffic>500+</ht:approx_traffic></item>" for t in titles)
    xml = f'<?xml version="1.0"?><rss xmlns:ht="{st.HT_NS}" version="2.0"><channel>{items}</channel></rss>'

    def transport(url, headers, timeout):
        if url == FEED:
            return Response(url=url, status=200, text=xml, content_type="application/rss+xml", final_url=url)
        return Response(url=url, status=404, text="", final_url=url)

    optout = optout or OptOutList()
    fetcher = PoliteFetcher(transport=transport, optout=optout, min_interval=0, sleep=lambda s: None)
    return st.run_once(city(), s, fetcher, optout, NOW, state=st.RunState(None), force=True)


def stored(s: Store) -> list[str]:
    return sorted(r["term"] for r in st.rows(s.db, SID))


def spell(word: str, a: int) -> str:
    """A made-up name written with another block of letter shapes, starting at code point `a`."""
    return "".join(chr(a + ord(c) - ord("a")) for c in word)


# ------------------------------------------------------------------ names written in symbols


@pytest.mark.parametrize("hidden", [
    spell("jane", 0x1F170),            # negative squared letters
    spell("jane", 0x1F150),            # negative circled letters
    spell("jane", 0x1F1E6),            # regional indicators
    spell("jane", 0xE0061),            # invisible tag characters
    "\u0363\u0364\u0365\u0366",        # combining small letters
    "\ue000\ue001",                    # private use: could be drawn as anything
])
def test_a_name_written_in_letter_shaped_symbols_is_never_stored(hidden):
    s = known("Mawingu Rooftop")
    res = read(s, [f"Mawingu Rooftop {hidden}"])
    assert (res.status, res.kept, res.dropped) == ("ok", 0, 1) and stored(s) == []


def test_accents_and_punctuation_are_still_kept():
    s = known("Mawingu Rooftop")
    read(s, ["Mawingú Rooftop", "Mawingu Rooftop – tonight"])
    assert stored(s) == sorted(["Mawingú Rooftop", "Mawingu Rooftop – tonight"])


# ------------------------------------------------------------------ known venues with ø, ß, æ, ł or đ


@pytest.mark.parametrize("venue", ["Brød Bakery", "Straße Lounge", "Æther Club", "Łódź Bar", "Đông Kitchen", "Œuf Café"])
def test_a_known_venue_with_such_a_letter_is_kept_however_it_is_cased(venue):
    s = known(venue)
    title = venue.replace("ß", "ẞ").upper() + " tonight"  # plain upper() would write "SS", another spelling
    res = read(s, [title])
    assert (res.kept, res.dropped) == (1, 0) and stored(s) == [title]


@pytest.mark.parametrize("title", [
    "Brod Bakery",            # spelled without the letter: not the known name
    "Brd Bakery",             # the letter left out
    "Bræd Bakery",            # another such letter
    "Brød Bakery Søren",      # a made-up person's name beside the venue
    "Brød Bakery ø",
    "Brød Bakery Кафе",
])
def test_such_a_letter_never_lets_an_unknown_word_through(title):
    s = known("Brød Bakery")
    res = read(s, [title])
    assert (res.kept, res.dropped) == (0, 1) and stored(s) == []


@pytest.mark.parametrize("typed", ["Brød Bakery", "brød bakery", "Brod Bakery"])
def test_a_takedown_still_keeps_such_a_venue_out(typed):
    optout = OptOutList()
    optout.add("venues", typed)
    s = known("Brød Bakery")
    assert read(s, ["Brød Bakery"], optout).kept == 0 and stored(s) == []


@pytest.mark.parametrize("typed", ["Brød Bakery", "Brod Bakery"])
def test_a_term_takedown_removes_rows_already_stored_with_such_a_letter(typed, tmp_path):
    s = known("Brød Bakery")
    read(s, ["Brød Bakery"])
    assert stored(s) == ["Brød Bakery"]
    optout = OptOutList(path=tmp_path / "optout.json")
    assert st.takedown_term(s, optout, typed, "drill", NOW) == 1 and stored(s) == []
    assert read(s, ["Brød Bakery"], optout).kept == 0
