from tonightly_vendor.ratings import jump_reasons


def test_small_moves_pass():
    assert jump_reasons(4.4, 1210, 4.3, 1260) == []
    assert jump_reasons(None, None, 4.0, 10) == []


def test_rating_jump_needs_enough_reviews():
    assert jump_reasons(4.4, 1210, 3.8, 1215) == ["rating_jump"]
    assert jump_reasons(4.0, 5, 3.0, 6) == []


def test_count_jumps_and_drops():
    assert jump_reasons(4.0, 100, 4.0, 260) == ["count_jump"]
    assert jump_reasons(4.0, 10, 4.0, 40) == []  # +30 is under the minimum of 50
    assert jump_reasons(4.0, 500, 4.0, 400) == ["count_drop"]
    assert jump_reasons(4.0, 50, 4.0, 46) == []


def test_thresholds_come_from_settings():
    assert jump_reasons(4.4, 1210, 4.2, 1210, {"rating_delta": 0.2}) == ["rating_jump"]
