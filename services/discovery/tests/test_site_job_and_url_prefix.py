"""A no-parser site can be opened for one named job only; a URL takedown covers links under the target."""

from dataclasses import replace

import pytest
from discovery import sites
from discovery.fetch import Blocked, PoliteFetcher, Response
from discovery.store import _under_url

URL = "https://www.meetup.com/some-group/events/1/"


@pytest.fixture
def opened(monkeypatch):
    monkeypatch.setitem(sites.SITES, "meetup", replace(sites.SITES["meetup"], job="scrape:x"))


def test_closed_for_everyone_by_default():
    assert sites.no_parser_site(URL) is not None
    assert sites.no_parser_site(URL, "scrape:x") is not None  # the entry names no job


def test_open_for_the_named_job_only(opened):
    assert sites.no_parser_site(URL, "scrape:x") is None
    for job in (None, "", "scrape:y", "feed:z"):
        assert sites.no_parser_site(URL, job) is not None
    with pytest.raises(sites.SiteNotAllowed):
        sites.check_source("scrape:x", "jsonld", {"urls": [URL]})
    sites.check_source("scrape:x", "meetup", {"urls": [URL]}, job="scrape:x")


def test_fetcher_job_is_the_only_way_in(opened):
    calls = []

    def transport(url, headers, timeout):
        calls.append(url)
        return Response(url=url, status=404, text="", final_url=url)

    for job in (None, "scrape:y"):
        with pytest.raises(Blocked):
            PoliteFetcher(transport=transport, job=job).get(URL)
    assert calls == []


def test_url_prefix_is_on_a_path_segment_boundary():
    assert _under_url("meetup.com/group-a", "meetup.com/group-a")
    assert _under_url("meetup.com/group-a/events/1", "meetup.com/group-a")
    assert not _under_url("meetup.com/group-ab/events/1", "meetup.com/group-a")
    assert not _under_url("meetup.com/group-a", "")
