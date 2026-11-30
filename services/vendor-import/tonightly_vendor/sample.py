"""Made-up vendor files in Apify's documented output shape, built on the fixture Nairobi.

Nothing here is real: venue names come from packages/fixtures (invented) or from the word lists
below; reviewers are "Made-up Reviewer NNN"; phones use the fixtures' +2540002... range; web
addresses end in .example; photo links in .invalid. The founder buys the real file later
(DECISIONS 25); these exist so the import, refresh, switches and purge can be proven now.

  sample --fixtures <seed>/json/places.json --out samples/
writes apify-nairobi-500.json (the import), apify-nairobi-refresh.json (a month later),
apify-nairobi-reviews.jsonl (the reviews actor's shape) and fixture-open-places.json (the fixture
venues as the open-data base the drill loads first).
"""

from __future__ import annotations

import json
import math
import random
from datetime import UTC, datetime, timedelta
from pathlib import Path

import psycopg

SEED = 27
SCRAPED = datetime(2026, 11, 28, 6, 0, tzinfo=UTC)

GOOGLE_CATEGORY = {
    "food": [
        "Restaurant",
        "Kenyan restaurant",
        "Cafe",
        "Coffee shop",
        "Indian restaurant",
        "Pizza restaurant",
        "Ethiopian restaurant",
        "Bakery",
        "Grill",
        "Seafood restaurant",
    ],
    "drinks": ["Bar", "Pub", "Cocktail bar", "Wine bar", "Sports bar", "Brewpub", "Lounge"],
    "nightlife": ["Night club", "Karaoke bar", "Live music venue", "Jazz club"],
    "hospitality": ["Hotel", "Boutique hotel", "Guest house", "Resort hotel"],
    "family": ["Park", "Amusement park", "Bowling alley", "Market"],
    "culture": ["Art gallery", "Museum", "Theater", "Movie theater"],
    "events": ["Event venue", "Concert hall", "Stadium"],
    "business": ["Coworking space", "Conference center", "Banquet hall"],
    "wellness": ["Spa", "Gym", "Yoga studio", "Massage spa"],
    "other": ["Shopping mall", "Supermarket", "Barber shop"],
}
FIRST = [
    "Jacaranda",
    "Baobab",
    "Simba",
    "Twiga",
    "Mvua",
    "Jua",
    "Kahawa",
    "Pili Pili",
    "Mawingu",
    "Nyota",
    "Upepo",
    "Mchele",
    "Tamu",
    "Kijani",
    "Zuri",
    "Amani",
    "Bahari",
    "Msitu",
    "Sukari",
    "Kona",
]
SECOND = [
    "House",
    "Corner",
    "Garden",
    "Terrace",
    "Kitchen",
    "Social",
    "Room",
    "Yard",
    "Point",
    "Club",
    "Hub",
    "Den",
    "Lane",
    "Table",
    "Spot",
]
GOOD = [
    "Lovely spot for an evening with friends; the service was warm and quick.",
    "Great nyama choma and cold drinks, the music was just loud enough.",
    "Booked a table for eight and they had it ready on time.",
    "Calm place to work in the morning, decent coffee and good wifi.",
    "The rooftop view at sunset is worth the price of the cocktails.",
    "Kids loved it, there is space to run around while we ate.",
    "Friendly staff and fair prices for the area.",
    "Good live band on Friday, the dance floor filled up after ten.",
]
BAD = [
    "Waited forty minutes for the food and it came cold.",
    "Too loud to talk after nine, and the bill had an extra item.",
    "Parking was a problem and the guard was not helpful.",
    "Portions were small for the price.",
]
CONTACTY = [
    "Ask for the manager on 0712 000 111, she sorts out group bookings.",
    "Email bookings@venue.example to reserve, they reply fast.",
    "Follow @madeup_eats for more Nairobi spots like this one.",
    "Order ahead on www.venue-orders.example to skip the queue.",
]


def _move(lat: float, lng: float, metres: float, rnd: random.Random) -> tuple[float, float]:
    a = rnd.uniform(0, 2 * math.pi)
    dlat = metres * math.cos(a) / 111_320
    dlng = metres * math.sin(a) / (111_320 * math.cos(math.radians(lat)))
    return round(lat + dlat, 6), round(lng + dlng, 6)


def _hours(rnd: random.Random, category: str) -> list[dict]:
    days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
    style = rnd.choice(["to", "dash", "split"])
    out = []
    for i, d in enumerate(days):
        if category in ("nightlife",) and i < 3:
            out.append({"day": d, "hours": "Closed"})
        elif category == "nightlife":
            out.append({"day": d, "hours": "9 PM to 4 AM"})
        elif style == "to":
            out.append({"day": d, "hours": "8 AM to 10 PM" if i < 5 else "9 AM to 11:30 PM"})
        elif style == "dash":
            out.append({"day": d, "hours": "7 AM–9 PM"})
        else:
            out.append({"day": d, "hours": "11 AM–3 PM, 6–10:30 PM" if i < 6 else "Closed"})
    return out


def _price(rnd: random.Random, band: int | None) -> str | None:
    b = band or rnd.randint(1, 4)
    return rnd.choice(
        [
            {1: "KES 200–500", 2: "KES 1,000–2,000", 3: "KES 2,000–4,000", 4: "KES 5,000+"}[b],
            "$" * b,
        ]
    )


def _reviews(rnd: random.Random, n: int, counter: list[int]) -> list[dict]:
    out = []
    for _ in range(n):
        counter[0] += 1
        k = counter[0]
        roll = rnd.random()
        text = rnd.choice(GOOD) if roll < 0.6 else rnd.choice(BAD) if roll < 0.85 else rnd.choice(CONTACTY)
        if rnd.random() < 0.15:
            text = " ".join([text] + rnd.sample(GOOD, 4))  # long: cut to 300 at the door
        if rnd.random() < 0.08:
            text = ""
        stars = 5 if roll < 0.35 else 4 if roll < 0.6 else rnd.choice([1, 2, 3])
        out.append(
            {
                "reviewId": f"madeup-review-{k:05d}",
                "reviewerId": f"999{k:06d}",
                "reviewerUrl": f"https://reviewers.example.invalid/{k}",
                "name": f"Made-up Reviewer {k:04d}",
                "reviewerPhotoUrl": f"https://photos.example.invalid/r/{k}.jpg",
                "reviewerNumberOfReviews": rnd.randint(1, 300),
                "isLocalGuide": rnd.random() < 0.3,
                "text": text,
                "textTranslated": None,
                "publishedAtDate": (SCRAPED - timedelta(days=rnd.randint(1, 400))).isoformat().replace("+00:00", "Z"),
                "stars": stars,
                "likesCount": rnd.randint(0, 12),
                "reviewUrl": f"https://reviews.example.invalid/{k}",
                "responseFromOwnerText": "Thank you, Made-up Reviewer!" if rnd.random() < 0.2 else None,
                "reviewImageUrls": [f"https://photos.example.invalid/p/{k}.jpg"] if rnd.random() < 0.2 else [],
            }
        )
    return out


def _spread(rnd: random.Random, score: float, count: int) -> dict:
    hi = max(0.0, min(1.0, (score - 1) / 4))
    weights = [(1 - hi) ** 2, (1 - hi) * 0.6, 0.5, hi * 0.9, hi**2 * 1.5]
    total = sum(weights)
    raw = [int(count * w / total) for w in weights]
    raw[4] += count - sum(raw)
    keys = ["oneStar", "twoStar", "threeStar", "fourStar", "fiveStar"]
    return dict(zip(keys, raw, strict=True))


def _record(
    rnd,
    pid,
    name,
    category,
    lat,
    lng,
    *,
    area,
    phone=None,
    website=None,
    band=None,
    closed=None,
    reviews=None,
    counter=None,
) -> dict:
    gcat = rnd.choice(GOOGLE_CATEGORY.get(category, GOOGLE_CATEGORY["other"]))
    score = round(rnd.uniform(3.4, 4.8), 1)
    count = rnd.randint(8, 2500)
    n_rev = rnd.randint(0, 8) if reviews is None else reviews
    return {
        "title": name,
        "placeId": pid,
        "cid": str(rnd.randint(10**17, 10**18)),
        "url": f"https://www.google.com/maps/search/?api=1&query=made-up&query_place_id={pid}",
        "categoryName": gcat,
        "categories": [gcat] + rnd.sample(sum(GOOGLE_CATEGORY.values(), []), 1),
        "address": f"{rnd.randint(1, 300)} Made-up Road, {area.title()}, Nairobi",
        "street": "Made-up Road",
        "city": "Nairobi",
        "neighborhood": area.title(),
        "postalCode": "00100",
        "countryCode": "KE",
        "location": {"lat": lat, "lng": lng},
        "plusCode": None,
        "phone": phone and phone.replace("+254", "0"),
        "phoneUnformatted": phone,
        "website": website,
        "totalScore": score,
        "reviewsCount": count,
        "reviewsDistribution": _spread(rnd, score, count),
        "openingHours": _hours(rnd, category),
        "price": _price(rnd, band),
        "permanentlyClosed": closed == "permanent",
        "temporarilyClosed": closed == "temporary",
        "imageUrls": [f"https://photos.example.invalid/place/{pid}/{i}.jpg" for i in range(3)],
        "imagesCount": 3,
        "reviews": _reviews(rnd, n_rev, counter),
        "scrapedAt": (SCRAPED + timedelta(minutes=rnd.randint(0, 600))).isoformat().replace("+00:00", "Z"),
        "searchString": "restaurants in Nairobi",
    }


def build(fixture_places: list[dict]) -> dict[str, object]:
    rnd = random.Random(SEED)  # noqa: S311 - made-up data, not security
    counter = [0]
    venues = [
        p
        for p in fixture_places
        if p.get("category") != "getaways" and p.get("location") and p.get("listing_status") != "removed"
    ]
    venues.sort(key=lambda p: p["slug"])
    rnd.shuffle(venues)
    records: list[dict] = []
    n = 0

    def pid() -> str:
        nonlocal n
        n += 1
        return f"ChIJmadeup{n:06d}"

    pool = iter(venues)
    # 150 the same venue, a few metres off, often the same phone: merge automatically.
    for _ in range(150):
        v = next(pool)
        lat, lng = _move(v["location"]["lat"], v["location"]["lng"], rnd.uniform(3, 40), rnd)
        name = v["name"] if rnd.random() < 0.7 else f"{v['name']} {rnd.choice(['Restaurant', 'Bar', 'Nairobi'])}"
        records.append(
            _record(
                rnd,
                pid(),
                name,
                v["category"],
                lat,
                lng,
                area=v.get("area") or "westlands",
                phone=v.get("phone") if rnd.random() < 0.6 else None,
                website=v.get("website"),
                band=v.get("price_band"),
                counter=counter,
            )
        )
    # 30 a name variant 50 to 90 m away, no contact details: a person decides.
    for _ in range(30):
        v = next(pool)
        lat, lng = _move(v["location"]["lat"], v["location"]["lng"], rnd.uniform(50, 90), rnd)
        words = v["name"].split()
        name = (
            " ".join(words[:-1]) + " " + rnd.choice(SECOND) if len(words) > 1 else v["name"] + " " + rnd.choice(SECOND)
        )
        records.append(
            _record(rnd, pid(), name, v["category"], lat, lng, area=v.get("area") or "kilimani", counter=counter)
        )
    # 25 the same venue that the vendor says is closed (15 for good, 10 for now): a person checks.
    for i in range(25):
        v = next(pool)
        lat, lng = _move(v["location"]["lat"], v["location"]["lng"], rnd.uniform(2, 20), rnd)
        records.append(
            _record(
                rnd,
                pid(),
                v["name"],
                v["category"],
                lat,
                lng,
                area=v.get("area") or "cbd",
                phone=v.get("phone"),
                closed="permanent" if i < 15 else "temporary",
                counter=counter,
            )
        )
    # 15 a branch of a fixture venue across town (same name and phone): a new place, never merged.
    for _ in range(15):
        v = rnd.choice(venues)
        lat, lng = _move(v["location"]["lat"], v["location"]["lng"], rnd.uniform(4000, 8000), rnd)
        records.append(
            _record(
                rnd, pid(), v["name"], v["category"], lat, lng, area="parklands", phone=v.get("phone"), counter=counter
            )
        )
    # 265 only the vendor knows.
    centres = [(v["location"]["lat"], v["location"]["lng"], v.get("area") or "westlands") for v in venues]
    used = set()
    while len(records) < 485:
        name = f"{rnd.choice(FIRST)} {rnd.choice(SECOND)}"
        if name in used:
            name = f"{name} {rnd.choice(['II', 'Annex', 'Express', 'Two'])}"
        used.add(name)
        clat, clng, area = rnd.choice(centres)
        lat, lng = _move(clat, clng, rnd.uniform(400, 1500), rnd)
        category = rnd.choice(
            ["food"] * 5
            + ["drinks"] * 3
            + ["nightlife"] * 2
            + ["hospitality", "wellness", "culture", "family", "events", "business", "other"]
        )
        slug = name.lower().replace(" ", "-")
        records.append(
            _record(
                rnd,
                pid(),
                name,
                category,
                lat,
                lng,
                area=area,
                phone=f"+2540009{rnd.randint(10000, 99999)}" if rnd.random() < 0.7 else None,
                website=f"https://{slug}.example" if rnd.random() < 0.5 else None,
                counter=counter,
            )
        )
    # 5 repeats (a place found by two searches), 5 broken records, 5 outside Nairobi.
    for i in range(5):
        dup = json.loads(json.dumps(records[i * 7]))
        dup["scrapedAt"] = (SCRAPED + timedelta(hours=12)).isoformat().replace("+00:00", "Z")
        records.append(dup)
    records += [
        {"title": "Made-up No Id Cafe", "location": {"lat": -1.28, "lng": 36.82}},
        {"title": "Made-up Bad Location", "placeId": "ChIJmadeupbad01", "location": {"lat": "unknown"}},
        {"placeId": "ChIJmadeupbad02", "location": {"lat": -1.28, "lng": 36.82}},
        {"title": "Made-up Null Island", "placeId": "ChIJmadeupbad03", "location": {"lat": 0, "lng": 0}},
        {"title": "Made-up Not A Dict", "placeId": "ChIJmadeupbad04", "location": [1, 2]},
    ]
    for i in range(5):
        lat, lng = _move(-4.0435, 39.6682, rnd.uniform(100, 3000), rnd)  # Mombasa
        records.append(
            _record(
                rnd, pid(), f"Made-up Coast {rnd.choice(SECOND)} {i}", "food", lat, lng, area="nyali", counter=counter
            )
        )
    if len(records) != 500:
        raise RuntimeError(f"sample has {len(records)} records, not 500")

    # A month later: most ratings drift a little; some jump; some drop; three close; ten unknown.
    refresh = []
    places = [
        r
        for r in records
        if isinstance(r.get("placeId"), str)
        and isinstance(r.get("location"), dict)
        and isinstance(r["location"].get("lat"), float)
        and r.get("title")
        and r["location"]["lat"] < -1
    ]
    seen = set()
    for r in places:
        if r["placeId"] in seen:
            continue
        seen.add(r["placeId"])
        if len(refresh) >= 300:
            break
        x = {k: r[k] for k in ("title", "placeId", "categoryName", "countryCode", "location", "url")}
        i = len(refresh)
        score, count = r["totalScore"], r["reviewsCount"]
        if i % 30 == 0:
            score, count = round(max(1.0, score - 1.2), 1), count + max(60, count)  # review bombing look
        elif i % 60 == 7:
            count = int(count * 0.7)  # many reviews gone
        else:
            score, count = (
                round(min(5.0, max(1.0, score + rnd.choice([-0.1, 0, 0, 0.1]))), 1),
                count + rnd.randint(0, 30),
            )
        x.update(
            totalScore=score,
            reviewsCount=count,
            reviewsDistribution=_spread(rnd, score, count),
            permanentlyClosed=i in (11, 111, 211),
            temporarilyClosed=False,
            scrapedAt=(SCRAPED + timedelta(days=30)).isoformat().replace("+00:00", "Z"),
        )
        refresh.append(x)
    for i in range(10):
        refresh.append(
            {
                "title": f"Made-up Unknown {i}",
                "placeId": f"ChIJmadeupnew{i:03d}",
                "location": {"lat": -1.27, "lng": 36.81},
                "totalScore": 4.0,
                "reviewsCount": 10,
            }
        )

    reviews = []
    for r in places[:60]:
        for rv in _reviews(rnd, 4, counter):
            reviews.append(
                {
                    "placeId": r["placeId"],
                    "title": r["title"],
                    "url": r["url"],
                    "totalScore": r["totalScore"],
                    "reviewsCount": r["reviewsCount"],
                    "categoryName": r["categoryName"],
                    "scrapedAt": (SCRAPED + timedelta(days=60)).isoformat().replace("+00:00", "Z"),
                    **rv,
                }
            )

    open_places = [
        {
            "key": v["fixture_key"],
            "name": v["name"],
            "category": v["category"],
            "subcategory": v.get("subcategory"),
            "lat": v["location"]["lat"],
            "lng": v["location"]["lng"],
            "address": v.get("address"),
            "phone": v.get("phone"),
            "website": v.get("website"),
        }
        for v in venues
    ]
    return {
        "apify-nairobi-500.json": records,
        "apify-nairobi-refresh.json": refresh,
        "apify-nairobi-reviews.jsonl": reviews,
        "fixture-open-places.json": open_places,
    }


def write(fixtures_file: Path, out: Path) -> dict[str, int]:
    data = build(json.loads(fixtures_file.read_text()))
    out.mkdir(parents=True, exist_ok=True)
    sizes = {}
    for name, rows in data.items():
        if name.endswith(".jsonl"):
            (out / name).write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows))
        else:
            # A JSON array as Apify exports it, one record per line so a change reads well in a diff.
            (out / name).write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n]\n")
        sizes[name] = len(rows)
    return sizes


def seed_open_places(url: str, file: Path) -> int:
    """Loads fixture-open-places.json as open data (as the Overture loader would). Test databases only."""
    name = url.rstrip("/").rsplit("/", 1)[-1].split("?")[0]
    if not name.startswith("tonightly_b27"):
        raise SystemExit("seed-open-places writes made-up places: only into a tonightly_b27* test database.")
    rows = json.loads(file.read_text())
    with psycopg.connect(url) as conn, conn.transaction(), conn.cursor() as cur:
        cur.execute("select set_config('tonightly.source', 'overture', true)")
        for r in rows:
            cur.execute(
                """insert into public.places (name, category, subcategory, location, address, locality, country, phone, website,
                                              source_ids, confidence, status, listing_status)
                   values (%s, %s, %s, extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography,
                           %s, 'Nairobi', 'KE', %s, %s, jsonb_build_object('overture', %s::text), 0.9, 'open', 'live')
                   on conflict ((source_ids ->> 'overture')) where source_ids ? 'overture' do nothing
                   returning id""",
                (
                    r["name"],
                    r["category"],
                    r["subcategory"],
                    r["lng"],
                    r["lat"],
                    r["address"],
                    r["phone"],
                    r["website"],
                    r["key"],
                ),
            )
            got = cur.fetchone()
            if got:
                cur.execute(
                    """insert into public.place_sources (place_id, source, source_id, licence, attribution, release)
                       values (%s, 'overture', %s, 'CDLA-Permissive-2.0', 'Made-up fixture place', 'fixture')""",
                    (got[0], r["key"]),
                )
    return len(rows)
