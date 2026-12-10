"""Check ops/goodfor/lexicon.csv.

Run: python3 ops/goodfor/check.py [path-to-lexicon.csv]

Rules:
- the 10 tags of decision 20 (option a); each has MIN_FOR "for" and MIN_AGAINST "against" phrases;
- each tag has phrases in English (en), Swahili (sw) and Sheng (sh), for and against;
- negation words and intensifiers exist in all three languages, under the tag "all";
- no empty or duplicate phrase within a tag, polarity and language; no phone- or email-shaped text.
"""
import csv
import re
import sys
from pathlib import Path

# Decision 20, option (a): the 10 named tags. Change this one list to add tags
# ("watching the game", "working from here") after a month of Takes.
TAGS = ["date_night", "big_groups", "birthdays", "work_drinks", "families",
        "cheap_eats", "live_music", "late_night", "quiet_talk", "outdoor"]
MIN_FOR = 25
MIN_AGAINST = 8
LANGS = ["en", "sw", "sh"]
WORD_KINDS = ["negation", "intensifier"]
COLUMNS = ["tag", "polarity", "lang", "phrase"]

EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")
PHONE = re.compile(r"(?<![\w/=.-])(?:\+?254|0)[\s-]?[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)")


def check(path: Path) -> list[str]:
    errs: list[str] = []
    with path.open(encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        header = next(reader, [])
        if header != COLUMNS:
            return [f"header must be {','.join(COLUMNS)}"]
        rows = [(n, r) for n, r in enumerate(reader, start=2)]
    count: dict[tuple[str, str, str], int] = {}
    seen: set[tuple[str, str, str, str]] = set()
    for n, r in rows:
        if len(r) != 4:
            errs.append(f"line {n}: needs 4 columns")
            continue
        tag, pol, lang, phrase = r
        if tag != "all" and tag not in TAGS:
            errs.append(f"line {n}: unknown tag {tag!r}")
        if pol not in {"for", "against", *WORD_KINDS}:
            errs.append(f"line {n}: unknown polarity {pol!r}")
        if (tag == "all") != (pol in WORD_KINDS):
            errs.append(f"line {n}: negation and intensifier rows use tag 'all', and only they do")
        if lang not in LANGS:
            errs.append(f"line {n}: unknown language {lang!r}")
        if not phrase.strip() or phrase != phrase.strip() or phrase != phrase.lower():
            errs.append(f"line {n}: phrase must be non-empty, trimmed and lower case")
        if EMAIL.search(phrase) or PHONE.search(phrase):
            errs.append(f"line {n}: looks like personal data")
        if (tag, pol, lang, phrase) in seen:
            errs.append(f"line {n}: duplicate phrase {phrase!r}")
        seen.add((tag, pol, lang, phrase))
        count[(tag, pol, lang)] = count.get((tag, pol, lang), 0) + 1
    for tag in TAGS:
        for pol, minimum in (("for", MIN_FOR), ("against", MIN_AGAINST)):
            total = sum(count.get((tag, pol, lang), 0) for lang in LANGS)
            if total < minimum:
                errs.append(f"{tag}: {total} '{pol}' phrases, need {minimum}")
            for lang in LANGS:
                if not count.get((tag, pol, lang)):
                    errs.append(f"{tag}: no '{pol}' phrase in {lang}")
    for kind in WORD_KINDS:
        for lang in LANGS:
            if not count.get(("all", kind, lang)):
                errs.append(f"no {kind} word in {lang}")
    return errs


def warnings(path: Path) -> list[str]:
    """Warn (never fail) when a 'for' phrase itself holds a negation word, whole words only.

    A matched phrase is read whole, so these are fine; the warning is a prompt to look again.
    """
    with path.open(encoding="utf-8", newline="") as f:
        rows = [r for r in csv.reader(f)][1:]
    negs = {r[3] for r in rows if len(r) == 4 and r[1] == "negation"}
    warns: list[str] = []
    for r in rows:
        if len(r) != 4 or r[1] != "for":
            continue
        for neg in sorted(negs):
            if re.search(rf"(?<![\w']){re.escape(neg)}(?![\w'])", r[3]):
                warns.append(f"WARN {r[0]}/{r[2]}: 'for' phrase {r[3]!r} holds negation word {neg!r}")
                break
    return warns


def main(argv: list[str]) -> int:
    path = Path(argv[1]) if len(argv) > 1 else Path(__file__).with_name("lexicon.csv")
    errs = check(path)
    for e in errs:
        print(e)
    if not errs:
        for w in warnings(path):
            print(w)
    print(f"{'OK' if not errs else 'FIX'}: {len(errs)} problem(s)")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
