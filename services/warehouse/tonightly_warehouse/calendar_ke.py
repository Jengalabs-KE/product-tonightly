"""Kenyan public holidays and school terms for `dim_date`.

Fixed days are from the Public Holidays Act (Cap. 110) as amended; a holiday on a Sunday moves to the
Monday. Easter is computed. Eid al-Fitr and Eid al-Adha follow the moon and are gazetted each year:
the dates here are expected dates **[A]** until the Gazette notice. School terms are the usual
Ministry of Education calendar shape **[A]**: check each January.
"""

from __future__ import annotations

from datetime import date, timedelta

FIXED = {(1, 1): "New Year's Day", (5, 1): "Labour Day", (6, 1): "Madaraka Day", (10, 10): "Mazingira Day",
         (10, 20): "Mashujaa Day", (12, 12): "Jamhuri Day", (12, 25): "Christmas Day", (12, 26): "Boxing Day"}

# [A] expected; replace with the gazetted day when it is announced.
EID = {
    date(2026, 3, 20): "Idd-ul-Fitr [A]", date(2026, 5, 27): "Idd-ul-Adha [A]",
    date(2027, 3, 10): "Idd-ul-Fitr [A]", date(2027, 5, 17): "Idd-ul-Adha [A]",
    date(2028, 2, 27): "Idd-ul-Fitr [A]", date(2028, 5, 5): "Idd-ul-Adha [A]",
}

# [A] usual shape of the three terms.
SCHOOL_TERMS = [
    (date(2026, 1, 5), date(2026, 4, 2)), (date(2026, 4, 27), date(2026, 7, 31)), (date(2026, 8, 24), date(2026, 10, 30)),
    (date(2027, 1, 4), date(2027, 4, 1)), (date(2027, 4, 26), date(2027, 7, 30)), (date(2027, 8, 23), date(2027, 10, 29)),
    (date(2028, 1, 3), date(2028, 3, 31)), (date(2028, 4, 24), date(2028, 7, 28)), (date(2028, 8, 21), date(2028, 10, 27)),
]


def easter(year: int) -> date:
    """Anonymous Gregorian algorithm."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    m = (32 + 2 * e + 2 * i - h - k) % 7
    n = (a + 11 * h + 22 * m) // 451
    month, day = divmod(h + m - 7 * n + 114, 31)
    return date(year, month, day + 1)


def holidays(first: int, last: int) -> dict[date, str]:
    out: dict[date, str] = {}
    for y in range(first, last + 1):
        for (m, d), name in FIXED.items():
            out[date(y, m, d)] = name
        e = easter(y)
        out[e - timedelta(days=2)] = "Good Friday"
        out[e + timedelta(days=1)] = "Easter Monday"
    out.update({d: n for d, n in EID.items() if first <= d.year <= last})
    for d, name in sorted(out.items()):
        if d.weekday() == 6 and d + timedelta(days=1) not in out:
            out[d + timedelta(days=1)] = f"{name} (moved from Sunday)"
    return out


def in_school_term(d: date) -> bool:
    return any(a <= d <= b for a, b in SCHOOL_TERMS)
