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
