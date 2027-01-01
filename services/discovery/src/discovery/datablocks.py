"""What a data block of a page is: the one place that says so. The reader (`adapters/jsonld.py`) takes its facts from
these blocks, and the marks of a page (`pages.py`) say by them whether the page is still the same. Both must see the same
blocks: a block that only the reader finds would keep an old price under a new date.
"""

from __future__ import annotations

from html.parser import HTMLParser


class _LdScripts(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.blocks: list[str] = []
        self._in = False
        self._buf: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag == "script" and any(k == "type" and (v or "").lower().startswith("application/ld+json") for k, v in attrs):
            self._in, self._buf = True, []

    def handle_endtag(self, tag):
        if tag == "script" and self._in:
            self.blocks.append("".join(self._buf))
            self._in = False

    def handle_data(self, data):
        if self._in:
            self._buf.append(data)


def data_blocks(html: str) -> list[str]:
    """The text of every JSON-LD block of a page, in order, however its tag is written."""
    p = _LdScripts()
    p.feed(html)
    return p.blocks
