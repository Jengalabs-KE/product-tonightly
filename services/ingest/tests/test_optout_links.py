"""An opt-out given as a link, written a little differently from the link we hold. Made-up names only."""

from __future__ import annotations

import pytest

from tonightly_ingest import wikiviews
from tonightly_ingest.commons_match import source_opted_out, url_opted_out
from tonightly_ingest.wikiviews_link import url_optout_ids

TITLE = "File:Plansy Test Rooftop.jpg"
PAGE = "commons.wikimedia.org/wiki/file:plansy_test_rooftop.jpg"


@pytest.mark.parametrize("pattern", [
    f"https://{PAGE}", f"https://{PAGE}/", f"http://{PAGE}", f"https://www.{PAGE}", f"https://{PAGE}?utm_source=x",
    "https://Commons.Wikimedia.ORG/wiki/File:Plansy_Test_Rooftop.jpg",
    "https://commons.m.wikimedia.org/wiki/file:plansy_test_rooftop.jpg",
])
def test_every_form_of_a_commons_file_page(pattern):
    assert url_opted_out(TITLE, [(pattern, "url")])


@pytest.mark.parametrize("pattern", [
    "https://commons.wikimedia.org/wiki/file:plansy_test", "https://commons.wikimedia.org/wiki/file:plansy_test_rooftop_2.jpg",
    "https://commons.wikimedia.org/wiki/file:other.jpg",
])
def test_another_commons_file_is_left_alone(pattern):
    assert not url_opted_out(TITLE, [(pattern, "url")])


@pytest.mark.parametrize("pattern, stopped", [
    ("commons.wikimedia.org", True), ("https://www.wikimedia.org/", True),
    ("http://Commons.wikimedia.org/?utm_source=x", True),
    ("commons.m.wikimedia.org", True), ("notwikimedia.org", False), ("media.org", False),
])
def test_a_domain_that_names_commons(pattern, stopped):
    assert source_opted_out([(pattern, "domain")]) is stopped


ARTICLE = "en.wikipedia.org/wiki/test_rooftop"
LINKS = [("A", "en", "Test Rooftop"), ("B", "en", "Test Rooftop Bar"), ("C", "sw", "Test Rooftop")]


@pytest.mark.parametrize("pattern", [
    f"https://{ARTICLE}", f"https://{ARTICLE}/", f"http://{ARTICLE}", f"https://www.{ARTICLE}", ARTICLE,
    f"https://{ARTICLE}?utm_source=x", "https://EN.Wikipedia.org/wiki/Test_Rooftop#History", "https://en.m.wikipedia.org/wiki/test_rooftop/",
])
def test_every_form_of_a_wikipedia_article(pattern):
    assert url_optout_ids(LINKS, [pattern]) == ["A"]


@pytest.mark.parametrize("pattern, stopped", [
    ("wikipedia.org", True), ("en.wikipedia.org", True), ("sw.wikipedia.org", True), ("wikimedia.org", True),
    ("https://www.wikipedia.org/", True), ("https://en.m.wikipedia.org", True), ("de.wikipedia.org", False),
    ("commons.wikimedia.org", False), ("mywikipedia.org", False),
])
def test_a_domain_that_names_wikipedia(pattern, stopped):
    assert wikiviews.domains_name_wikipedia([pattern]) is stopped
