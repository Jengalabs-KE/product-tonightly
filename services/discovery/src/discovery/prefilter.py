"""Caption and page keyword pre-filter (plan/10 section 3, step 3): free, before any model sees text.

A caption or page text is worth reading with a model only if it looks like a dated thing to go to:
a date word (tonight, Friday, 12 Dec, 12/12) and at least one of a time, a price, or a ticket word
("tickets", "entry", "RSVP", "link in bio", "gate"). Everything else is skipped and costs nothing.
"""

from __future__ import annotations

import re

DATE_WORDS = re.compile(
    r"\b(tonight|today|tomorrow|this (?:week(?:end)?|friday|saturday|sunday)|"
    r"mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|"
    r"jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|"
    r"oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|leo|kesho|jumamosi|ijumaa|jumapili)\b"
    r"|\b\d{1,2}(?:st|nd|rd|th)?[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b|\b\d{1,2}(?:st|nd|rd|th)\b",
    re.I,
)
TIME = re.compile(r"\b\d{1,2}(?::\d{2})?\s?(?:am|pm|hrs|h)\b|\b\d{1,2}:\d{2}\b|\bfrom \d{1,2}\b", re.I)
PRICE = re.compile(r"\b(?:kes|ksh|kshs|sh)\.?\s?\d|\d[\d,]*\s?(?:kes|ksh|/-)|\bfree (?:entry|entrance|admission)\b", re.I)
TICKET = re.compile(r"\b(tickets?|entry|entrance|rsvp|link in (?:my |our )?bio|gates? open|advance|early bird|"
                    r"book (?:a |your )?(?:table|spot|seat)|reservations?|line[- ]?up|dj set|live (?:band|music|set))\b", re.I)


def looks_like_event(text: str | None) -> bool:
    if not text:
        return False
    t = text[:4000]
    return bool(DATE_WORDS.search(t)) and bool(TIME.search(t) or PRICE.search(t) or TICKET.search(t))
