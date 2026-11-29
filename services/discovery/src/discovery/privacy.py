"""Keep personal data out: phone numbers and emails of private people.

Kenya Data Protection Act 2019. Business phone numbers on a venue's own listing
are kept on Place.phone; anything in free text is removed.
"""

from __future__ import annotations

import re

# Kenyan mobiles and landlines (+254 7xx / 1xx, 07xx, 01xx, 020) and generic
# international numbers with 9 or more digits.
_PHONE = re.compile(
    r"(?<!\w)(?:\+?254[\s-]?|0)(?:[17]\d{2}|20)[\s-]?\d{3}[\s-]?\d{3,4}(?!\w)"
    r"|(?<!\w)\+\d{1,3}[\s-]?\(?\d{2,4}\)?(?:[\s-]?\d{2,4}){2,4}(?!\w)"
)
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
# Payment to a personal M-Pesa number ("send to 07..", "M-Pesa 07.."). A Paybill
# or Till number is a business route and is fine.
_MPESA = re.compile(r"m-?pesa|send money|lipa", re.I)
_BUSINESS_PAY = re.compile(r"pay\s*bill|paybill|till\s*(?:no|number)?|buy goods", re.I)


def has_phone(text: str | None) -> bool:
    return bool(text and _PHONE.search(text))


def scrub(text: str | None) -> str | None:
    """Remove phone numbers and emails from free text."""
    if text is None:
        return None
    out = _PHONE.sub("[phone removed]", text)
    out = _EMAIL.sub("[email removed]", out)
    return re.sub(r"\s{2,}", " ", out).strip()


def asks_personal_mpesa(text: str | None) -> bool:
    """True when text asks for payment to a personal M-Pesa number (a scam pattern)."""
    if not text or not _MPESA.search(text):
        return False
    if _BUSINESS_PAY.search(text) and not re.search(r"send (?:money )?to", text, re.I):
        return False
    return has_phone(text)


def normalise_business_phone(phone: str | None) -> str | None:
    """Business phone in +254 form, or None if it does not look like a phone."""
    if not phone:
        return None
    digits = re.sub(r"\D", "", phone)
    if digits.startswith("254") and len(digits) == 12:
        return "+" + digits
    if digits.startswith("0") and len(digits) == 10:
        return "+254" + digits[1:]
    if phone.strip().startswith("+") and 9 <= len(digits) <= 15:
        return "+" + digits
    return None


_ORG_WORDS = re.compile(
    r"\b(kenya|africa|african|nairobi|ltd|limited|inc|plc|llc|co|company|team|network|club|hub|lab|labs|"
    r"foundation|centre|center|group|collective|sessions|events?|media|studios?|association|society|school|"
    r"university|college|institute|fund|bank|embassy|council|chamber|festival|house|lounge|bar|restaurant|"
    r"kitchen|hotel|cafe|café|academy|community|agency|entertainment|productions?|records|gallery|theatre|"
    r"theater|initiative|project|programme|program|alliance|partners|ventures|capital|founders|women|youth|"
    r"church|trust|forum|summit|social|rooftop|series|breakfasts?|meetups?|org|official|ke|nbo|fsd)\b",
    re.I,
)


def looks_like_organisation(name: str | None) -> bool:
    """True for a business or group name, False when it may be a private person.

    Hosts on public calendars are sometimes people. Docs/product/16 keeps the
    organiser as a business name only, so anything that might be a person is
    withheld. Brand names in capitals ("BRLY EVNG") count as organisations.
    """
    if not name or not name.strip():
        return False
    n = name.strip()
    if _ORG_WORDS.search(n):
        return True
    letters = [c for c in n if c.isalpha()]
    return len(letters) >= 3 and all(c.isupper() for c in letters)


_CONTACT_HOSTS = ("wa.me", "api.whatsapp.com", "chat.whatsapp.com", "whatsapp.com")


def safe_link(url: str | None) -> str | None:
    """A ticket or venue link we may store, or None.

    Only http(s). Never a WhatsApp, phone, SMS or email link, and never a URL
    that carries a phone number (that is a personal contact, not a ticket page).
    """
    from urllib.parse import unquote, urlsplit

    if not url or not isinstance(url, str):
        return None
    u = url.strip()
    try:
        parts = urlsplit(u)
    except ValueError:
        return None
    if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
        return None
    host = parts.hostname.lower().removeprefix("www.")
    if host in _CONTACT_HOSTS or host.endswith(".whatsapp.com"):
        return None
    rest = unquote(f"{parts.path}?{parts.query}#{parts.fragment}")
    if _PHONE.search(rest.replace("=", " ").replace("&", " ").replace("/", " ")):
        return None
    return u
