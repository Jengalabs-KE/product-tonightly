from datetime import datetime, timedelta

from discovery.config import load_city
from discovery.dedupe import KnownVenue, VenueRegistry, dedupe, similarity, place_match
from discovery.models import Decision, Event, ItemKind, Place, RawItem, SourceType
from discovery.normalise import normalise, parse_price
from discovery.scoring import ScoringContext, SourceHistory, decide, score

from helpers import FIXTURES, collect, fixture_ctx


def city():
    return load_city("nairobi", FIXTURES / "config")


def raw_event(now, source="luma:nairobi", st=SourceType.TICKETING, **fields):
    base = {"title": "Jazz Night", "start": now + timedelta(days=1), "venue_name": "Ngoma Lounge", "lat": -1.285, "lng": 36.822,
            "ticket_url": "https://luma.com/jazz"}
    base.update(fields)
    return RawItem(source=source, source_type=st, url="https://x.test/feed", licence="t", fetched_at=now,
                   kind=ItemKind.EVENT, fields=base, external_id=f"{source}:{base['title']}:{base['start']}")


def ctx(now, **kw):
    venues = VenueRegistry([KnownVenue("plc_ngoma", "Ngoma Lounge", -1.285, 36.822, True)])
    history = {s: SourceHistory(checks=50) for s in ("luma:nairobi", "jsonld:seeds", "ical:venues")}
    return ScoringContext(city=city(), now=now, venues=venues, history=history, link_checker=lambda u, i: True, **kw)


def test_price_parsing_and_free():
    assert parse_price("Tickets KES 1,500 early bird, Ksh 2000 at the door", "KES") == (1500, 2000, "KES")
    assert parse_price("Entry 500/- only", "KES") == (500, 500, "KES")
    assert parse_price("$20 online", "KES") == (20, 20, "USD")
    ev = normalise(raw_event(datetime(2026, 12, 3, tzinfo=city().tz), _text="Free entry before 10pm"), city())
    assert ev.is_free and "free" in ev.tags


def test_normaliser_shapes_event(now):
    ev = normalise(raw_event(now, title="Amapiano Rooftop Party", organiser="Felix Example",
                             _text="Strictly 18+. KES 1,500. Call 0712 345 678", address="Waiyaki Way, Westlands, Nairobi"), city())
    assert isinstance(ev, Event)
    assert ev.category == "nightlife" and ev.currency == "KES" and ev.price_min == 1500
    assert ev.area == "Westlands" and ev.timezone == "Africa/Nairobi"
    assert ev.organiser is None and "organiser_withheld" in ev.flags  # may be a person
    assert "0712" not in repr(ev)
    assert ev.short_description.startswith("Nightlife at Ngoma Lounge")


def test_long_titles_are_shortened(now):
    ev = normalise(raw_event(now, title="A " * 80), city())
    assert len(ev.title) <= 91


def test_title_similarity():
    assert similarity("Amapiano Rooftop Party", "Amapiano Rooftop Party!") > 0.95
    assert similarity("Jazz Night", "Comedy Night") < 0.7


def test_event_dedupe_merges_three_sources_and_keeps_links(now):
    c = fixture_ctx(now)
    items = []
    for sid in ("luma:nairobi", "ical:venues", "jsonld:seeds"):
        items += [normalise(r, c.city) for r in collect(sid, c).items]
    res = dedupe(items, now)
    party = [cl for cl in res.clusters if isinstance(cl.item, Event) and "Amapiano" in cl.item.title]
    assert len(party) == 1
    cl = party[0]
    assert {s.source for s in cl.item.sources} == {"luma:nairobi", "ical:venues", "jsonld:seeds"}
    # most reliable field wins: ticketing page (Luma, JSON-LD) over the venue calendar for the title
    assert cl.item.title == "Amapiano Rooftop Party"
    assert cl.item.price_min == 1500 and cl.merge.field_winners["price_min"] in ("jsonld:seeds", "ical:venues", "luma:nairobi")
    assert len(cl.merge.member_ids) == 3
    # different weeks of a series are not merged
    jazz = [cl for cl in res.clusters if isinstance(cl.item, Event) and cl.item.title == "Jazz Thursdays"]
    assert len(jazz) == 3


def test_place_dedupe_rules(now):
    c = fixture_ctx(now)
    items = [normalise(r, c.city) for r in collect("vendor:apify", c).items + collect("jsonld:seeds", c).items if r.kind == ItemKind.PLACE]
    res = dedupe(items, now)
    jiko = [cl for cl in res.clusters if cl.item.name == "Jiko Collective Kitchen"]
    assert len(jiko) == 1 and len(jiko[0].item.sources) == 2  # vendor + venue's own markup
    mtaa = [cl for cl in res.clusters if cl.item.name.startswith("Mtaa Social")]
    assert len(mtaa) == 2 and all(cl.possible_duplicates for cl in mtaa)  # 0.6-0.9: a person decides
    a = Place(id="a", name="Java House", category="food", lat=-1.26, lng=36.80)
    b = Place(id="b", name="Java House", category="food", lat=-1.30, lng=36.78)
    assert place_match(a, b) is None  # chain branches far apart


def test_confidence_formula_and_publish(now):
    c = ctx(now)
    a = normalise(raw_event(now), c.city)
    b = normalise(raw_event(now, source="jsonld:seeds", st=SourceType.STRUCTURED_MARKUP, title="Jazz Night!"), c.city)
    cl = [x for x in dedupe([a, b], now).clusters][0]
    conf, parts, pens = score(cl, c)
    assert parts == {"source_reliability": 0.9, "field_completeness": 1.0, "cross_source_agreement": 1.0,
                     "link_check": 1.0, "venue_known": 1.0}
    assert conf == 0.97 and not pens
    assert decide(cl, c).decision == Decision.PUBLISH


def test_single_source_unknown_venue_goes_to_queue_or_hold(now):
    c = ctx(now)
    ev = normalise(raw_event(now, venue_name="Somewhere New", lat=-1.20, lng=36.90), c.city)
    cl = dedupe([ev], now).clusters[0]
    v = decide(cl, c)
    assert v.decision == Decision.QUEUE and 0.6 <= v.confidence < 0.9
    weak = normalise(raw_event(now, source="submissions:form", st=SourceType.USER_SUBMISSION, venue_name="Somewhere New",
                               lat=-1.20, lng=36.90, ticket_url=None), c.city)
    c.history["submissions:form"] = SourceHistory(checks=50)
    v = decide(dedupe([weak], now).clusters[0], c)
    assert v.decision == Decision.REJECT and v.hold_until == now + timedelta(days=7)


def test_always_human_rules(now):
    c = ctx(now)
    cases = {
        "asks for payment to a personal M-Pesa number": dict(_text="Pay M-Pesa 0712345678"),
        "looks like a private party": dict(_text="Invite only. DM for location"),
        "free event at a new venue": dict(venue_name="Brand New Spot", lat=-1.20, lng=36.90, _text="Free entry"),
        "business event with no named organiser": dict(title="Fintech Founders Summit"),
        "claims a government or big-brand partnership": dict(_text="In partnership with the Ministry of ICT"),
    }
    from discovery.adapters.feeds import text_flags
    for reason, extra in cases.items():
        r = raw_event(now, **extra)
        r.flags |= text_flags(r.fields["title"], r.fields.get("_text", ""))
        v = decide(dedupe([normalise(r, c.city)], now).clusters[0], c)
        assert v.decision == Decision.QUEUE and any(reason in x for x in v.reasons), (reason, v.reasons)


def test_new_source_first_20_go_to_a_person(now):
    c = ctx(now)
    c.history["luma:nairobi"] = SourceHistory(checks=3)
    v = decide(dedupe([normalise(raw_event(now), c.city)], now).clusters[0], c)
    assert v.decision == Decision.QUEUE and "new source luma:nairobi (3 of 20 checks)" in v.reasons


def test_hard_rejects(now):
    c = ctx(now)
    for extra, why in [
        (dict(start=now - timedelta(days=2)), "already over"),
        (dict(online=True), "online only"),
        (dict(lat=-4.3, lng=39.5), "outside Nairobi"),
        (dict(start=None), "no date"),
        (dict(ical_status="CANCELLED"), "already cancelled"),
    ]:
        v = decide(dedupe([normalise(raw_event(now, **extra), c.city)], now).clusters[0], c)
        assert v.decision == Decision.REJECT and any(why in r for r in v.reasons), (why, v.reasons)


def test_penalties(now):
    c = ctx(now)
    ev = normalise(raw_event(now, start=now + timedelta(days=200), price_min=900000), c.city)
    ev.flags |= {"date_ambiguous", "model_disagreed"}
    _, _, pens = score(dedupe([ev], now).clusters[0], c)
    assert pens == {"date_ambiguous": 0.2, "model_disagreed": 0.2, "far_future": 0.1, "price_looks_wrong": 0.1}


def test_opening_soon_and_closure_always_human(now):
    c = fixture_ctx(now)
    sc = ctx(now)
    sc.history["submissions:form"] = SourceHistory(checks=200)
    changes = [normalise(r, c.city) for r in collect("submissions:form", c).items if r.kind == ItemKind.VENUE_CHANGE]
    for cl in dedupe(changes, now).clusters:
        v = decide(cl, sc)
        assert v.decision == Decision.QUEUE
        assert any(r.startswith("venue change") for r in v.reasons)
    closure = [cl for cl in dedupe(changes, now).clusters if cl.item.name == "Ngoma Lounge"][0]
    assert "closure needs two independent signals" in decide(closure, sc).reasons
