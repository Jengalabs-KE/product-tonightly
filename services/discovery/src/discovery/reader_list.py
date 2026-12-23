"""The sites Tilly's page reader never asks for anything, made from this service's own lists.

This service decides which sites are refused or held (sites.py, fetch.py, the city configs). The page
reader in services/agents (src/live/page-reader.ts) reads pages when a person asks, so it must keep off
the same sites. It is another language and another image, so it gets a file made from the lists here:

    PYTHONPATH=src python -m discovery.reader_list      # writes services/agents/src/live/never-read-sites.ts

Run it after any change to those lists. tests/test_reader_list.py fails when the file is out of step.

Every site in sites.py is on it, the ones with a parser too. When a ticket site's nightly read is switched
on here, it stays closed to Tilly: a yes to a nightly read is not a yes to a read each time a person asks.
"""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path

from .config import CONFIG_DIR, PACKAGE_ROOT, load_city
from .fetch import API_HOSTS, SOCIAL_HOSTS
from .sites import LUMA_HOSTS, SITES

TARGET = PACKAGE_ROOT.parent / "agents" / "src" / "live" / "never-read-sites.ts"

HEAD = """\
/**
 * Sites the page reader never asks for anything. MADE BY services/discovery (`python -m discovery.reader_list`):
 * do not edit. Change discovery's own lists and run that again; its tests fail when this file differs.
 *
 * An entry covers its sub-domains. "name.*" is that name on any country domain; "host/path" is that path only.
 */
export const NEVER_READ_SITES: readonly string[] = [
"""


def groups() -> Iterator[tuple[str, tuple[str, ...]]]:
    """(why the hosts are here, the hosts), in the order they are written."""
    for site in SITES.values():
        yield f"{site.name}: {'held until a yes' if site.parser else 'never read'}", site.hosts
    yield "luma: its pages are never read", LUMA_HOSTS
    yield "social platforms: official API only", SOCIAL_HOSTS
    yield "official API hosts: never a page", API_HOSTS
    for path in sorted((CONFIG_DIR / "cities").glob("*.toml")):
        yield f"{path.stem}: held in the city config or its venue list", tuple(sorted(load_city(path.stem).held_hosts()))


def render() -> str:
    seen: set[str] = set()
    out = [HEAD]
    for why, hosts in groups():
        new = [h for h in hosts if h not in seen]
        if new:
            seen.update(new)
            out.append(f"  // {why}\n" + "".join(f"  '{h}',\n" for h in new))
    return "".join(out) + "];\n"


def main(target: Path = TARGET) -> None:
    target.write_text(render(), encoding="utf-8")
    print(f"wrote {target}")


if __name__ == "__main__":
    main()
