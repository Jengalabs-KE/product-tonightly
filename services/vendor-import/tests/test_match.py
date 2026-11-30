from tonightly_vendor.match import Candidate, decide, name_similarity, score


def c(**kw):
    base = dict(place_id="p1", name="Sample Rooftop Social", category="drinks", distance_m=20.0)
    base.update(kw)
    return Candidate(**base)


def test_name_similarity_ignores_what_and_where_words():
    assert name_similarity("Sample Rooftop Bar & Grill", "Sample Rooftop") == 1.0
    assert name_similarity("Mama Oliech Restaurant", "Mama Oliech") == 1.0
    assert name_similarity("Java House", "Kenchic Inn") < 0.5


def test_same_name_close_by_merges():
    d = decide("Sample Rooftop Social", "drinks", [c()])
    assert d.action == "same" and d.place_id == "p1"


def test_same_vendor_id_always_wins():
    d = decide("Renamed Place", "food", [c(name="Old Name", distance_m=900, same_vendor_id=True)])
    assert (d.action, d.score) == ("same", 1.0)


def test_similar_name_goes_to_a_person_and_a_phone_match_settles_it():
    assert (
        decide("Sample Rooftop", "drinks", [c(name="Sample Rooftop Terrace Lounge", distance_m=60)]).action == "queue"
    )
    assert (
        decide(
            "Sample Rooftop", "drinks", [c(name="Sample Rooftop Terrace Lounge", distance_m=60, same_phone=True)]
        ).action
        == "same"
    )


def test_different_names_next_door_stay_separate():
    assert (
        decide("Kilimani Sushi Bar", "food", [c(name="Westgate Pharmacy", category="other", distance_m=15)]).action
        == "new"
    )


def test_hotel_outlets_sharing_a_phone_never_merge_automatically():
    d = decide(
        "Sample Hotel Pool Bar",
        "drinks",
        [c(name="Sample Hotel Spa", category="wellness", distance_m=40, same_phone=True)],
    )
    assert d.action in ("queue", "new")


def test_chain_branches_across_town_do_not_merge():
    d = decide(
        "Sample Coffee Co",
        "food",
        [c(name="Sample Coffee Co", category="food", distance_m=5000, same_phone=True, same_website=True)],
    )
    assert d.action != "same"


def test_large_venues_get_300_metres():
    near = score("Sample Mall Food Court", "food", c(name="Sample Mall Food Court", category="food", distance_m=200))
    small = score("Sample Kiosk", "food", c(name="Sample Kiosk", category="food", distance_m=200))
    assert near.score >= 0.9 > small.score


def test_two_strong_matches_go_to_a_person():
    d = decide("Sample Rooftop Social", "drinks", [c(place_id="a"), c(place_id="b", distance_m=30)])
    assert d.action == "queue" and d.reason == "two_strong_matches"


def test_generic_words_alone_do_not_make_far_names_equal():
    assert decide("Marula Spot", "food", [c(name="Marula Eatery", category="food", distance_m=65)]).action == "queue"
    assert decide("Marula Spot", "food", [c(name="Marula Eatery", category="food", distance_m=20)]).action == "same"
    assert (
        decide("Mama Oliech Restaurant", "food", [c(name="Mama Oliech", category="food", distance_m=70)]).action
        == "same"
    )
