"""Seed apply: turn the feed seed list and the finder's approved rows into the city's feed and markup lists.

It is offline and gives the same answer every time. It reads two files (the hand-found seed list
`ops/sources/event-feeds.csv`, and an optional finder proposal file), picks the rows that may be used, and writes:

- the `urls` of the `ical:venues` source (iCal feeds) in the city file;
- the `urls` of the `rss:organisers` source (RSS and Atom feeds) in the city file;
- the generated block of the markup seed file `config/seeds/<city>-jsonld-proposed.txt`
  (pages with schema.org Event markup). No source reads that file yet; the server part, after decision 3, wires it in.

What it never does:
- turn a source on. Both feed sources get `enabled = false`; no flag changes that. The `jsonld:seeds` source and
  `config/seeds/<city>-jsonld.txt` are not touched at all.
- make a network call, call a model, need a key, or touch a database. Standard library plus the service's own
  `seedprobe`, `optout`, `sites` and `config` modules. No clock is read: nothing here depends on the date.
- use a row the rules leave out. Every left-out row is listed with its reason.
- change a file unless it can prove the new city file still loads (`tomllib` and `config.load_city`) and that
  nothing but the named keys changed. A failed apply leaves every file as it was.

Run it: `python -m discovery.seedapply --seed-list ../../ops/sources/event-feeds.csv --city nairobi [--write]`.
The default is a dry run that prints the report.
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
from urllib.parse import urlsplit

from .config import CONFIG_DIR, CityConfig, load_city
from .optout import OptOutList
from .seedprobe import REFUSED_WHY, refused_host
from .sites import no_parser_site

ICAL_SOURCE = "ical:venues"
RSS_SOURCE = "rss:organisers"
FEED_SOURCES = (ICAL_SOURCE, RSS_SOURCE)

BEGIN_MARK = "# seedapply:begin (generated, do not edit by hand)"
END_MARK = "# seedapply:end"
MARKUP_HEADER = (
    "# Proposed seed pages for the JSON-LD adapter (pex11). Nothing reads this file yet: the server part, after",
    "# decision 3, points the `jsonld:seeds` source at it. One public, logged-out URL per line, `#` for a comment.",
    "# Lines outside the generated block are kept by hand. The block is written by `python -m discovery.seedapply`.",
)

# The list a feed type goes to.
LIST_OF_TYPE = {"ical": "ical", "rss": "rss", "atom": "rss", "schema_org": "markup"}
SEED_LIST = "seed-list"
FINDER = "finder"


# ------------------------------------------------------------------ the two inputs

def load_seed_rows(csv_path: Path | str, skipped: list[dict[str, str]] | None = None) -> list[dict[str, str]]:
    """The rows of the seed list, in file order, as dicts. A row with no feed address is not returned; it is
    added to `skipped` (when given), so the caller can count it."""
    rows: list[dict[str, str]] = []
    with open(csv_path, newline="", encoding="utf-8-sig") as fh:
        for row in csv.DictReader(fh):
            clean = {k: (v or "").strip() for k, v in row.items() if k is not None}
            if not clean.get("feed_url"):
                if skipped is not None:
                    skipped.append(clean)
                continue
            rows.append(clean)
    return rows


def load_finder_rows(proposal_path: Path | str | None) -> list[dict[str, Any]]:
    """The `rows` of a finder proposal file, as they are (`approved` keeps its JSON type: a string `"true"` stays
    a string, so it can be refused). The finder is optional: no path or a missing file gives no rows. A file
    that is not a seed proposal, or is not JSON, is an error."""
    if proposal_path is None:
        return []
    p = Path(proposal_path)
    if not p.exists():
        return []
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise ValueError(f"{p}: not a finder proposal file (not JSON: {e})") from e
    if not isinstance(data, dict) or data.get("kind") != "seed-proposal":
        raise ValueError(f"{p}: not a finder proposal file (its kind is not 'seed-proposal')")
    rows = data.get("rows", [])
    if not isinstance(rows, list):
        raise ValueError(f"{p}: the proposal's rows are not a list")
    return list(rows)


# ------------------------------------------------------------------ addresses

def web_address(raw: Any) -> str | None:
    """The address as it will be asked for, or None when it is not a web address.

    http and https with a host are kept as written. `webcal://` (and `webcals://`) becomes `https://`. Anything
    else (ftp, mailto, no host, white space or control characters inside, a bad port) gives None."""
    if not isinstance(raw, str):
        return None
    s = raw.strip()
    if not s or any(ord(c) < 33 or ord(c) == 127 for c in s):
        return None
    s = re.sub(r"^webcals?://", "https://", s, flags=re.I)
    try:
        p = urlsplit(s)
        p.port  # noqa: B018 (raises ValueError for a bad port)
    except ValueError:
        return None
    if p.scheme.lower() not in ("http", "https") or not p.hostname:
        return None
    return s


def address_key(url: str) -> str:
    """One address, one key: scheme and host in lower case, `www.` ignored, a trailing slash and a fragment
    ignored. The path keeps its case and the query stays (`?ical=1` is part of the address)."""
    p = urlsplit(url.strip() if "://" in url else f"https://{url.strip()}")
    host = (p.netloc.rpartition("@")[2]).lower().removeprefix("www.")
    path = p.path.rstrip("/")
    return f"{p.scheme.lower()}://{host}{path}" + (f"?{p.query}" if p.query else "")


def _hosts(*urls: str) -> list[str]:
    out = []
    for u in urls:
        if u:
            try:
                h = (urlsplit(u if "://" in u else f"https://{u}").hostname or "").lower()
            except ValueError:
                h = ""
            if h:
                out.append(h)
    return out


# ------------------------------------------------------------------ choosing

@dataclass(frozen=True)
class ChosenSource:
    url: str                # the address that goes into the list (webcal:// already changed to https://)
    list: str               # ical | rss | markup
    source_name: str
    feed_type: str
    origin: str             # seed-list | finder

    def as_dict(self) -> dict[str, str]:
        return {"url": self.url, "list": self.list, "source_name": self.source_name,
                "feed_type": self.feed_type, "origin": self.origin}


@dataclass(frozen=True)
class LeftOut:
    origin: str
    source_name: str
    feed_url: str
    feed_type: str
    reason: str

    def as_dict(self) -> dict[str, str]:
        return {"origin": self.origin, "source_name": self.source_name, "feed_url": self.feed_url,
                "feed_type": self.feed_type, "reason": self.reason}


def held_hosts_of(city_dir: Path | str, city: str = "nairobi") -> set[str]:
    """Hosts of ticket sites that are switched off in the city file (`CityConfig.held_hosts`)."""
    return load_city(city, Path(city_dir)).held_hosts()


def _held(host: str, held: set[str]) -> bool:
    h = host.removeprefix("www.")
    return any(h == x or h.endswith("." + x) for x in held)


def choose_sources(
    seed_rows: Iterable[dict[str, Any]],
    finder_rows: Iterable[dict[str, Any]],
    optout: OptOutList,
    city_dir_or_held_hosts: Path | str | Iterable[str] | CityConfig,
    city: str = "nairobi",
) -> tuple[list[ChosenSource], list[LeftOut]]:
    """The sources that may be used, and the rows left out with a reason each.

    Seed-list rows come first, in file order. Finder rows come after, in the order of their address (a stable
    sort, so the same row twice keeps file order, and the finder file's own row order does not change the
    result). A row goes through these checks in order, and the first that fails names the reason:
    finder approval, robots result, web address, refused host, opt-out, held ticket host, site with no parser,
    feed type, repeated address. See the module docstring and the tests for each."""
    if isinstance(city_dir_or_held_hosts, CityConfig):
        held = city_dir_or_held_hosts.held_hosts()
    elif isinstance(city_dir_or_held_hosts, (str, Path)):
        held = held_hosts_of(city_dir_or_held_hosts, city)
    else:
        held = {str(h).lower().removeprefix("www.") for h in city_dir_or_held_hosts}

    chosen: list[ChosenSource] = []
    left: list[LeftOut] = []
    seen: dict[str, ChosenSource] = {}

    def out(origin: str, row: dict[str, Any], reason: str) -> None:
        left.append(LeftOut(origin, str(row.get("source_name") or ""), str(row.get("feed_url") or ""),
                            str(row.get("feed_type") or ""), reason))

    def consider(origin: str, row: Any) -> None:
        if not isinstance(row, dict):
            left.append(LeftOut(origin, "", "", "", "not a row"))
            return
        # a) a finder row is used only when a person (or a rule) approved it and switched it on
        if origin == FINDER:
            if row.get("approved") is not True:
                return out(origin, row, "not approved")
            if row.get("switch") != "on":
                return out(origin, row, f"switch is not 'on' ({row.get('switch')!r})")
        # c) robots.txt must have said yes
        robots = str(row.get("robots_status") or "").strip().lower()
        if robots != "allowed":
            return out(origin, row, f"robots.txt result is not 'allowed' ({str(row.get('robots_status') or '').strip() or 'empty'})")
        # d) a web address
        feed = web_address(row.get("feed_url"))
        if feed is None:
            return out(origin, row, "not a web address" if str(row.get("feed_url") or "").strip() else "no feed address")
        site = str(row.get("site_url") or "").strip()
        hosts = _hosts(feed, site)
        # c) refused hosts, opt-outs, held ticket hosts, sites we never read
        for h in hosts:
            kind = refused_host(h)
            if kind:
                return out(origin, row, f"{kind}: {REFUSED_WHY[kind]}")
        if optout.url_blocked(feed) or (site and optout.url_blocked(site)):
            return out(origin, row, "opted out (domain or URL on the opt-out list)")
        name = str(row.get("source_name") or "")
        if optout.venue_blocked(name) or optout.organiser_blocked(name):
            return out(origin, row, "opted out (venue or organiser on the opt-out list)")
        if any(_held(h, held) for h in hosts):
            return out(origin, row, "held ticket host (that site is switched off until Nilay says yes)")
        np = no_parser_site(feed)
        if np is not None:
            return out(origin, row, f"a site we never read ({np.name})")
        # e) the type decides the list
        ftype = str(row.get("feed_type") or "").strip().lower()
        which = LIST_OF_TYPE.get(ftype)
        if which is None:
            return out(origin, row, "no reader for this type yet" + (f" ({ftype})" if ftype else ""))
        # f) one address is one source; the first row wins (seed list before finder)
        key = address_key(feed)
        if key in seen:
            first = seen[key]
            return out(origin, row, f"same address as an earlier row ({first.origin}: {first.source_name or first.url})")
        src = ChosenSource(url=feed, list=which, source_name=name, feed_type=ftype, origin=origin)
        seen[key] = src
        chosen.append(src)

    for row in seed_rows:
        consider(SEED_LIST, row)
    ordered = sorted(
        (r for r in finder_rows),
        key=lambda r: address_key(web_address(r.get("feed_url")) or "") if isinstance(r, dict) and web_address(r.get("feed_url")) else "",
    )
    for row in ordered:
        consider(FINDER, row)
    return chosen, left


# ------------------------------------------------------------------ the city file (edited as text)

_HEADER = re.compile(r"^\s*\[\[?[\w.\-\" ]+\]\]?\s*(#.*)?$")


def _value_end(lines: list[str], i: int) -> int:
    """Index of the last line of the value that starts on line `i` (`key = value`). Arrays may span lines."""
    depth = 0
    quote = ""
    started = False
    j = i
    while j < len(lines):
        line = lines[j]
        k = line.index("=") + 1 if j == i else 0
        while k < len(line):
            c = line[k]
            if quote:
                if quote == '"' and c == "\\":
                    k += 1
                elif c == quote:
                    quote = ""
            elif c in "\"'":
                quote = c
            elif c == "#":
                break
            elif c == "[":
                depth += 1
                started = True
            elif c == "]":
                depth -= 1
            k += 1
        if depth <= 0 or not started:
            return j
        j += 1
    return len(lines) - 1


def _table(lines: list[str], source_id: str) -> tuple[int, int, int]:
    """(first line of the table, line of its `id`, line after its last line) for a `[[sources]]` table."""
    pattern = re.compile(rf'^\s*id\s*=\s*"{re.escape(source_id)}"\s*(#.*)?$')
    idx = next((i for i, l in enumerate(lines) if pattern.match(l)), None)
    if idx is None:
        raise ValueError(f"the city file has no [[sources]] table with id {source_id!r}")
    start = idx
    while start >= 0 and not _HEADER.match(lines[start]):
        start -= 1
    if start < 0 or lines[start].strip().split("#")[0].strip() != "[[sources]]":
        raise ValueError(f"the table of {source_id!r} does not start with [[sources]]")
    end = idx + 1
    while end < len(lines):
        if _HEADER.match(lines[end]):
            break
        if re.match(r"^\s*\w+\s*=", lines[end]):
            end = _value_end(lines, end)
        end += 1
    return start, idx, end


def _set_source(lines: list[str], source_id: str, urls: list[str]) -> list[str]:
    """`urls` set and `enabled = false` written in one source's table; nothing else in the file changes."""
    start, idx, end = _table(lines, source_id)
    body = lines[start:end]

    def find(key: str) -> tuple[int, int] | None:
        i = 0
        while i < len(body):
            if re.match(rf"^\s*{key}\s*=", body[i]):
                return i, _value_end(body, i)
            if re.match(r"^\s*\w+\s*=", body[i]):
                i = _value_end(body, i)
            i += 1
        return None

    found = find("urls")
    if found is None:
        raise ValueError(f"the table of {source_id!r} has no urls key")
    a, b = found
    new_urls = ["urls = []"] if not urls else ["urls = ["] + [f"  {json.dumps(u)}," for u in urls] + ["]"]
    body[a:b + 1] = new_urls

    en = find("enabled")
    if en is not None:
        m = re.match(r"^(\s*enabled\s*=\s*)([^#]*?)(\s*(?:#.*)?)$", body[en[0]])
        body[en[0]] = f"{m.group(1)}false{m.group(3)}" if m else "enabled = false"
    else:
        cad = find("cadence")
        at = (cad[1] + 1) if cad else (idx - start + 1)
        body.insert(at, "enabled = false")
    return lines[:start] + body + lines[end:]


def render_city_file(text: str, ical_urls: list[str], rss_urls: list[str]) -> str:
    """The city file text with the `urls` and `enabled = false` of `ical:venues` and `rss:organisers` set.

    Comments, other sources and the order of keys stay as they were. The `jsonld:seeds` source is not touched
    (it keeps its own `enabled` and its own seed file). Raises ValueError when a table is missing."""
    lines = text.split("\n")
    lines = _set_source(lines, ICAL_SOURCE, list(ical_urls))
    lines = _set_source(lines, RSS_SOURCE, list(rss_urls))
    return "\n".join(lines)


# ------------------------------------------------------------------ the markup seed file

def render_markup_seeds(text: str, urls: list[str]) -> str:
    """The markup seed file with the generated block set. Every line outside the block is kept as it is.

    The block runs from `# seedapply:begin (generated, do not edit by hand)` to `# seedapply:end`. First run: the
    block is added at the end. A URL that is already a hand-kept line outside the block is not repeated in it."""
    lines = text.split("\n")
    begins = [i for i, l in enumerate(lines) if l.strip() == BEGIN_MARK]
    ends = [i for i, l in enumerate(lines) if l.strip() == END_MARK]
    if (begins or ends) and not (len(begins) == 1 and len(ends) == 1 and begins[0] < ends[0]):
        raise ValueError("the markup seed file has a broken seedapply block (one begin line and one end line are needed)")
    if begins:
        outside = lines[:begins[0]] + lines[ends[0] + 1:]
    else:
        outside = lines
    hand = set()
    for l in outside:
        line = l.split("#", 1)[0].strip()
        if line:
            hand.add(address_key(line))
    block = [BEGIN_MARK] + [u for u in urls if address_key(u) not in hand] + [END_MARK]
    if begins:
        return "\n".join(lines[:begins[0]] + block + lines[ends[0] + 1:])
    base = text if (not text or text.endswith("\n")) else text + "\n"
    return base + "\n".join(block) + "\n"


# ------------------------------------------------------------------ applying

@dataclass
class ApplyReport:
    ical: int = 0
    rss: int = 0
    markup: int = 0
    seed_rows: int = 0
    finder_rows: int = 0
    no_feed_address: int = 0
    chosen: list[ChosenSource] = field(default_factory=list)
    left_out: list[LeftOut] = field(default_factory=list)
    changed: bool = False
    changed_files: list[str] = field(default_factory=list)
    written: bool = False

    def counts(self) -> dict[str, Any]:
        reasons: dict[str, int] = {}
        for l in self.left_out:
            key = l.reason.split(" (")[0].split(":")[0]
            reasons[key] = reasons.get(key, 0) + 1
        return {"ical:venues": self.ical, "rss:organisers": self.rss, "markup seeds": self.markup,
                "chosen": len(self.chosen), "left out": len(self.left_out), "seed rows": self.seed_rows,
                "finder rows": self.finder_rows, "no feed address (skipped)": self.no_feed_address,
                "left out by reason": dict(sorted(reasons.items()))}

    def lines(self) -> list[str]:
        c = self.counts()
        out = [
            f"chosen: {c['chosen']} (ical:venues {self.ical}, rss:organisers {self.rss}, markup seeds {self.markup})",
            f"left out: {c['left out']}; rows with no feed address, skipped: {self.no_feed_address}",
            f"input rows: {self.seed_rows} from the seed list, {self.finder_rows} from the finder",
        ]
        out += [f"  left out {k}: {v}" for k, v in c["left out by reason"].items()]
        out += [f"- {l.origin}: {l.source_name or l.feed_url}: {l.reason}" for l in self.left_out]
        if self.written:
            out.append("written: " + (", ".join(self.changed_files) if self.changed else "nothing changed (same as before)"))
        else:
            out.append("dry run: " + ("these files would change: " + ", ".join(self.changed_files) if self.changed else "nothing would change")
                       + " (add --write to write them)")
        out.append("no source was turned on: ical:venues and rss:organisers are enabled = false")
        return out

    def as_dict(self) -> dict[str, Any]:
        return {**self.counts(), "changed": self.changed, "changed_files": self.changed_files, "written": self.written,
                "sources": [s.as_dict() for s in self.chosen], "left_out": [l.as_dict() for l in self.left_out]}


def _city_path(city_dir: Path, city: str) -> Path:
    return city_dir / "cities" / f"{city}.toml"


def markup_path(city_dir: Path, city: str) -> Path:
    return city_dir / "seeds" / f"{city}-jsonld-proposed.txt"


def _strip_named(data: dict[str, Any]) -> dict[str, Any]:
    """A parsed city file with the keys this module may change taken out, to prove nothing else changed."""
    out = json.loads(json.dumps(data))
    for s in out.get("sources", []):
        if s.get("id") in FEED_SOURCES:
            s.pop("urls", None)
            s.pop("enabled", None)
    return out


def _check_city_text(old: str, new: str, ical: list[str], rss: list[str]) -> None:
    """Raise unless `new` parses, differs from `old` only in the named keys, and holds the chosen urls."""
    before, after = tomllib.loads(old), tomllib.loads(new)
    if _strip_named(before) != _strip_named(after):
        raise ValueError("the new city file changes more than the named keys")
    got = {s["id"]: s for s in after.get("sources", [])}
    for sid, urls in ((ICAL_SOURCE, ical), (RSS_SOURCE, rss)):
        s = got.get(sid)
        if s is None or s.get("urls") != urls or s.get("enabled") is not False:
            raise ValueError(f"the new city file does not carry the chosen urls for {sid}")


def apply_seeds(
    seed_csv: Path | str,
    proposal: Path | str | None,
    city_dir: Path | str,
    optout_path: Path | str | None,
    write: bool = False,
    city: str = "nairobi",
) -> ApplyReport:
    """Read the inputs, choose the sources and (with `write=True`) write the lists. `city_dir` is the service's
    config folder: it holds `cities/<city>.toml` and `seeds/`.

    With `write=False` nothing is written. With `write=True` both new texts are built first, written to
    temporary files in the same folders, checked (`tomllib` and `load_city` for the city file) and only then
    put in place. If anything fails no file is changed. A second run on the same input changes no byte."""
    city_dir = Path(city_dir)
    city_file, seeds_file = _city_path(city_dir, city), markup_path(city_dir, city)
    skipped: list[dict[str, str]] = []
    seed_rows = load_seed_rows(seed_csv, skipped)
    finder_rows = load_finder_rows(proposal)
    optout = OptOutList.load(optout_path)
    old_city = city_file.read_text(encoding="utf-8")
    held = load_city(city, city_dir).held_hosts()
    chosen, left = choose_sources(seed_rows, finder_rows, optout, held)

    ical = [s.url for s in chosen if s.list == "ical"]
    rss = [s.url for s in chosen if s.list == "rss"]
    markup = [s.url for s in chosen if s.list == "markup"]
    new_city = render_city_file(old_city, ical, rss)
    _check_city_text(old_city, new_city, ical, rss)
    seeds_exists = seeds_file.exists()
    old_seeds = seeds_file.read_text(encoding="utf-8") if seeds_exists else "\n".join(MARKUP_HEADER) + "\n"
    new_seeds = render_markup_seeds(old_seeds, markup)

    changes: list[tuple[Path, str]] = []
    if new_city != old_city:
        changes.append((city_file, new_city))
    if new_seeds != old_seeds or not seeds_exists:
        changes.append((seeds_file, new_seeds))
    report = ApplyReport(
        ical=len(ical), rss=len(rss), markup=len(markup),
        seed_rows=len(seed_rows) + len(skipped), finder_rows=len(finder_rows), no_feed_address=len(skipped),
        chosen=chosen, left_out=left, changed=bool(changes), changed_files=[p.name for p, _ in changes], written=write,
    )
    if write and changes:
        _put_in_place(changes, city, city_dir, ical, rss)
    return report


def _put_in_place(changes: list[tuple[Path, str]], city: str, city_dir: Path, ical: list[str], rss: list[str]) -> None:
    """Write each new text to a temporary file beside its target, check them, then replace the real files.
    If the check or a replace fails, every file is left (or put back) as it was."""
    temps: list[tuple[Path, Path]] = []
    done: list[tuple[Path, bytes | None]] = []
    try:
        for target, text in changes:
            target.parent.mkdir(parents=True, exist_ok=True)
            fd, name = tempfile.mkstemp(prefix=f".{target.stem}.", suffix=target.suffix, dir=target.parent)
            with os.fdopen(fd, "w", encoding="utf-8", newline="") as fh:
                fh.write(text)
            temps.append((Path(name), target))
        for tmp, target in temps:
            if target.suffix == ".toml":
                tomllib.loads(tmp.read_text(encoding="utf-8"))
                load_city(tmp.stem, tmp.parent.parent)  # the new city file loads (and names no site we never read)
        for tmp, target in temps:
            before = target.read_bytes() if target.exists() else None
            os.replace(tmp, target)
            done.append((target, before))
    except BaseException:
        for target, before in reversed(done):
            if before is None:
                target.unlink(missing_ok=True)
            else:
                target.write_bytes(before)
        raise
    finally:
        for tmp, _ in temps:
            tmp.unlink(missing_ok=True)


# ------------------------------------------------------------------ the command line

def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m discovery.seedapply", description=(
        "Turn the feed seed list and the finder's approved rows into the city's feed and markup lists. "
        "A dry run unless --write is given. It never turns a source on."))
    ap.add_argument("--seed-list", required=True, help="the hand-found seed list (ops/sources/event-feeds.csv)")
    ap.add_argument("--proposal", default=None, help="a finder proposal file (optional; a missing file means no finder rows)")
    ap.add_argument("--city", default="nairobi")
    ap.add_argument("--config-dir", default=str(CONFIG_DIR), help="the folder with cities/ and seeds/")
    ap.add_argument("--optout", default=None, help="the opt-out list (default: <config-dir>/optout.json)")
    ap.add_argument("--write", action="store_true", help="write the lists (default: dry run, print the report)")
    ap.add_argument("--json", action="store_true", help="print the report as JSON")
    args = ap.parse_args(argv)
    config_dir = Path(args.config_dir)
    try:
        report = apply_seeds(args.seed_list, args.proposal, config_dir, args.optout or config_dir / "optout.json",
                             write=args.write, city=args.city)
    except (OSError, ValueError, KeyError) as e:
        print(f"seedapply: nothing changed: {type(e).__name__}: {e}")
        return 2
    print(json.dumps(report.as_dict(), indent=2, ensure_ascii=False) if args.json else "\n".join(report.lines()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
