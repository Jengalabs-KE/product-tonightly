"""Matcher: name + distance + category decide matched, new or unsure. Pure Python, no database."""

from tonightly_ingest.match import Venue, match, name_similarity

# 0.001 degrees of latitude is about 111 m.
LAT, LNG = -1.28, 36.82


def ov(key, name, dlat=0.0, dlng=0.0, category="drinks", **kw):
    return Venue(key, name, LNG + dlng, LAT + dlat, category, **kw)


def om(key, name, dlat=0.0, dlng=0.0, category="drinks", **kw):
    return Venue(f"node/{key}", name, LNG + dlng, LAT + dlat, category, **kw)


def test_exact_match():
    r = match([om(1, "Fixture Rooftop Bar")], [ov("o1", "Fixture Rooftop Bar")])
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 0}
    assert r.matched[0].other.key == "o1"
    assert r.matched[0].evidence()["name_score"] == 1.0


def test_near_name_match():
    r = match(
        [om(1, "The Fixture Grill House Restaurant", 0.0002, category="food")],
        [ov("o1", "Fixture Grill House", category="drinks")],  # bar in one source, restaurant in the other
    )
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 0}
    assert r.matched[0].category_fit == "group"
    assert name_similarity("Café Ndovu", "Cafe Ndovu") == 1.0
    assert name_similarity("Fixture Lounge & Grill", "Fixture Lounge and Grill") == 1.0
    assert name_similarity("Fixture Rooftop", "Different Place") < 0.6


def test_same_name_two_km_apart_stays_two_venues():
    r = match([om(1, "Fixture Dance Club", 0.018, category="nightlife")],
              [ov("o1", "Fixture Dance Club", category="nightlife")])
    assert r.counts() == {"matched": 0, "new": 1, "unsure": 0}
    assert r.new[0].key == "node/1"


def test_chain_branch_joins_the_nearest_branch_only():
    branches = [ov("near", "Fixture Coffee", 0.0002, category="food"),
                ov("far", "Fixture Coffee", 0.016, category="food")]
    r = match([om(1, "Fixture Coffee", category="food")], branches)
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 0}
    assert r.matched[0].other.key == "near"


def test_chain_with_two_close_branches_goes_to_review():
    branches = [ov("a", "Fixture Coffee", 0.0003, category="food"),
                ov("b", "Fixture Coffee", -0.0006, category="food")]
    r = match([om(1, "Fixture Coffee", category="food")], branches)
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert r.unsure[0].reason == "two_candidates"


def test_two_osm_records_cannot_both_take_one_place():
    r = match([om(1, "Fixture Coffee", category="food"), om(2, "Fixture Coffee", 0.0005, category="food")],
              [ov("a", "Fixture Coffee", category="food")])
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 1}
    assert r.matched[0].osm.key == "node/1"
    assert r.unsure[0].osm.key == "node/2" and r.unsure[0].reason == "place_taken"


def test_unsure_matches_go_to_review_not_merged():
    # Same name, 280 m apart: maybe a move, maybe a second branch.
    far = match([om(1, "Fixture City Hotel", dlng=0.0025, category="hospitality")],
                [ov("o1", "Fixture City Hotel", category="hospitality")])
    assert far.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert far.unsure[0].reason == "weak_match" and far.unsure[0].other.key == "o1"
    # A related name 120 m away.
    near = match([om(1, "Fixture Rooftop Bar Westlands", 0.0011)], [ov("o1", "Fixture Rooftop")])
    assert near.counts() == {"matched": 0, "new": 0, "unsure": 1}
    # Same name, same spot, but a hotel and a nightclub: never auto-joined.
    clash = match([om(1, "Fixture Vibes", category="nightlife")], [ov("o1", "Fixture Vibes", category="hospitality")])
    assert clash.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert clash.unsure[0].category_fit == "clash"


def test_shared_phone_confirms_a_looser_name():
    # A spelling variant 120 m away: review on the name alone, the same venue with a shared phone.
    alone = match([om(1, "Fixture Ruftop", 0.0011)], [ov("o1", "Fixture Rooftop")])
    assert alone.counts() == {"matched": 0, "new": 0, "unsure": 1}
    r = match([om(1, "Fixture Ruftop", 0.0011, phone="+254 20 000 0001")],
              [ov("o1", "Fixture Rooftop", phone="020 000 0001")])
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 0}
    assert r.matched[0].contact


def test_closed_venues():
    # Both sources say closed: the same (closed) venue, joined.
    both = match([om(1, "Fixture Old Cinema", category="culture", status="closed_permanently")],
                 [ov("o1", "Fixture Old Cinema", category="culture", status="closed_permanently")])
    assert both.counts() == {"matched": 1, "new": 0, "unsure": 0}
    # One says closed, the other does not: a person checks.
    conflict = match([om(1, "Fixture Hills Resort", category="getaways", status="closed_permanently")],
                     [ov("o1", "Fixture Hills Resort", category="getaways", status="unverified")])
    assert conflict.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert conflict.unsure[0].reason == "status_conflict"
    # A closed OSM venue with nothing nearby is still loaded, as closed.
    alone = match([om(1, "Fixture Gone Bar", status="closed_permanently")], [])
    assert alone.counts() == {"matched": 0, "new": 1, "unsure": 0}
    assert alone.new[0].status == "closed_permanently"


def test_unrelated_neighbours_stay_apart():
    r = match([om(1, "Fixture Sushi", category="food")], [ov("o1", "Fixture Barbershop", category="other")])
    assert r.counts() == {"matched": 0, "new": 1, "unsure": 0}


def test_different_type_word_is_review_not_merge():
    """Review round 1, finding 2: a hotel's bar and its restaurant can be two places."""
    r = match([om(1, "Sky Bar", 0.0004, category="drinks")], [ov("o1", "Sky Restaurant", category="food")])
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert r.unsure[0].type_clash
    assert name_similarity("Sky Bar", "Sky Restaurant") <= 0.85
    for a, b in (("Galileo Lounge", "Galileo Restaurant"), ("Mercury Lounge", "Mercury Bar")):
        assert name_similarity(a, b) < 0.92


def test_type_word_in_one_name_only_still_matches():
    assert name_similarity("Que Pasa", "Que Pasa Bar") == 0.97
    r = match([om(1, "Que Pasa", 0.0004)], [ov("o1", "Que Pasa Bar")])
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 0}
    # Names that share a type word are not a clash.
    assert name_similarity("Sky Bar & Grill", "Sky Grill") == 0.97


def test_chain_website_is_not_proof_of_same_branch():
    """Review round 1, finding 3: two branches 220 m apart with the brand website go to review."""
    site = "https://www.kfc.co.ke"
    r = match([om(1, "KFC", 0.0, category="food", website=site)],
              [ov("o1", "KFC", 0.002, category="food", website=site)])  # ~220 m north
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert r.unsure[0].reason == "weak_match"  # same name, 220 m: a person decides


def test_chain_website_on_two_other_branches_is_ignored():
    site = "kfc.co.ke"
    r = match([om(1, "KFC", 0.0, category="food", website=site)],
              [ov("o1", "KFC", 0.002, category="food", website=site),
               ov("o2", "KFC", -0.002, category="food", website=site)])
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert r.unsure[0].reason == "weak_match"


def test_chain_website_on_two_osm_branches_is_ignored():
    site = "kfc.co.ke"
    r = match([om(1, "KFC", 0.0, category="food", website=site), om(2, "KFC", 0.0015, category="food", website=site)],
              [ov("o1", "KFC", 0.002, category="food", website=site)])
    # The far branch (220 m) is not folded in on the website; only the 55 m one matches, on its name.
    assert [(p.osm.key, p.contact) for p in r.matched] == [("node/2", False)]
    assert [p.osm.key for p in r.unsure] == ["node/1"]


def test_unique_contact_still_proves_the_same_venue():
    # Different spelling of the name, 200 m apart, one phone shared by exactly one place each side.
    a = om(1, "Fixture Fryd Chikn", 0.0, phone="+254 20 000 0001")
    b = ov("o1", "Fixture Fried Chicken", 0.0018, phone="020 000 0001")
    assert 0.85 <= name_similarity(a.name, b.name) < 0.92
    r = match([a], [b])
    assert r.counts() == {"matched": 1, "new": 0, "unsure": 0}
    assert r.matched[0].contact


# Review round 2 ---------------------------------------------------------------------------------


def test_branch_suffix_with_brand_website_goes_to_review():
    """Finding 2: OSM "KFC" (tagged brand) and Overture "KFC Sarit Centre", 180 m apart, same site."""
    site = "https://www.kfc.co.ke"
    r = match([om(1, "KFC", 0.0, category="food", website=site, brand=True)],
              [ov("o1", "KFC Sarit Centre", 0.0016, category="food", website=site)])
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert not r.unsure[0].contact


def test_contact_must_be_unique_across_the_whole_run():
    """Finding 2: a call-centre number held by many branches is no proof, wherever they are."""
    phone = "+254 700 111 222"
    far = [ov(f"f{i}", "Pizza Inn Branch", 0.05 * (i + 1), category="food", phone=phone) for i in range(3)]
    r = match([om(1, "Pizza Inn", 0.0, category="food", phone=phone)],
              [ov("o1", "Pizza Inn Westlands", 0.0016, category="food", phone=phone), *far])
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    # Held by two OSM venues in the extract: also no proof.
    r = match([om(1, "Pizza Inn", 0.0, category="food", phone=phone),
               om(2, "Pizza Inn", 0.05, category="food", phone=phone)],
              [ov("o1", "Pizza Inn Westlands", 0.0016, category="food", phone=phone)])
    assert [p.contact for p in r.matched + r.unsure] == [False] * len(r.matched + r.unsure)
    assert r.matched == []


def test_type_clash_with_shared_site_goes_to_review():
    """Finding 3: a hotel's bar and its restaurant that share the hotel's website stay separate."""
    site = "https://sky-hotel.example"
    r = match([om(1, "Sky Bar", 0.0004, website=site)], [ov("o1", "Sky Restaurant", category="food", website=site)])
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}


def test_twin_of_a_removed_place_is_skipped_not_new():
    """Finding 1: the best match is removed or held: insert nothing."""
    removed = ov("o1", "Fixture Rooftop Bar", blocked=True)
    r = match([om(1, "Fixture Rooftop Bar")], [removed])
    assert (r.counts(), [p.osm.key for p in r.skipped]) == ({"matched": 0, "new": 0, "unsure": 0}, ["node/1"])
    # A weak (unsure-grade) twin is not skipped and not new: a person decides (final fix, finding A).
    r = match([om(2, "Fixture Rooftop Bar", 0.0015)], [removed])  # 165 m: not a match, unsure
    assert (r.counts(), r.skipped) == ({"matched": 0, "new": 0, "unsure": 1}, [])
    assert r.unsure[0].reason == "weak_match_blocked"
    # A live place of that name stays a normal match.
    r = match([om(1, "Fixture Rooftop Bar")], [ov("o2", "Fixture Rooftop Bar")])
    assert r.counts()["matched"] == 1 and not r.skipped


def test_branch_suffix_220_m_apart_is_not_merged_on_the_website():
    site = "https://www.javahouseafrica.com"
    r = match([om(1, "Java House", 0.0, category="food", website=site, brand=True)],
              [ov("o1", "Java House Westlands", 0.0021, category="food", website=site)])  # ~234 m
    assert r.counts()["matched"] == 0


# Final fix (3 Dec): the two majors left open by the targeted check -------------------------------


def test_shared_site_does_not_merge_a_branch_suffix_name():
    """Finding 2 (1): "KFC" with no brand tag and "KFC Sarit Centre", 220 m apart, one site each side."""
    site = "https://www.kfc.co.ke"
    r = match([om(1, "KFC", 0.0, category="food", website=site)],
              [ov("o1", "KFC Sarit Centre", 0.002, category="food", website="kfc.co.ke")])
    # The site is unique on both sides, but the names only share a prefix: a person decides.
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert r.unsure[0].contact and r.unsure[0].reason == "weak_match"
    # The same holds for a shared phone, and at any distance inside the contact radius.
    phone = "+254 700 111 222"
    r = match([om(1, "Chicken Inn Yaya Centre", 0.0, category="food", phone=phone)],
              [ov("o1", "Chicken Inn", 0.001, category="food", phone=phone)])
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}


def test_contacts_are_counted_over_joined_places_too():
    """Finding 2 (2): a contact is unique only if no other place or OSM venue in the run holds it,
    joined and linked ones included. They are not match targets, but they are counted."""
    phone = "+254 700 111 222"
    new_osm = om(2, "Fixture Fryd Chikn", 0.0, category="food", phone=phone)
    target = ov("o2", "Fixture Fried Chicken", 0.0018, category="food", phone=phone)  # ~200 m
    joined_place = ov("o1", "Fixture Fried Chicken", 0.02, category="food", phone=phone)  # another branch
    linked_osm = om(1, "Fixture Fried Chicken", 0.02, category="food", phone=phone)

    # Unique on both sides: the phone proves the same venue.
    assert match([new_osm], [target]).counts()["matched"] == 1
    # A place an earlier run joined holds the phone too: no proof, no merge.
    r = match([new_osm], [target], all_others=[target, joined_place])
    assert r.counts()["matched"] == 0
    assert not any(p.contact for p in r.unsure)
    # An OSM venue linked on an earlier run holds the phone too: no proof, no merge.
    r = match([new_osm], [target], all_osm=[new_osm, linked_osm])
    assert r.counts()["matched"] == 0
    # Counting over the full lists changes nothing when the contact really is unique.
    r = match([new_osm], [target], all_osm=[new_osm], all_others=[target])
    assert r.counts()["matched"] == 1 and r.matched[0].contact


def test_unsure_twin_of_removed_place_is_not_pinned():
    """Finding A: only a "match" grade twin of a removed or held place is skipped (and pinned)."""
    # Same name, 421 m from a removed place: may well be another branch.
    r = match([om(1, "Java House", 0.0038, category="food")],
              [ov("o1", "Java House", category="food", blocked=True)])
    assert (r.counts(), r.skipped) == ({"matched": 0, "new": 0, "unsure": 1}, [])
    assert r.unsure[0].reason == "weak_match_blocked" and r.unsure[0].other.blocked
    # A branch-suffix name 180 m from a held place.
    r = match([om(2, "Chicken Inn Yaya Centre", 0.0016, category="food")],
              [ov("o2", "Chicken Inn", category="food", blocked=True)])
    assert (r.counts(), r.skipped) == ({"matched": 0, "new": 0, "unsure": 1}, [])
    assert r.unsure[0].reason == "weak_match_blocked"
    # A live target keeps the plain reason.
    r = match([om(1, "Java House", 0.0038, category="food")], [ov("o1", "Java House", category="food")])
    assert r.unsure[0].reason == "weak_match" and not r.unsure[0].other.blocked


def test_website_is_keyed_on_its_host_only():
    """One chain site written two ways is one site, so it is not unique and proves nothing."""
    r = match(
        [om(1, "Probe Chikn", category="food", website="probechicken.co.ke")],
        [ov("a", "Probe Chicken", 0.0018, category="food", website="https://probechicken.co.ke/westlands"),
         ov("b", "Probe Chicken", -0.0018, category="food", website="http://www.probechicken.co.ke/")],
    )
    assert r.counts()["matched"] == 0


def test_pages_on_one_platform_host_share_no_contact():
    from tonightly_ingest.match import shared_contact

    pairs = [
        ("https://x.com/venue_one", "https://x.com/venue_two"),
        ("https://www.tiktok.com/@one", "https://vm.tiktok.com/two"),
        ("https://www.booking.com/hotel/ke/one.html", "https://booking.com/hotel/ke/two.html"),
        ("https://www.tripadvisor.com/Restaurant-one", "https://m.tripadvisor.com/Restaurant-two"),
        ("https://bit.ly/one", "https://bit.ly/two"),
        ("https://maps.app.goo.gl/one", "https://maps.app.goo.gl/two"),
        ("https://t.me/one", "https://t.me/two"),
    ]
    for wa, wb in pairs:
        assert not shared_contact(om(1, "A", website=wa), ov("o", "B", website=wb)), wa


def test_own_domain_still_counts_as_shared_contact():
    from tonightly_ingest.match import shared_contact

    assert shared_contact(om(1, "A", website="https://www.fixturegrill.co.ke/a"),
                          ov("o", "A", website="http://fixturegrill.co.ke/"))


def test_wa_me_counts_only_when_the_numbers_are_the_same():
    from tonightly_ingest.match import shared_contact

    a = om(1, "A", website="https://wa.me/254711000001")
    assert shared_contact(a, ov("o", "A", website="wa.me/254711000001"))
    assert shared_contact(a, ov("o", "A", phone="+254 711 000 001"))
    assert not shared_contact(a, ov("o", "A", website="https://wa.me/254722000002"))


def test_email_in_website_field_gives_no_site_key():
    from tonightly_ingest.match import _site_key, shared_contact

    for value in ("info@gmail.com", "mailto:info@fixturegrill.co.ke", "hello@fixturegrill.co.ke"):
        assert _site_key(value) is None, value
    assert not shared_contact(om(1, "A", website="info@gmail.com"), ov("o", "B", website="other@gmail.com"))


def test_platform_host_is_not_proof_for_a_lone_probe_venue():
    """OSM Pizza Inn on wa.me and two Pizza Inns near it: review, not a merge."""
    r = match(
        [om(1, "Pizza Inn", category="food", website="https://wa.me/254711000001")],
        [ov("o1", "Pizza Inn", 0.0007, category="food", website="https://wa.me/254722000002"),
         ov("o2", "Pizza Inn", 0.0009, category="food")],
    )
    assert r.counts()["matched"] == 0
    assert r.unsure and r.unsure[0].reason == "two_candidates"


def test_numbered_branch_is_not_a_spelling_variant():
    """"Java House" and "Java House 2" are two branches: a shared unique phone does not merge them."""
    r = match(
        [om(1, "Java House", category="food", phone="+254 700 111 222")],
        [ov("a", "Java House 2", 0.0022, category="food", phone="0700111222")],
    )
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    assert name_similarity("Java House", "Java House 2") < 0.85
    assert name_similarity("Java House 2", "Java House 3") < 0.85
    assert name_similarity("K1 Klubhouse 2", "K1 Club House 2") >= 0.85  # same number: still a spelling variant


def test_blocked_unsure_target_does_not_hide_a_live_one():
    """A removed twin outranks a live one: the entry points at the live place and names both."""
    r = match(
        [om(1, "Probe Nyama", category="food")],
        [ov("removed", "Probe Nyama", 0.0027, category="food", blocked=True),
         ov("live", "Probe Nyama", 0.0036, category="food")],
    )
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
    entry = r.unsure[0]
    assert entry.other.key == "live" and not entry.other.blocked
    assert entry.reason == "weak_match"
    assert entry.evidence()["also_removed_or_held"] == "removed"


def test_grid_finds_every_venue_within_the_radius_at_any_latitude():
    import random

    from tonightly_ingest.match import SEARCH_RADIUS_M, _Grid, distance_m

    rng = random.Random(7)  # noqa: S311
    for lat0 in (-1.28, 35.0, 60.0, 78.0, -64.0):
        venues = [Venue(f"v{i}", "x", 10.0 + rng.uniform(-0.05, 0.05), lat0 + rng.uniform(-0.03, 0.03), "food")
                  for i in range(1500)]
        grid = _Grid(venues)
        for v in venues[:120]:
            found = {w.key for w in grid.near(v)}
            want = {w.key for w in venues if distance_m(v, w) <= SEARCH_RADIUS_M}
            assert want <= found, (lat0, want - found)


def test_search_covers_the_radius_at_high_latitude():
    """East-west, the search box shrinks with latitude: a same-name venue 420 m east at 60 N is found."""
    lng = 10.0049  # near the far edge of a grid cell
    east = 420 / (111_320 * 0.5)  # degrees of longitude for 420 m at 60 N
    r = match(
        [Venue("node/1", "Same Venue", lng, 60.0, "food")],
        [Venue("o1", "Same Venue", lng + east, 60.0, "food")],
    )
    assert r.counts() == {"matched": 0, "new": 0, "unsure": 1}
