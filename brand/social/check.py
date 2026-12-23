#!/usr/bin/env python3
"""Checks the Plansy posting pack: honest words, sizes, alternative text and proof in the app.

    python3 brand/social/check.py                  the calendar in docs/marketing/, if it is there
    python3 brand/social/check.py path/to/file.md  a calendar somewhere else

Standard library only. It reads files and writes nothing. Exit code 1 if anything fails.
Honest words: ops/tools/copylint.py (held words fail too) plus the banned words in brand/pack.json,
on every caption, every word in a picture and every alternative text. A clean run is not proof:
a person still checks the claims in the finished app, and a Nairobi speaker checks Swahili and Sheng.
"""
from __future__ import annotations

import json
import re
import struct
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(REPO / "ops/tools"))
import copylint  # noqa: E402

WORDS = copylint.load_words()
CALENDAR = REPO / "docs/marketing/CONTENT-CALENDAR-2026-12-22.md"


def load(path: str):
    return json.loads((REPO / path).read_text(encoding="utf-8"))


def plain(text: str) -> str:
    text = text.translate(str.maketrans({"’": "'", "‘": "'", "“": '"', "”": '"'})).replace("&apos;", "'")
    return re.sub(r"\s+", " ", text)


def honest(text: str, pack: dict) -> list[str]:
    """Reasons these words may not be used. Empty means clean."""
    text = plain(text)
    out = [f'"{h.matched}" ({h.word.kind}{", ask a person" if h.word.level == "ask" else ""})' for h in copylint.lint_text(text, WORDS)]
    for kind, words in pack["banned_words"].items():
        if kind == "how":
            continue
        for w in words:
            if re.search(rf"(?<!\w){re.escape(w)}(?!\w)", text, re.I):
                out.append(f'"{w}" ({kind})')
    if text.count("!") > pack["voice"]["max_exclamation_marks"]:
        out.append("too many exclamation marks")
    if re.search(r"https?://|www\.|\b\w+\.(?:com|co\.ke|app|ke)\b", text, re.I):
        out.append("a web address")
    if re.search(r"(?:\+?254|\b0)[\s-]?[17]\d{2}[\s-]?\d{3}[\s-]?\d{3}\b", text):
        out.append("a phone number")
    return out


def picture_size(path: Path) -> tuple[int, int]:
    b = path.read_bytes()
    if b[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", b[16:24])
    if b[:2] != b"\xff\xd8":
        raise ValueError("not a PNG or JPEG")
    i = 2
    while i < len(b):
        marker, size = b[i + 1], struct.unpack(">H", b[i + 2 : i + 4])[0]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            h, w = struct.unpack(">HH", b[i + 5 : i + 9])
            return w, h
        i += 2 + size
    raise ValueError("no size in the JPEG")


def token(tokens: dict, path: str):
    node = tokens
    for k in path.split("."):
        node = node[k]
    v = node["$value"]
    return token(tokens, v[1:-1]) if isinstance(v, str) and v.startswith("{") else v


def calendar_captions(text: str) -> dict[str, str]:
    found = {}
    for part in re.split(r"^### ", text, flags=re.M)[1:]:
        m = re.search(r"\*\*Caption:\*\*\n> (.+)", part)
        if m:
            found[part.split(".")[0]] = m.group(1).replace("☐ language check", "").strip()
    return found


def main(calendar: Path = CALENDAR) -> int:
    bad: list[str] = []
    pack, posts, manifest = load("brand/pack.json"), load("docs/marketing/posts/posts.json")["posts"], load("brand/social/manifest.json")
    covers = load("brand/social/covers.json")["videos"]
    tokens = load("brand/v2/tokens.json")

    if len(posts) != 12:
        bad.append(f"{len(posts)} posts, expected 12")
    for p in posts:
        bad += [f"{p['id']} caption: {r}" for r in honest(p["caption"], pack)]
        if len(p["caption"]) > pack["channels"]["instagram"]["caption_max"]:
            bad.append(f"{p['id']} caption is too long")
        if len(p["cards"]) > pack["channels"]["instagram"]["post"]["carousel_max"]:
            bad.append(f"{p['id']} has too many cards")
    print(f"honest words: {len(posts)} captions, {len(bad)} problems")

    n = len(bad)
    for m in manifest:
        bad += [f"{m['file']} words: {r}" for r in honest(m["words"], pack)]
        bad += [f"{m['file']} alternative text: {r}" for r in honest(m["alt"], pack)]
        if len(m["alt"]) < 15:
            bad.append(f"{m['file']} has no alternative text")
    print(f"honest words: words and alternative text of {len(manifest)} pictures, {len(bad) - n} problems")

    n = len(bad)
    total = 0
    for m in manifest:
        f = REPO / m["file"]
        if not f.exists():
            bad.append(f"{m['file']} is missing")
            continue
        total += f.stat().st_size
        if picture_size(f) != (m["width"], m["height"]):
            bad.append(f"{m['file']} is {picture_size(f)}, expected {m['width']} x {m['height']}")
        if m["kind"] in ("post", "story") and f.stat().st_size > pack["channels"]["instagram"]["post"]["max_mb"] * 1e6:
            bad.append(f"{m['file']} is too heavy for Instagram")
    listed = {m["file"] for m in manifest}
    for folder in ("brand/social/profile", "brand/social/covers", "brand/social/templates", "docs/marketing/posts"):
        for f in (REPO / folder).rglob("*"):
            if f.suffix in (".jpg", ".png") and f.relative_to(REPO).as_posix() not in listed:
                bad.append(f"{f.relative_to(REPO)} is not made by the build")
    if total > pack["limits"]["all_pictures_max_mb"] * 1e6:
        bad.append(f"pictures are {total / 1e6:.1f} MB together")
    for name, ch in pack["channels"].items():
        for key in ("profile", "header"):
            if ch.get(key) and ch[key] not in listed:
                bad.append(f"pack.json {name} {key}: no such picture")
    print(f"pictures: {len(manifest)} files, {total / 1e6:.1f} MB, {len(bad) - n} problems")

    n = len(bad)
    count = 0
    for p in posts:
        for path, words in p["app_words"].items():
            src = plain((REPO / path).read_text(encoding="utf-8")) if (REPO / path).exists() else ""
            for w in words:
                count += 1
                if plain(w) not in src:
                    bad.append(f'{p["id"]}: "{w}" is not in {path}')
    for claim in pack["allowed_claims"]:
        count += 1
        if not (REPO / claim["proof"]).exists():
            bad.append(f"no proof file for: {claim['claim']}")
    for name, colour in pack["colours"].items():
        if token(tokens, colour["token"]).upper() != colour["hex"].upper():
            bad.append(f"colour {name} differs from the brand tokens")
    print(f"proof: {count} app words and claims, {len(pack['colours'])} colours, {len(bad) - n} problems")

    if calendar.exists():
        n = len(bad)
        text = calendar.read_text(encoding="utf-8")
        theirs = calendar_captions(text)
        for p in posts:
            if theirs.get(p["id"]) != p["caption"]:
                bad.append(f"{p['id']} caption differs from the content calendar")
        for v in covers:
            if plain(v["headline"]) not in plain(text):
                bad.append(f"cover {v['id']} words are not in the content calendar")
        print(f"content calendar: {len(posts)} captions and {len(covers)} covers compared, {len(bad) - n} problems")
    else:
        print("content calendar: not in this folder yet, NOT compared")

    print("\n".join(["FAILED"] + bad) if bad else "All checks passed.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(*map(Path, sys.argv[1:2])))
