"""Seed apply: turn the feed seed list and the finder's approved rows into the city's feed and markup lists.

Offline and the same every time. It makes no network call, calls no model, needs no key and no database,
and reads no clock: a run depends only on the files it is given.

What it writes (and nothing else):
- the `urls` of the sources `ical:venues` and `rss:organisers` in `config/cities/<city>.toml`, and their
  `enabled` key, which is always `false`;
- the generated block of `config/seeds/<city>-jsonld-proposed.txt`, the markup list that no source reads yet.

What it never does:
- turn a source on. No flag does. Turning the three feed sources on waits for decision 3 (the terms of the
  public feeds) and the server part of the plan row.
- touch `jsonld:seeds` or `config/seeds/<city>-jsonld.txt`: today's live markup reading stays as it is.
- use a row it may not use: robots.txt must say `allowed`, the host must not be refused, opted out, held or a
  site we never read, and a finder row is used only when a person approved it and switched it on.

Run it from `services/discovery`:

    python -m discovery.seedapply --seed-list ../../ops/sources/event-feeds.csv --city nairobi          (dry run)
    python -m discovery.seedapply --seed-list ../../ops/sources/event-feeds.csv --city nairobi --write
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import tempfile
import tomllib
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urlsplit, urlunsplit

from .config import CONFIG_DIR, CityConfig, load_city
from .optout import OptOutList, host_of
from .seedprobe import refused_host
from .sites import LUMA_HOSTS, no_parser_site

BEGIN = "# seedapply:begin (generated, do not edit by hand)"
END = "# seedapply:end"

ICAL_ID = "ical:venues"
RSS_ID = "rss:organisers"
HEADER_NOTE = "# Seed pages for the JSON-LD adapter. One public, logged-out URL per line."

# The feed type of a row decides the list it goes to.
LIST_OF_TYPE = {"ical": "ical", "rss": "rss", "atom": "rss", "schema_org": "markup"}

# Why a row was left out: a short code (for tests and counts) and a sentence (for people).
REASONS = {
    "malformed-row": "the row is not a row of the seed list",
    "not-approved": "the finder row is not approved (approved must be exactly true)",
    "switch-not-on": "the finder row is not switched on (switch must be exactly on)",
    "robots-not-allowed": "robots.txt did not say allowed",
    "not-a-web-address": "not a web address",
    "bad-site-address": "the site address is not a web address we can check",
    "social-host": "a social platform host, never fetched",
    "google-host": "a Google host, never fetched",
    "opted-out": "on the opt-out list",
    "held-host": "a ticket site that is switched off",
    "no-parser-site": "a site we never read",
    "no-reader-for-type": "no reader for this type yet",
    "duplicate": "the same address as an earlier row",
}


# ------------------------------------------------------------------ the rows

def load_seed_rows(csv_path: Path | str) -> tuple[list[dict[str, str]], int]:
    """The rows of the seed list as dicts, in file order, and how many rows were skipped for having no feed address."""
    rows: list[dict[str, str]] = []
    skipped = 0
    with open(csv_path, newline="", encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            if not (row.get("feed_url") or "").strip():
                skipped += 1
                continue
            rows.append({k: (v or "") for k, v in row.items() if k is not None})
    return rows, skipped


def load_finder_rows(proposal_path: Path | str | None) -> list[Any]:
    """The `rows` of a finder proposal file, as written. A missing file (or no file named) gives no rows: the
    finder is optional. A file whose `kind` is not `seed-proposal` is an error."""
    if proposal_path is None:
        return []
    p = Path(proposal_path)
    if not p.exists():
        return []
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except ValueError as e:
        raise ValueError(f"{p}: not a finder proposal file ({e})") from e
    if not isinstance(data, dict) or data.get("kind") != "seed-proposal":
        raise ValueError(f"{p}: not a finder proposal file (kind must be 'seed-proposal')")
    rows = data.get("rows", [])
    if not isinstance(rows, list):
        raise ValueError(f"{p}: 'rows' must be a list")
    return rows


# ------------------------------------------------------------------ choosing

@dataclass(frozen=True)
class Source:
    """A row that may be used, with the list it goes to and the address as it is written to that list."""

    origin: str        # seed-list | finder
    source_name: str
    feed_type: str     # as the row says (ical, rss, atom, schema_org)
    target: str        # ical | rss | markup
    url: str
    key: str           # the address for comparing (see address_key)


@dataclass(frozen=True)
class LeftOut:
    origin: str
    source_name: str
    feed_url: str
    feed_type: str
    code: str          # a key of REASONS

    @property
    def reason(self) -> str:
        return REASONS[self.code]


def address_key(url: str) -> str:
    """For telling whether two addresses are one: scheme ignored, host in lower case, `www.` and a trailing slash
    and a fragment ignored. The path and the query keep their case."""
    p = urlsplit(url.strip())
    host = p.netloc.lower().removeprefix("www.")
    return host + p.path.rstrip("/") + (f"?{p.query}" if p.query else "")


_BAD_CHARS = re.compile(r"[\s\x00-\x1f\x7f]")


def web_address(url: str) -> str | None:
    """The address as it goes into a list: `webcal://` and `webcals://` become `https://`, the fragment is dropped.
    None for anything that is not an http or https address with a host (no credentials in it, no spaces)."""
    url = (url or "").strip()
    if not url or _BAD_CHARS.search(url):
        return None
    url = re.sub(r"^webcals?://", "https://", url, flags=re.I)
    try:
        p = urlsplit(url)
        if p.scheme not in ("http", "https") or not p.hostname or "@" in p.netloc:
            return None
        p.port  # noqa: B018 (a bad port raises ValueError)
    except ValueError:
        return None
    return urlunsplit((p.scheme, p.netloc, p.path, p.query, ""))


def _text(row: dict[str, Any], key: str) -> str:
    v = row.get(key)
    return v.strip() if isinstance(v, str) else ""


def _host_in(host: str, hosts: set[str]) -> bool:
    return any(host == h or host.endswith("." + h) for h in hosts)


def _held_set(held: CityConfig | Iterable[str] | None) -> set[str]:
    # Luma is always held here: only the `luma` source's own feed is read, never a Luma page or another feed
    # there, so no seed list may hold one, also while the luma source is switched on.
    always = set(LUMA_HOSTS)
    if held is None:
        return always
    if isinstance(held, CityConfig):
        return always | set(held.held_hosts())
    return always | {h.lower().removeprefix("www.") for h in held}


def _judge(row: Any, origin: str, optout: OptOutList, held: set[str]) -> tuple[Source | None, str | None]:
    """(a source, None) if the row may be used, else (None, the code of why not). Duplicates are not judged here."""
    if not isinstance(row, dict):
        return None, "malformed-row"
    if origin == "finder":
        if row.get("approved") is not True:  # a JSON boolean only: "true", 1 and a missing key do not count
            return None, "not-approved"
        if row.get("switch") != "on":
            return None, "switch-not-on"
    # The seed list's own `switch` column says whether a person has opened the row, not whether the feed may be
    # used; its robots result decides. (Nothing is turned on from here either way.)
    if _text(row, "robots_status") != "allowed":
        return None, "robots-not-allowed"
    feed = web_address(_text(row, "feed_url"))
    if feed is None:
        return None, "not-a-web-address"
    site_raw = _text(row, "site_url")
    site = web_address(site_raw) if site_raw else None
    if site_raw and site is None:
        # fail closed: a site address we cannot read is never skipped by the host checks below
        return None, "bad-site-address"
    addresses = [feed] + ([site] if site else [])
    for a in addresses:
        why = refused_host(host_of(a))
        if why:
            return None, why
    if any(optout.url_blocked(a) for a in addresses):
        return None, "opted-out"
    if any(_host_in(host_of(a), held) for a in addresses):
        return None, "held-host"
    if any(no_parser_site(a) is not None for a in addresses):
        return None, "no-parser-site"
    ftype = _text(row, "feed_type").lower()
    target = LIST_OF_TYPE.get(ftype)
    if target is None:
        return None, "no-reader-for-type"
    return Source(origin, _text(row, "source_name"), ftype, target, feed, address_key(feed)), None


def choose_sources(
    seed_rows: Iterable[Any],
    finder_rows: Iterable[Any],
    optout: OptOutList,
    held_hosts: CityConfig | Iterable[str] | None = None,
) -> tuple[list[Source], list[LeftOut]]:
    """The rows that may be used, and the rows left out with the reason.

    `held_hosts` is the city's config (its `held_hosts()` is used) or the host names themselves.
    Order of the chosen sources: the seed list in its own order, then the finder rows sorted by address. A finder
    row's place in its file is not part of the result. A repeated address is one source: the seed-list row wins
    over a finder row, and the first row over a later one (for finder rows, the first by address and spelling)."""
    held = _held_set(held_hosts)
    seen: set[str] = set()
    chosen_seed: list[Source] = []
    chosen_finder: list[Source] = []
    left: list[LeftOut] = []

    def drop(row: Any, origin: str, code: str) -> None:
        r = row if isinstance(row, dict) else {}
        left.append(LeftOut(origin, _text(r, "source_name"), _text(r, "feed_url"), _text(r, "feed_type"), code))

    for row in seed_rows:
        src, code = _judge(row, "seed-list", optout, held)
        if src is None:
            drop(row, "seed-list", code or "malformed-row")
        elif src.key in seen:
            drop(row, "seed-list", "duplicate")
        else:
            seen.add(src.key)
            chosen_seed.append(src)

    # Finder rows: judged one by one, then taken in the order of their addresses (not of their place in the file),
    # so the same rows in any order give the same lists, also when two rows spell one address differently.
    candidates: list[tuple[Source, Any]] = []
    for row in finder_rows:
        src, code = _judge(row, "finder", optout, held)
        if src is None:
            drop(row, "finder", code or "malformed-row")
        else:
            candidates.append((src, row))
    candidates.sort(key=lambda c: (c[0].key, c[0].url, c[0].source_name))
    for src, row in candidates:
        if src.key in seen:
            drop(row, "finder", "duplicate")
        else:
            seen.add(src.key)
            chosen_finder.append(src)
    return chosen_seed + chosen_finder, left


# ------------------------------------------------------------------ editing the files as text

_HEADER = re.compile(r"^\s*\[\[?[^\[\]]+\]\]?\s*(#.*)?$")
_ID = re.compile(r'^id\s*=\s*"([^"]*)"\s*(#.*)?$')
_URLS_KEY = re.compile(r"^urls\s*=")
_ENABLED_KEY = re.compile(r"^enabled\s*=")
_CADENCE_KEY = re.compile(r"^cadence\s*=")


def _toml_string(s: str) -> str:
    return json.dumps(s)  # a JSON string is a TOML basic string


def _urls_lines(urls: list[str]) -> list[str]:
    if not urls:
        return ["urls = []"]
    return ["urls = ["] + [f"  {_toml_string(u)}," for u in urls] + ["]"]


def _source_block(lines: list[str], source_id: str) -> tuple[int, int]:
    """(first line, line after the last) of the `[[sources]]` table with this id."""
    heads = [i for i, ln in enumerate(lines) if _HEADER.match(ln)]
    found = []
    for n, start in enumerate(heads):
        if lines[start].strip() != "[[sources]]":
            continue
        end = heads[n + 1] if n + 1 < len(heads) else len(lines)
        for ln in lines[start + 1:end]:
            m = _ID.match(ln)
            if m:
                if m.group(1) == source_id:
                    found.append((start, end))
                break
    if len(found) != 1:
        raise ValueError(f"the city file has {len(found)} [[sources]] tables with id {source_id!r}; expected exactly 1")
    return found[0]


def _end_of_value(block: list[str], start: int) -> int:
    """The line after the last line of the key that begins at `block[start]` (a value may run over many lines)."""
    for j in range(start, len(block)):
        try:
            tomllib.loads("\n".join(block[start:j + 1]))
            return j + 1
        except tomllib.TOMLDecodeError:
            continue
    raise ValueError(f"cannot read the value that starts at: {block[start]!r}")


def _edit_source(lines: list[str], source_id: str, urls: list[str] | None) -> list[str]:
    """Set `enabled = false` and (when urls is not None) `urls` in one source table; nothing else changes."""
    start, end = _source_block(lines, source_id)
    block = lines[start:end]
    if urls is not None:
        new = _urls_lines(urls)
        i = next((n for n, ln in enumerate(block) if _URLS_KEY.match(ln)), None)
        if i is None:
            tail = len(block)
            while tail > 1 and not block[tail - 1].strip():
                tail -= 1
            block[tail:tail] = new
        else:
            block[i:_end_of_value(block, i)] = new
    i = next((n for n, ln in enumerate(block) if _ENABLED_KEY.match(ln)), None)
    if i is not None:
        block[i] = "enabled = false"
    else:
        c = next((n for n, ln in enumerate(block) if _CADENCE_KEY.match(ln)), None)
        if c is None:
            u = next((n for n, ln in enumerate(block) if _URLS_KEY.match(ln)), None)
            c = (u - 1) if u is not None else len(block) - 1
        block.insert(c + 1, "enabled = false")
    return lines[:start] + block + lines[end:]


def render_city_file(text: str, ical_urls: list[str], rss_urls: list[str]) -> str:
    """The city file with the `urls` and `enabled` keys of `ical:venues` and `rss:organisers` set; both are
    switched off (`enabled = false`). Comments, other tables and key order stay as they are. `jsonld:seeds` is
    not touched. Raises ValueError when one of the two tables is missing."""
    lines = text.split("\n")
    lines = _edit_source(lines, ICAL_ID, list(ical_urls))
    lines = _edit_source(lines, RSS_ID, list(rss_urls))
    return "\n".join(lines)


def _hand_kept_keys(lines: list[str]) -> set[str]:
    keys = set()
    for ln in lines:
        u = ln.split("#", 1)[0].strip()
        if u:
            keys.add(address_key(u))
    return keys


def render_markup_seeds(text: str, urls: list[str]) -> str:
    """The markup seed file with its generated block replaced (or added at the end on a first run). Every line
    outside the block stays as it is. A URL that is already a hand-kept line outside the block is not repeated
    in the block."""
    lines = text.split("\n")
    begins = [i for i, ln in enumerate(lines) if ln.strip() == BEGIN]
    ends = [i for i, ln in enumerate(lines) if ln.strip() == END]
    if len(begins) != len(ends) or len(begins) > 1 or (begins and begins[0] > ends[0]):
        raise ValueError("the markup seed file has a broken generated block (one begin line and one end line are expected)")
    outside = lines[:begins[0]] + lines[ends[0] + 1:] if begins else lines
    kept = _hand_kept_keys(outside)
    fresh: list[str] = []
    for u in urls:
        k = address_key(u)
        if k not in kept:
            kept.add(k)
            fresh.append(u)
    block = [BEGIN] + fresh + [END]
    if begins:
        lines[begins[0]:ends[0] + 1] = block
        return "\n".join(lines)
    if lines and lines[-1] == "":
        lines.pop()
    if lines and lines[-1].strip():
        lines.append("")
    return "\n".join(lines + block + [""])


# ------------------------------------------------------------------ the whole run

@dataclass
class Report:
    seed_rows: int = 0
    skipped_no_feed: int = 0
    finder_rows: int = 0
    chosen: list[Source] = field(default_factory=list)
    left_out: list[LeftOut] = field(default_factory=list)
    changed: bool = False
    written: list[str] = field(default_factory=list)   # paths written (empty for a dry run)
    would_change: list[str] = field(default_factory=list)  # paths whose text differs from what is on disk
    city_file: str = ""
    markup_file: str = ""

    def counts(self) -> dict[str, int]:
        return {t: sum(1 for s in self.chosen if s.target == t) for t in ("ical", "rss", "markup")}

    def left_out_counts(self) -> dict[str, int]:
        out: dict[str, int] = {}
        for lo in self.left_out:
            out[lo.code] = out.get(lo.code, 0) + 1
        return dict(sorted(out.items()))

    def lines(self) -> list[str]:
        c = self.counts()
        out = [
            f"seed list: {self.seed_rows} rows ({self.skipped_no_feed} more skipped for no feed address); "
            f"finder: {self.finder_rows} rows",
            f"chosen: {len(self.chosen)} (ical:venues {c['ical']}, rss:organisers {c['rss']}, markup {c['markup']})",
            f"left out: {len(self.left_out)}",
        ]
        out += [f"  {code}: {n}" for code, n in self.left_out_counts().items()]
        out += [f"  - {lo.source_name or lo.feed_url!r} ({lo.feed_type or '?'}): {lo.reason}"
                for lo in self.left_out if lo.origin == "seed-list"]
        verb = "changed" if self.written else "would change"
        out.append(f"{self.city_file}: {verb if self.city_file in self.would_change else 'no change'}")
        out.append(f"{self.markup_file}: {verb if self.markup_file in self.would_change else 'no change'}")
        out.append("written: " + (", ".join(self.written) if self.written else "nothing"))
        out.append("sources turned on: 0 (ical:venues and rss:organisers are enabled = false)")
        return out


def _read(path: Path) -> str:
    return path.read_bytes().decode("utf-8")


def _verify_city_text(text: str, city: str, ical: list[str], rss: list[str]) -> None:
    """The new city file must parse, load with load_city, and carry the chosen urls with both sources off."""
    tomllib.loads(text)
    with tempfile.TemporaryDirectory(prefix="seedapply-") as scratch:
        (Path(scratch) / "cities").mkdir()
        (Path(scratch) / "cities" / f"{city}.toml").write_bytes(text.encode("utf-8"))
        cfg = load_city(city, Path(scratch))
    for sid, want in ((ICAL_ID, ical), (RSS_ID, rss)):
        src = cfg.source(sid)
        if src is None or src.enabled or list(src.options.get("urls") or []) != want:
            raise ValueError(f"the new city file does not carry the chosen urls for {sid} with the source off")


def apply_seeds(
    seed_csv: Path | str,
    proposal: Path | str | None,
    city_dir: Path | str,
    optout_path: Path | str | None,
    write: bool = False,
    city: str = "nairobi",
) -> Report:
    """Choose the sources and build the new city file and markup seed file. `city_dir` is the config folder (it holds
    `cities/` and `seeds/`). With `write=False` nothing is written. With `write=True` both texts are built and
    checked first, and the files are replaced only when everything holds; if anything fails no file is changed."""
    cdir = Path(city_dir)
    city_path = cdir / "cities" / f"{city}.toml"
    live_markup = cdir / "seeds" / f"{city}-jsonld.txt"
    markup_path = cdir / "seeds" / f"{city}-jsonld-proposed.txt"

    seed_rows, skipped = load_seed_rows(seed_csv)
    finder_rows = load_finder_rows(proposal)
    cfg = load_city(city, cdir)
    chosen, left = choose_sources(seed_rows, finder_rows, OptOutList.load(optout_path), cfg)

    ical = [s.url for s in chosen if s.target == "ical"]
    rss = [s.url for s in chosen if s.target == "rss"]
    markup = [s.url for s in chosen if s.target == "markup"]

    old_city = _read(city_path)
    new_city = render_city_file(old_city, ical, rss)
    _verify_city_text(new_city, city, ical, rss)
    # The proposed markup list starts from the live hand-kept list (read only), so it keeps the hand-kept lines.
    if markup_path.exists():
        old_markup = _read(markup_path)
    elif live_markup.exists():
        old_markup = _read(live_markup)
    else:
        old_markup = HEADER_NOTE + "\n"
    new_markup = render_markup_seeds(old_markup, markup)
    on_disk_markup = _read(markup_path) if markup_path.exists() else None

    report = Report(seed_rows=len(seed_rows), skipped_no_feed=skipped, finder_rows=len(finder_rows), chosen=chosen,
                    left_out=left, city_file=str(city_path), markup_file=str(markup_path))
    plan = [(city_path, old_city, new_city), (markup_path, on_disk_markup, new_markup)]
    report.would_change = [str(p) for p, old, new in plan if old != new]
    report.changed = bool(report.would_change)
    if write and report.changed:
        _replace_files([(p, new) for p, old, new in plan if old != new], {p: old for p, old, _ in plan})
        report.written = list(report.would_change)
    return report


def _replace_files(files: list[tuple[Path, str]], before: dict[Path, str | None]) -> None:
    """Write each new text to a temporary file beside the real one, then replace the real files. If a replace
    fails, the files already replaced are put back."""
    temps: list[tuple[Path, Path]] = []
    done: list[Path] = []
    try:
        for path, text in files:
            path.parent.mkdir(parents=True, exist_ok=True)
            fd, tmp = tempfile.mkstemp(prefix=f".{path.name}.", suffix=".tmp", dir=path.parent)
            with os.fdopen(fd, "wb") as fh:
                fh.write(text.encode("utf-8"))
            temps.append((Path(tmp), path))
        for tmp, path in temps:
            os.replace(tmp, path)
            done.append(path)
    except BaseException:
        for path in done:
            old = before.get(path)
            if old is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(old.encode("utf-8"))
        raise
    finally:
        for tmp, _ in temps:
            tmp.unlink(missing_ok=True)


# ------------------------------------------------------------------ command line

def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m discovery.seedapply", description=__doc__.split("\n\n")[0])
    ap.add_argument("--seed-list", required=True, help="the feed seed list (ops/sources/event-feeds.csv)")
    ap.add_argument("--proposal", default=None, help="a finder proposal file (optional; a missing file adds nothing)")
    ap.add_argument("--city", default="nairobi")
    ap.add_argument("--config-dir", default=str(CONFIG_DIR), help="the config folder (default: this service's config/)")
    ap.add_argument("--optout", default=None, help="the opt-out list (default: <config-dir>/optout.json)")
    ap.add_argument("--write", action="store_true", help="write the files; without it this is a dry run")
    args = ap.parse_args(argv)
    cdir = Path(args.config_dir)
    report = apply_seeds(args.seed_list, args.proposal, cdir, args.optout or cdir / "optout.json", write=args.write, city=args.city)
    print("\n".join(report.lines()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
