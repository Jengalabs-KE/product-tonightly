from datetime import date

from tonightly_vendor import categories, clean, hours, price


def test_scrub_removes_contact_details():
    s = clean.scrub("Call +254 712 345 678, mail a.b@x.example, see www.x.example or @someone. Great food!")
    assert "712" not in s and "@x.example" not in s and "www." not in s and "@someone" not in s
    assert s.endswith("Great food!")


def test_cut_keeps_300_at_a_word_boundary():
    t = ("word " * 100).strip()
    c = clean.cut(t)
    assert len(c) <= 300 and c.endswith("…") and not c[:-1].endswith(" ")
    assert clean.cut("short") == "short"


def test_excerpt_drops_reviews_that_were_only_contact_details():
    assert clean.excerpt("0712345678", 5, None) is None
    assert clean.excerpt("   ", 5, None) is None
    assert clean.excerpt("Nice place to unwind with friends.", 4.0, date(2026, 1, 1)).rating == 4.0


def test_phone_and_website():
    assert clean.phone("0712 345 678") == "+254712345678"
    assert clean.phone("+44 20 7946 0000") == "+442079460000"
    assert clean.phone("12") is None
    assert clean.phone_key("+254712345678") == clean.phone_key("0712345678")
    assert clean.website("rooftop.example") == "https://rooftop.example"
    assert clean.website("https://maps.google.com/?cid=1") is None
    assert clean.domain("https://www.Rooftop.example/menu") == "rooftop.example"


def test_hours():
    assert hours.parse_day("9 AM to 5 PM") == ["09:00-17:00"]
    assert hours.parse_day("6 to 10 PM") == ["18:00-22:00"]
    assert hours.parse_day("11 to 2 AM") == ["23:00-02:00"]
    assert hours.parse_day("10 AM to 12 AM") == ["10:00-24:00"]
    assert hours.parse_day("Noon to midnight") == ["12:00-24:00"]
    assert hours.parse_day("09:00–17:30") == ["09:00-17:30"]
    assert hours.parse_day("whenever") is None
    assert hours.parse_week([{"day": "Monday", "hours": "whenever"}]) is None
    assert hours.parse_week([{"day": "Funday", "hours": "9 AM to 5 PM"}]) is None


def test_categories():
    assert categories.classify("Kenyan restaurant") == ("food", "kenyan restaurant")
    assert categories.classify("Night club", ["Bar"]) == ("nightlife", "night club")
    assert categories.classify("Hotel bar")[0] == "drinks"
    assert categories.classify("Hotel")[0] == "hospitality"
    assert categories.classify("Shopping mall")[0] == "other"
    assert categories.classify("Car wash", ["Cafe"])[0] == "food"
    assert categories.classify(None) == ("other", None)
    assert categories.classify("Barber shop")[0] == "other"


def test_price_bands():
    assert price.band("$") == 1 and price.band("$$$$") == 4
    assert price.band("KES 500–700") == 1
    assert price.band("KES 1,000–2,000") == 2
    assert price.band("KSh 2,000–4,000") == 3
    assert price.band("KES 4,000+") == 4
    assert price.band("KES 1,000+") == 2
    assert price.band("KES 5,000–8,000") == 4
    assert price.band("£20–30") is None and price.band(None) is None
