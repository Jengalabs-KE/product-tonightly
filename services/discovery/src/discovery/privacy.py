"""Keep personal data out: phone numbers and emails of private people.

Kenya Data Protection Act 2019. Business phone numbers on a venue's own listing
are kept on Place.phone; anything in free text is removed.
"""

from __future__ import annotations

import re

# Kenyan mobiles and landlines (+254 7xx / 1xx, 07xx, 01xx, 020), written with or without spaces or dashes
# between the digits ("0712 345 678", "07 12 34 56 78", "+254 (0) 712-345-678"), and generic
# international numbers with 9 or more digits.
# Same separator set as apps/api/src/modules/submissions/queue.ts: spaces, dashes, dots, brackets, slashes.
_SEP = r"[\s().\/-]"
_PHONE = re.compile(
    rf"(?<![\w+])\(?(?:\+?254{_SEP}*(?:\(0\){_SEP}*)?|0)(?:[17](?:{_SEP}{{0,2}}\d){{8}}|\(?20\)?(?:{_SEP}{{0,2}}\d){{7}})(?!\d)"
    rf"|(?<!\w)\+\d{{1,3}}{_SEP}{{0,2}}\(?\d{{2,4}}\)?(?:{_SEP}{{0,2}}\d{{2,4}}){{2,4}}(?!\w)"
)
# A UUID (a place id, a ticket page path) can hold digits and dashes that read as a number: never a phone.
# Only a real one: it stands on its own and has the version and variant digits.
_UUID = re.compile(
    r"(?<![0-9A-Za-z])[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}(?![0-9A-Za-z])"
)
_EMAIL = re.compile(r"[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,63}")
# Asking to pay a person (T51): English, Swahili and Sheng. "M-Pesa 07..", "send money to", "tuma kwa 07..",
# "nitumie", "lipa kwa simu", Pochi la Biashara (a wallet on a personal number).
_PAY = re.compile(
    r"\bm-?pesa\b|\bsend\s+(?:the\s+)?(?:money|cash|payment|pesa|ksh|kes|\d)|\bsend\s+to\b|\bpay\s+(?:to|via|on|through|using)\b"
    r"|\b(?:ni)?tum(?:a|ia|ie)\b|\blipa\b|\bpochi\b|\bpersonal\s+(?:number|till|line)\b",
    re.I,
)
# A Paybill, a business Till or Buy Goods is a business route and is fine, unless the "till" is a phone number.
_BUSINESS_PAY = re.compile(r"pay\s*bill|\btill\b|buy\s*goods|business\s+(?:number|no)|account\s*(?:no|number|name)?", re.I)
_BUSINESS_LABEL_END = re.compile(
    r"(?:pay\s*bill|\btill|buy\s*goods)\s*(?:no\.?|number|#)?\s*[:.\-]?\s*$", re.I)
_PAY_BEFORE = re.compile(r"\b(?:pay|send|lipa|tuma)\s*(?:to|kwa|on|via)?\s*[:\-]?\s*$", re.I)
_PERSONAL_TILL = re.compile(r"\bpersonal\s+till\b|\bpochi\s+la\s+biashara\b", re.I)
PAY_WINDOW = 60  # characters between the pay words and the number


def _phone_spans(text: str) -> list[tuple[int, int]]:
    # Only a match wholly inside a UUID is not a phone: a number that starts before one and runs into it is.
    ids = [m.span() for m in _UUID.finditer(text)]
    return [(s, e) for s, e in (m.span() for m in _PHONE.finditer(text))
            if not any(a <= s and e <= b for a, b in ids)]


def has_phone(text: str | None) -> bool:
    return bool(text and _phone_spans(text))


def scrub(text: str | None) -> str | None:
    """Remove phone numbers and emails from free text."""
    if text is None:
        return None
    out = text
    for start, end in reversed(_phone_spans(text)):
        out = out[:start] + "[phone removed]" + out[end:]
    out = _EMAIL.sub("[email removed]", out)
    return re.sub(r"\s{2,}", " ", out).strip()


def asks_personal_mpesa(text: str | None) -> bool:
    """True when text asks for payment to a personal number or till (a scam pattern, T51).

    The pay words must come within PAY_WINDOW characters before the number, or just after it, with no
    business route (Paybill, Till, Buy Goods, account) between them. "Pay via M-Pesa Paybill 123456.
    Enquiries 0712 345 678" is a business route; "Till: 0712 345 678" is a phone number, so personal."""
    if not text:
        return False
    phones = _phone_spans(text)
    if not phones:
        return False
    if _PERSONAL_TILL.search(text):
        return True
    if any(_BUSINESS_LABEL_END.search(text[max(0, s - 30):s]) for s, _ in phones):
        return True  # "Till: 0712 345 678": a till or paybill that is really a phone number
    if any(_PAY_BEFORE.search(text[max(0, s - 20):s]) for s, _ in phones):
        return True  # "Pay 0712 345 678", "lipa: 0712..."
    for m in _PAY.finditer(text):
        for s, e in phones:
            if m.end() <= s <= m.end() + PAY_WINDOW:
                between = text[m.end():s]
                if _BUSINESS_LABEL_END.search(between) or not _BUSINESS_PAY.search(between):
                    return True
            elif e <= m.start() <= e + 20 and not _BUSINESS_PAY.search(text[e:m.start()]):
                return True  # "0712 345 678 (M-Pesa)"
    return False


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
    if has_phone(re.sub(r"[=&/?#,;:_+]", " ", rest)):
        return None
    return u


# Not an official ticket page (T51): messaging apps, link shorteners and link-in-bio pages (they hide where
# they lead), and social profiles or posts (a payment route there is a person, not a ticket page).
_MESSAGING_HOSTS = ("wa.me", "whatsapp.com", "t.me", "telegram.me", "telegram.org", "telegram.dog", "m.me",
                    "signal.me", "signal.group")
_SHORTENER_HOSTS = ("bit.ly", "bitly.com", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "buff.ly", "is.gd", "cutt.ly",
                    "rebrand.ly", "shorturl.at", "tiny.cc", "rb.gy", "t.ly", "s.id", "lnkd.in", "shorte.st", "v.gd",
                    "linktr.ee", "beacons.ai", "bio.link", "linkin.bio", "lnk.bio", "tap.bio")
_SOCIAL_HOSTS = ("instagram.com", "instagr.am", "facebook.com", "fb.com", "fb.me", "tiktok.com", "x.com",
                 "twitter.com", "snapchat.com", "threads.net", "youtube.com", "youtu.be")
_PAY_IN_URL = re.compile(r"(?:till|paybill|pay-bill|m-?pesa|lipa|pochi|send-?money)\W{0,3}\d{5,}", re.I)


def ticket_link(url: str | None) -> str | None:
    """An official ticket link we may store and show, or None.

    Only an http(s) page: the ticket site's event page, or the venue's or organiser's own site. Never a
    phone, SMS, email, WhatsApp or Telegram link, a link shortener or link-in-bio page, a social profile
    or post, or a URL that carries a phone number or a till (T51, plan/18 section 2c)."""
    from urllib.parse import unquote, urlsplit

    u = safe_link(url)
    if u is None:
        return None
    parts = urlsplit(u)
    host = (parts.hostname or "").lower().rstrip(".").removeprefix("www.")
    for hosts in (_MESSAGING_HOSTS, _SHORTENER_HOSTS, _SOCIAL_HOSTS):
        if any(host == h or host.endswith("." + h) for h in hosts):
            return None  # subdomains too (m.facebook.com, web.whatsapp.com)
    if parts.username or parts.password:
        return None  # "https://ticket.example@evil.example" hides the real host
    if _PAY_IN_URL.search(unquote(f"{parts.path}?{parts.query}#{parts.fragment}")):
        return None
    return u
