"""An opt-out given as a link, written a little differently from the link we hold. Made-up names only."""

import pytest

from tonightly_vendor.importer import _opted_out
from tonightly_vendor.model import VendorPlace

HELD = "https://www.instagram.com/testrooftop"
SAME = [
    "https://www.instagram.com/testrooftop/",
    "https://instagram.com/testrooftop",
    "http://www.instagram.com/testrooftop",
    "https://WWW.Instagram.COM/testrooftop",
    "https://www.instagram.com/testrooftop?igsh=abc",
]
OTHER = [
    "https://www.instagram.com/testroof",
    "https://www.instagram.com/testrooftopbar",
    "https://www.instagram.com/othervenue",
]


def place(**kw) -> dict:
    return {"id": "00000000-0000-4000-8000-000000000001", "name": "Test Rooftop", **kw}


@pytest.mark.parametrize("pattern", SAME)
@pytest.mark.parametrize("held", [HELD, "@testrooftop"])
def test_every_form_of_the_link_is_opted_out(pattern, held):
    assert _opted_out(None, place(instagram=held), [(pattern.lower(), "url")])


@pytest.mark.parametrize("pattern", OTHER)
def test_another_account_is_left_alone(pattern):
    assert not _opted_out(None, place(instagram=HELD), [(pattern, "url")])


@pytest.mark.parametrize(
    "pattern, scope, stopped",
    [
        ("http://www.test-rooftop.example/", "domain", True),
        ("https://test-rooftop.example/nairobi/", "url", True),
        ("https://test-rooftop.example/mombasa", "url", False),
        ("https://test-rooftop.example/nai", "url", False),
    ],
)
def test_the_vendors_website(pattern, scope, stopped):
    p = VendorPlace("v1", "Test Rooftop", -1.2, 36.8, "drinks", website="https://test-rooftop.example/nairobi")
    assert _opted_out(p, None, [(pattern, scope)]) is stopped
