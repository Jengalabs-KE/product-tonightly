"""Caption and page keyword pre-filter (plan/10 section 3, step 3): free, before any model sees text.

A caption or page text is worth reading with a model only if it looks like a dated thing to go to:
a date word (tonight, Friday, 12 Dec, 12/12) and at least one of a time, a price, or a ticket word
("tickets", "entry", "RSVP", "link in bio", "gate"). Everything else is skipped and costs nothing.
"""

from __future__ import annotations

import re

_MONTH = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
_DAY_SHORT = r"(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)"
# Short words that are also ordinary English ("may", "sun", "sat", "wed", "mar") count only next to a number.
DATE_WORDS = re.compile(
    r"\b(tonight|today|tomorrow|this (?:week(?:end)?|friday|saturday|sunday)|"
    r"monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"january|february|april|august|september|october|november|december|leo|kesho|jumamosi|ijumaa|jumapili)\b"
    rf"|\b\d{{1,2}}(?:st|nd|rd|th)?\s+{_MONTH}\b|\b{_MONTH}\.?\s+\d{{1,2}}\b"
    rf"|\b{_DAY_SHORT}\.?,?\s+\d{{1,2}}"
    rf"|\b(?:this|every|next)\s+{_DAY_SHORT}\b|\b{_DAY_SHORT}\.?\s+(?:night|nite|brunch|quiz|party|special)\b"
    rf"|\b{_DAY_SHORT}\b(?=[^.\n]{{0,30}}\b\d{{1,2}}(?::\d{{2}})?\s?(?:am|pm)\b)"
    r"|\b\d{1,2}(?:st|nd|rd|th)?[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b|\b\d{1,2}(?:st|nd|rd|th)\b",
    re.I,
)
TIME = re.compile(r"\b\d{1,2}(?::\d{2})?\s?(?:am|pm|hrs|h)\b|\b\d{1,2}:\d{2}\b|\bfrom \d{1,2}\b", re.I)
PRICE = re.compile(r"\b(?:kes|ksh|kshs|sh)\.?\s?\d|\d[\d,]*\s?(?:kes|ksh|/-)|\bfree (?:entry|entrance|admission)\b", re.I)
TICKET = re.compile(r"\b(tickets?|entry|entrance|rsvp|link in (?:my |our )?bio|gates? open|advance|early bird|"
                    r"book (?:a |your )?(?:table|spot|seat)|reservations?|line[- ]?up|dj set|live (?:band|music|set))\b", re.I)


# Opening hours and menus ("Open Monday to Sunday 10am-10pm", "Mon-Fri 8am") are not events.
HOURS = re.compile(r"\b(open(?:ing hours)?|hours|we(?:'re| are) open|closed on)\b[^.\n]{0,40}?"
                   r"\b(mon(?:day)?|tue|wed|thu|fri|sat|sun|daily|every ?day|weekdays|weekends)\b", re.I)
EVENT_WORDS = re.compile(r"\b(tickets?|rsvp|link in (?:my |our )?bio|gates? open|early bird|line[- ]?up|dj|live (?:band|music|set)|"
                         r"concert|festival|party|show|launch|night|session|edition|tour|screening|workshop|class|"
                         r"brunch|quiz|trivia|karaoke|comedy|exhibition|market|meetup|summit|conference)\b", re.I)


def looks_like_event(text: str | None) -> bool:
    if not text:
        return False
    t = text[:4000]
    if not (DATE_WORDS.search(t) and (TIME.search(t) or PRICE.search(t) or TICKET.search(t))):
        return False
    if HOURS.search(t) and not EVENT_WORDS.search(t):
        return False  # a venue's hours and menu, not something on
    return True
