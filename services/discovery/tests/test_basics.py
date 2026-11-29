from discovery import privacy, taxonomy
from discovery.fetch import Blocked, PoliteFetcher, Response, SourceBlocked, FetchError
from discovery.optout import OptOutList

import pytest


def test_scrub_removes_kenyan_and_international_numbers_and_emails():
    text = "Call 0712 345 678 or +254 733 123456, email host@example.com, or +44 20 7946 0000"
    out = privacy.scrub(text)
    assert "0712" not in out and "733" not in out and "7946" not in out
    assert "example.com" not in out


def test_personal_mpesa_flagged_but_paybill_is_fine():
    assert privacy.asks_personal_mpesa("Tickets KES 500, M-Pesa 0712345678 to reserve")
    assert privacy.asks_personal_mpesa("Send money to 0712 345 678 via M-Pesa")
    assert not privacy.asks_personal_mpesa("Pay via M-Pesa Paybill 123456, account TICKET")
    assert not privacy.asks_personal_mpesa("Tickets on the door")


def test_business_phone_normalised():
    assert privacy.normalise_business_phone("0712 345 678") == "+254712345678"
    assert privacy.normalise_business_phone("+254 20 123 4567") == "+254201234567"
    assert privacy.normalise_business_phone("call us") is None


def test_taxonomy_keywords_and_types():
    assert taxonomy.from_text("Female Founders Breakfast: Nairobi")[0] == "business"
    assert taxonomy.from_text("Amapiano DJ party all night")[0] == "nightlife"
    assert taxonomy.from_text("Film Festival Premiere")[0] == "culture"
    assert taxonomy.from_text("Something happening")[0] == "events"
    assert taxonomy.from_schema_types(["BarOrPub"]) == "drinks"
    assert taxonomy.from_google_categories(["Night club", "Bar"]) == "nightlife"
    assert taxonomy.from_google_categories(["Italian restaurant"]) == "food"
    assert len(taxonomy.CATEGORIES) == 10


def test_optout_matches_subdomains_paths_and_names():
    o = OptOutList()
    o.add("domains", "https://www.blocked-venue.co.ke/events")
    o.add("urls", "https://tickets.example.com/e/123")
    o.add("venues", "The Quiet Lounge")
    assert o.url_blocked("https://events.blocked-venue.co.ke/x")
    assert o.url_blocked("https://tickets.example.com/e/123?ref=x")
    assert not o.url_blocked("https://tickets.example.com/e/124")
    assert o.venue_blocked("the quiet  lounge!")


class FakeTransport:
    def __init__(self, pages):
        self.pages = pages
        self.calls = []

    def __call__(self, url, headers, timeout):
        self.calls.append(url)
        assert "Cookie" not in headers and "Authorization" not in headers
        status, text, ctype, final = self.pages.get(url, (404, "", "text/html", url))
        return Response(url=url, status=status, text=text, content_type=ctype, final_url=final)


def make(pages, **kw):
    t = FakeTransport(pages)
    clock = {"t": 0.0}
    sleeps = []

    def sleep(s):
        sleeps.append(s)
        clock["t"] += s

    f = PoliteFetcher(transport=t, sleep=sleep, clock=lambda: clock["t"], **kw)
    return f, t, sleeps


def test_robots_disallow_is_obeyed():
    f, t, _ = make({
        "https://a.test/robots.txt": (200, "User-agent: *\nDisallow: /private", "text/plain", ""),
        "https://a.test/events": (200, "ok", "text/html", ""),
    })
    assert f.get("https://a.test/events").text == "ok"
    with pytest.raises(Blocked):
        f.get("https://a.test/private/page")


def test_unreadable_robots_means_fetch_nothing():
    f, _, _ = make({"https://b.test/robots.txt": (500, "", "text/plain", "")})
    with pytest.raises(Blocked):
        f.get("https://b.test/events")


def test_rate_limit_and_crawl_delay():
    f, _, sleeps = make({
        "https://c.test/robots.txt": (200, "User-agent: *\nCrawl-delay: 10", "text/plain", ""),
        "https://c.test/1": (200, "1", "text/html", ""),
        "https://c.test/2": (200, "2", "text/html", ""),
    }, min_interval=2.0)
    f.get("https://c.test/1")
    f.get("https://c.test/2")
    assert sleeps and max(sleeps) == pytest.approx(10.0)


def test_pushback_stops_source_without_retry():
    f, t, _ = make({
        "https://d.test/1": (429, "slow down", "text/html", ""),
        "https://d.test/2": (200, "fine", "text/html", ""),
    })
    with pytest.raises(SourceBlocked):
        f.get("https://d.test/1")
    with pytest.raises(SourceBlocked):
        f.get("https://d.test/2")
    assert "https://d.test/2" not in t.calls


def test_captcha_and_login_wall_stop_source():
    f, _, _ = make({
        "https://e.test/1": (200, "<html><title>Just a moment...</title>", "text/html", ""),
        "https://g.test/1": (200, "<html>sign in</html>", "text/html", "https://g.test/accounts/login?next=1"),
    })
    with pytest.raises(SourceBlocked):
        f.get("https://e.test/1")
    with pytest.raises(SourceBlocked):
        f.get("https://g.test/1")


def test_optout_never_fetched_and_404_is_error():
    o = OptOutList()
    o.add("domains", "nope.test")
    f, t, _ = make({}, optout=o)
    with pytest.raises(Blocked):
        f.get("https://nope.test/x")
    assert t.calls == []
    with pytest.raises(FetchError):
        f.get("https://h.test/missing")
