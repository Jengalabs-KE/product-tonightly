"""The plug-in interface every vendor format implements."""

from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, ClassVar

from ..model import VendorPlace, VendorReviews


class RecordError(ValueError):
    """A record that cannot be used. The message names the problem, never the record's content."""


class Plugin(ABC):
    #: The name used on the command line (`--format`).
    name: ClassVar[str]
    #: "places" files create and update places; "reviews" files only replace excerpts.
    kind: ClassVar[str]
    #: Default source key in `sources` (one source per vendor, so each can be purged alone).
    source_key: ClassVar[str]
    source_name: ClassVar[str]
    source_url: ClassVar[str]
    #: Shown next to the vendor's rating; the data plan's label.
    attribution: ClassVar[str] = "Google rating via third-party data"

    @abstractmethod
    def parse(self, record: dict[str, Any]) -> VendorPlace | VendorReviews | None:
        """Maps one record. Returns None to skip it quietly; raises RecordError if it is broken."""
