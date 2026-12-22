"""Event matching v2 (pex12): sure keys, "sources disagree" goes to a person, live listings, undo.

The labelled set (fixtures/event_pairs.json) holds 60 made-up pairs: 30 are one event, 30 are not.
Done when: 0 wrong merges and at least 27 of 30 true merges; undo still works.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta

import pytest
from conftest import FIXTURES, NAIROBI

from discovery.dedupe import (
    APART,
    ASK,
    SAME,
    LiveEvent,
    dedupe,
    event_verdict,
    match_live_event,
)
from discovery.models import Event, SourceLink, SourceType

SET = json.loads((FIXTURES / "event_pairs.json").read_text())
PAIRS = SET["pairs"]
VENUES = SET["venues"]


def sighting(pair_id: str, side: str, spec: dict, now: datetime) -> Event:
    venue = VENUES.get(spec.get("v")) if spec.get("v") else None
    lat = lng = None
    if spec.get("at"):
        lat, lng = spec["at"]
    elif venue and spec.get("ll", True):
        lat, lng = venue["lat"], venue["lng"]
    src = spec.get("src", "tix-a")
    url = spec.get("tk") or f"https://{src}.test/{pair_id}-{side}"
    ev = Event(
        id=f"{pair_id}-{side}",
        title=spec["t"],
        start=datetime.fromisoformat(spec["s"]).replace(tzinfo=NAIROBI) if spec.get("s") else None,
        end=None,
        timezone="Africa/Nairobi",
        category="music",
        venue_name=spec.get("vn") or (venue or {}).get("name"),
        venue_place_id=(venue or {}).get("place_id") if spec.get("pid", True) else None,
        lat=lat,
        lng=lng,
        ticket_url=spec.get("tk"),
        performers=list(spec.get("pf", [])),
        online=bool(spec.get("on", False)),
    )
    ev.sources = [SourceLink(src, SourceType(spec.get("st", "ticketing")), url, "test", now, spec.get("x"))]
    return ev


def outcome(pair: dict, now: datetime):
    a, b = sighting(pair["id"], "a", pair["a"], now), sighting(pair["id"], "b", pair["b"], now)
    res = dedupe([a, b], now)
    if len(res.clusters) == 1:
        return "merge", res
    return ("ask" if res.review_pairs else "apart"), res


def test_the_set_has_60_made_up_pairs_30_of_each():
    assert len(PAIRS) == 60 and len({p["id"] for p in PAIRS}) == 60
    assert sum(p["label"] == "same" for p in PAIRS) == 30
    assert sum(p["label"] == "different" for p in PAIRS) == 30


def test_done_when_no_wrong_merge_and_27_of_30_true_merges(now, capsys):
    wrong = [p["id"] for p in PAIRS if p["label"] == "different" and outcome(p, now)[0] == "merge"]
    merged = [p["id"] for p in PAIRS if p["label"] == "same" and outcome(p, now)[0] == "merge"]
    with capsys.disabled():
        print(f"\nevent pairs: wrong merges {len(wrong)} of 30; true merges {len(merged)} of 30")
    assert wrong == []
    assert len(merged) >= 27


@pytest.mark.parametrize("pair", PAIRS, ids=[p["id"] for p in PAIRS])
def test_each_pair_does_what_the_set_expects(pair, now):
    got, _ = outcome(pair, now)
    assert got == pair["expect"], pair["note"]


@pytest.mark.parametrize("pid", ["s29", "s30"])
def test_sources_that_disagree_go_to_a_person_with_the_reason(pid, now):
    pair = next(p for p in PAIRS if p["id"] == pid)
    got, res = outcome(pair, now)
    assert got == "ask"
    (_, _, score, why), = res.review_pairs
    assert why.startswith("sources disagree on ") and 0.6 <= score < 0.9
    # Both records carry the question, so scoring sends each to the queue (always_human).
    assert all(cl.possible_duplicates for cl in res.clusters)


def test_a_chain_never_merges_two_records_that_disagree(now):
    """A and C share a ticket link but disagree on the start; B looks like both. No merge joins A and C."""
    s29 = next(p for p in PAIRS if p["id"] == "s29")
    a = sighting("c", "a", s29["a"], now)
    c = sighting("c", "c", s29["b"], now)
    b = sighting("c", "b", {**s29["a"], "tk": None, "src": "venue-ngoma", "st": "venue_website"}, now)
    res = dedupe([a, b, c], now)
    for cl in res.clusters:
        assert not {"c-a", "c-c"} <= {m.id for m in cl.members}
    assert any({x, y} == {"c-a", "c-c"} for x, y, _, _ in res.review_pairs)


def test_v1_rules_would_have_merged_hard_negatives_that_v2_keeps_apart(now):
    """Two rooms of one building, two branches of one chain, early and late show: v1 merged all three."""
    for pid in ("d05", "d09", "d26"):
        pair = next(p for p in PAIRS if p["id"] == pid)
        a, b = sighting(pid, "a", pair["a"], now), sighting(pid, "b", pair["b"], now)
        v = event_verdict(a, b)
        assert v is None or v.outcome == APART, pid


# ---------------------------------------------------------------- review round 1 attacks (pex12 fix1)

ATTACKS = SET["attacks"]
GROUPS = SET["groups"]


@pytest.mark.parametrize("pair", ATTACKS, ids=[p["id"] for p in ATTACKS])
def test_attack_pairs_of_different_events_never_merge(pair, now):
    got, _ = outcome(pair, now)
    assert got != "merge", pair["note"]
    assert got == pair["expect"], pair["note"]


def _group(g: dict, now: datetime) -> list[Event]:
    return [sighting(g["id"], k, spec, now) for k, spec in g["members"].items()]


@pytest.mark.parametrize("g", GROUPS, ids=[g["id"] for g in GROUPS])
def test_groups_of_three_and_four_never_chain_through_a_third(g, now):
    items = _group(g, now)
    for order in (items, list(reversed(items))):
        res = dedupe(order, now)
        for x, y in g["never_together"]:
            for cl in res.clusters:
                ids = {m.id for m in cl.members}
                assert not {f"{g['id']}-{x}", f"{g['id']}-{y}"} <= ids, (g["note"], x, y)


def test_a_chain_of_neighbours_still_merges_what_is_sure(now):
    """A4b: the first two (an hour apart, one title, one venue) are one event; the ends are not joined."""
    g = next(x for x in GROUPS if x["id"] == "A4b")
    res = dedupe(_group(g, now), now)
    assert len(res.clusters) < 4
    assert max(len(cl.members) for cl in res.clusters) == 2


def test_the_attacks_add_no_wrong_merge_to_the_set(now):
    wrong = [p["id"] for p in ATTACKS if outcome(p, now)[0] == "merge"]
    assert wrong == []


def test_doors_and_show_an_hour_apart_still_merge(now):
    pair = next(p for p in PAIRS if p["id"] == "s06")
    assert outcome(pair, now)[0] == "merge"


def test_two_shows_2h30_apart_with_no_link_go_to_a_person_with_the_reason(now):
    pair = next(p for p in ATTACKS if p["id"] == "A1")
    got, res = outcome(pair, now)
    assert got == "ask"
    (_, _, _, why), = res.review_pairs
    assert "90 minutes apart" in why


def test_an_organiser_link_is_not_a_sure_key(now):
    for pid in ("A3", "A3b", "A3c"):
        pair = next(p for p in ATTACKS if p["id"] == pid)
        a, b = sighting(pid, "a", pair["a"], now), sighting(pid, "b", pair["b"], now)
        assert event_verdict(a, b) is None, pid


def test_a_link_of_unknown_kind_is_a_sure_key_when_the_titles_are_alike(now):
    pair = next(p for p in ATTACKS if p["id"] == "A3d")
    a = sighting("k", "a", {**pair["a"], "t": "Jazz Brunch"}, now)
    b = sighting("k", "b", {**pair["b"], "t": "Jazz Brunch Special", "s": "2026-12-06T10:00"}, now)
    v = event_verdict(a, b)
    assert v is not None and v.outcome == SAME and v.why == "same ticket link"


def test_a_kept_apart_pair_stays_apart_through_a_third(now):
    """A person split a and b; a third record that looks like both cannot join them again."""
    a, b = _pair("s05", now)
    c = sighting("s05", "c", next(p for p in PAIRS if p["id"] == "s05")["a"], now)
    c.sources = [SourceLink("venue-baraka", SourceType("venue_website"), "https://x.test/c", "test", now, None)]
    res = dedupe([a, b, c], now, keep_apart={frozenset((a.id, b.id))})
    for cl in res.clusters:
        assert not {a.id, b.id} <= {m.id for m in cl.members}


# ---------------------------------------------------------------- matching against live events


def live_from(ev: Event, lid: str) -> LiveEvent:
    return LiveEvent(id=lid, title=ev.title, start=ev.start, place_id=ev.venue_place_id, venue_name=ev.venue_name,
                     lat=ev.lat, lng=ev.lng, ticket_url=ev.ticket_url, online=ev.online, performers=ev.performers)


def known_sources(store, events: list[Event], now: datetime) -> None:
    """A run registers its sources before it saves what they said; Postgres holds the store to that."""
    store.seed_source_checks({s.source: 0 for e in events for s in e.sources}, now)


def _pair(pid: str, now: datetime) -> tuple[Event, Event]:
    p = next(x for x in PAIRS if x["id"] == pid)
    return sighting(pid, "a", p["a"], now), sighting(pid, "b", p["b"], now)


def test_a_new_sighting_attaches_to_the_one_live_listing_it_matches(now):
    live_a, new = _pair("s05", now)
    other, _ = _pair("d29", now)
    m = match_live_event(new, [live_from(other, "L-other"), live_from(live_a, "L-1")])
    assert m is not None and m.outcome == SAME and m.listing_ids == ["L-1"]


def test_a_live_listing_with_the_same_ticket_link_attaches_even_with_another_title(now):
    live_a, new = _pair("s11", now)
    m = match_live_event(new, [live_from(live_a, "L-nye")])
    assert m is not None and m.outcome == SAME and m.why == "same ticket link"


def test_a_live_listing_whose_facts_disagree_goes_to_a_person(now):
    live_a, new = _pair("s29", now)
    m = match_live_event(new, [live_from(live_a, "L-hl")])
    assert m is not None and m.outcome == ASK and m.listing_ids == ["L-hl"] and "sources disagree" in m.why


def test_two_live_listings_that_both_match_go_to_a_person(now):
    live_a, new = _pair("s05", now)
    twin = live_from(live_a, "L-2")
    m = match_live_event(new, [live_from(live_a, "L-1"), twin])
    assert m is not None and m.outcome == ASK and sorted(m.listing_ids) == ["L-1", "L-2"]


def test_a_different_event_is_new(now):
    for pid in ("d01", "d07", "d09", "d12", "d14"):
        live_a, new = _pair(pid, now)
        assert match_live_event(new, [live_from(live_a, "L")]) is None, pid


def test_no_live_listings_means_new(now):
    _, new = _pair("s05", now)
    assert match_live_event(new, []) is None


# ---------------------------------------------------------------- undo


def test_a_person_keeping_a_pair_apart_wins_over_a_sure_key(now):
    a, b = _pair("s11", now)
    assert len(dedupe([a, b], now).clusters) == 1
    res = dedupe([a, b], now, keep_apart={frozenset((a.id, b.id))})
    assert len(res.clusters) == 2 and res.review_pairs == []


def test_a_person_saying_same_merges_a_pair_the_sources_disagree_on(now):
    a, b = _pair("s29", now)
    res = dedupe([a, b], now, same={frozenset((a.id, b.id))})
    assert len(res.clusters) == 1 and res.clusters[0].possible_duplicates == []


def test_undo_of_an_event_merge_in_the_store_splits_and_stays_split(make_store, now):
    store = make_store()
    a, b = _pair("s01", now)
    known_sources(store, [a, b], now)
    res = dedupe([a, b], now)
    (cl,) = res.clusters
    assert cl.merge is not None and sorted(cl.merge.member_ids) == ["s01-a", "s01-b"]
    from discovery.scoring import Decision, Verdict

    store.save(cl, Verdict(Decision.PUBLISH, 0.9, {}, {}, []), now, now + timedelta(days=1))
    ids = store.undo_merge(cl.item.id, now, "ops-test")
    assert sorted(ids) == ["s01-a", "s01-b"]
    keep_apart, same = store.merge_rules()
    assert frozenset(("s01-a", "s01-b")) in keep_apart
    again = dedupe([a, b], now, keep_apart=keep_apart, same=same)
    assert len(again.clusters) == 2


# ---------------------------------------------------------------- review round 2 (pex12 fix2)

ONE_EVENT = SET["one_event_groups"]


@pytest.mark.parametrize("g", ONE_EVENT, ids=[g["id"] for g in ONE_EVENT])
def test_a_post_missing_a_fact_joins_the_event_instead_of_splitting_it(g, now):
    """A missing start or venue is not a disagreement: the group is one event, in either input order."""
    items = _group(g, now)
    for order in (items, list(reversed(items))):
        res = dedupe(order, now)
        assert len(res.clusters) == 1, g["note"]
        assert len(res.clusters[0].members) == 3


@pytest.mark.parametrize("g", ONE_EVENT, ids=[g["id"] for g in ONE_EVENT])
def test_a_live_event_stays_live_when_a_later_post_misses_a_fact(g, make_store, now):
    from discovery.scoring import Decision, Verdict

    store = make_store()
    items = _group(g, now)
    known_sources(store, items, now)
    by_key = dict(zip(g["members"], items))
    first = [by_key[k] for k in g["first_two"]]
    (cl,) = dedupe(first, now).clusters
    assert len(cl.members) == 2
    store.save(cl, Verdict(Decision.PUBLISH, 0.9, {}, {}, []), now, now + timedelta(days=1))
    item_id = cl.item.id
    assert store.get(item_id)["visibility"] == "live"
    # Night 2: the post arrives; the store re-merges it with every stored sighting.
    later = now + timedelta(days=1)
    stored = [m for _, m in store.stored_members()]
    existing = {r[0]: 0 for r in store.db.execute("select id from discovery_items").fetchall()}
    res = dedupe([by_key[g["late"]]] + stored, later, existing_ids=existing)
    assert len(res.clusters) == 1 and len(res.clusters[0].members) == 3
    assert res.clusters[0].item.id == item_id
    store.save(res.clusters[0], Verdict(Decision.PUBLISH, 0.9, {}, {}, []), later, later + timedelta(days=1))
    assert store.get(item_id)["visibility"] == "live"


# ---------------------------------------------------------------- a shared link alone is not proof (pl3 fix4)

LINK = "https://tix.test/e/quiz-night"


def _linked(now, key: str, src: str, ext: str, address: str | None = None, start: str = "2026-12-09T19:00") -> Event:
    spec = {"t": "Quiz Night", "s": start, "v": "Java House", "tk": LINK, "src": src, "x": ext}
    ev = sighting("fix4", key, spec, now)
    ev.address = address
    return ev


@pytest.mark.parametrize(
    "kw_a, kw_b, why",
    [
        (dict(src="p", ext="q1"), dict(src="p", ext="q2"), "two ids"),
        (dict(src="p", ext="q1"), dict(src="p", ext="q2", start="2026-12-09T19:30"), "two ids"),
        (dict(src="p", ext="q1", address="Westlands Road"), dict(src="r", ext="z9", address="Ngong Road"), "address"),
    ],
)
def test_a_shared_link_with_two_ids_or_two_addresses_goes_to_a_person(now, kw_a, kw_b, why):
    a, b = _linked(now, "a", **kw_a), _linked(now, "b", **kw_b)
    v = event_verdict(a, b)
    assert v is not None and v.outcome == ASK and why in v.why
    res = dedupe([a, b], now)
    assert len(res.clusters) == 2 and len(res.review_pairs) == 1


@pytest.mark.parametrize(
    "kw_a, kw_b",
    [
        (dict(src="p", ext="q1"), dict(src="r", ext="z9")),
        (dict(src="p", ext="q1", address="Westlands Road"), dict(src="r", ext="z9")),
        (dict(src="p", ext="q1", address="Westlands Road"), dict(src="r", ext="z9", address="Westlands Rd, Nairobi")),
        (dict(src="p", ext="q1", address="Westlands Road"),
         dict(src="r", ext="z9", address="Example Tower, Westlands Road, Nairobi, Kenya")),
        (dict(src="p", ext="q1", address="Java House, Westlands Road"),
         dict(src="r", ext="z9", address="Westlands Road, Nairobi 00100, KE")),
        (dict(src="p", ext="q1", address="Westlands Road"), dict(src="p", ext="q1", address="Ngong Road")),
    ],
)
def test_a_real_duplicate_on_a_shared_link_still_merges(now, kw_a, kw_b):
    """Two sources of one event, or one listing read again (same id): one record."""
    a, b = _linked(now, "a", **kw_a), _linked(now, "b", **kw_b)
    assert len(dedupe([a, b], now).clusters) == 1
