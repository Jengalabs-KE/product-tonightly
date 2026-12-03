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
<<<<<<< HEAD
    # A spelling variant 120 m away: review on the name alone, the same venue with a shared phone.
    alone = match([om(1, "Fixture Ruftop", 0.0011)], [ov("o1", "Fixture Rooftop")])
    assert alone.counts() == {"matched": 0, "new": 0, "unsure": 1}
    r = match([om(1, "Fixture Ruftop", 0.0011, phone="+254 20 000 0001")],
=======
    r = match([om(1, "Fixture Rooftop Lounge Westlands", 0.0011, phone="+254 20 000 0001")],
>>>>>>> origin/main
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
<<<<<<< HEAD
    a = om(1, "Fixture Fryd Chikn", 0.0, phone="+254 20 000 0001")
    b = ov("o1", "Fixture Fried Chicken", 0.0018, phone="020 000 0001")
    assert 0.85 <= name_similarity(a.name, b.name) < 0.92
=======
    a = om(1, "Fixture Roof", 0.0, phone="+254 20 000 0001")
    b = ov("o1", "Fixture Roof Terrace", 0.0018, phone="020 000 0001")
    assert 0.6 <= name_similarity(a.name, b.name) < 0.92
>>>>>>> origin/main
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
<<<<<<< HEAD
    """Finding 1: the best match is removed or held: insert nothing."""
    removed = ov("o1", "Fixture Rooftop Bar", blocked=True)
    r = match([om(1, "Fixture Rooftop Bar")], [removed])
    assert (r.counts(), [p.osm.key for p in r.skipped]) == ({"matched": 0, "new": 0, "unsure": 0}, ["node/1"])
    # A weak (unsure-grade) twin is not skipped and not new: a person decides (final fix, finding A).
    r = match([om(2, "Fixture Rooftop Bar", 0.0015)], [removed])  # 165 m: not a match, unsure
    assert (r.counts(), r.skipped) == ({"matched": 0, "new": 0, "unsure": 1}, [])
    assert r.unsure[0].reason == "weak_match_blocked"
=======
    """Finding 1: the best match or unsure target is removed or held: insert nothing."""
    removed = ov("o1", "Fixture Rooftop Bar", blocked=True)
    r = match([om(1, "Fixture Rooftop Bar")], [removed])
    assert (r.counts(), [p.osm.key for p in r.skipped]) == ({"matched": 0, "new": 0, "unsure": 0}, ["node/1"])
    # A weak (unsure-grade) twin of a held place is skipped too.
    r = match([om(2, "Fixture Rooftop Bar", 0.0015)], [removed])  # 165 m: not a match, unsure
    assert (r.counts(), len(r.skipped)) == ({"matched": 0, "new": 0, "unsure": 0}, 1)
>>>>>>> origin/main
    # A live place of that name stays a normal match.
    r = match([om(1, "Fixture Rooftop Bar")], [ov("o2", "Fixture Rooftop Bar")])
    assert r.counts()["matched"] == 1 and not r.skipped


def test_branch_suffix_220_m_apart_is_not_merged_on_the_website():
    site = "https://www.javahouseafrica.com"
    r = match([om(1, "Java House", 0.0, category="food", website=site, brand=True)],
              [ov("o1", "Java House Westlands", 0.0021, category="food", website=site)])  # ~234 m
    assert r.counts()["matched"] == 0
<<<<<<< HEAD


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
=======
>>>>>>> origin/main
