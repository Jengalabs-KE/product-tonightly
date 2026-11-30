from datetime import date

from tonightly_warehouse import calendar_ke


def test_easter():
    assert calendar_ke.easter(2026) == date(2026, 4, 5)
    assert calendar_ke.easter(2027) == date(2027, 3, 28)


def test_fixed_and_moveable_holidays():
    h = calendar_ke.holidays(2026, 2027)
    assert h[date(2026, 12, 12)] == "Jamhuri Day"
    assert h[date(2027, 3, 26)] == "Good Friday"
    assert h[date(2027, 3, 29)] == "Easter Monday"
    assert "[A]" in h[date(2027, 3, 10)]  # Eid until gazetted


def test_sunday_holiday_moves_to_monday():
    h = calendar_ke.holidays(2027, 2027)
    assert date(2027, 12, 26).weekday() == 6
    assert "moved from Sunday" in h[date(2027, 12, 27)]


def test_school_terms():
    assert calendar_ke.in_school_term(date(2027, 2, 5))
    assert not calendar_ke.in_school_term(date(2027, 12, 20))
