"""python3 -m unittest discover -s brand/social/tests"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import check  # noqa: E402

PACK = check.load("brand/pack.json")


class HonestWords(unittest.TestCase):
    def test_refuses(self):
        for text in [
            "Last chance to vote", "Tilly finds the place", "We’ll have it booked for you", "Wine and dinner on Friday",
            "Every place in Nairobi", "It's on! Let's go!", "See plansy.com", "Call 0712 345 678", "Join the waiting list",
            "Pay with Plansy", "Usikose tukio hili", "Your crew streak is 3 weeks", "The BEST night out? The best.",
        ]:
            self.assertTrue(check.honest(text, PACK), text)

    def test_allows(self):
        for text in ["Everyone's in.", "It's on.", "Delivery of the message is up to you", "Split KSh 12,600 by six", "Hakuna ku-download, gusa link tu."]:
            self.assertEqual(check.honest(text, PACK), [], text)


class Calendar(unittest.TestCase):
    def test_reads_captions(self):
        text = "### P1. Carousel\n\n**Caption:**\n> Leo? Vote. ☐ language check\n\n### P2. Picture\n**Caption:**\n> Two.\n"
        self.assertEqual(check.calendar_captions(text), {"P1": "Leo? Vote.", "P2": "Two."})


if __name__ == "__main__":
    unittest.main()
