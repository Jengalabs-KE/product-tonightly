"""Whole-file checks before any database work (plan/20 section 4.2, tests 8 and 9)."""

from __future__ import annotations

import pytest
from conftest import deliver, place_rec

from tonightly_own import delivery as dlv


def test_manifest_mismatch_fails_whole(tmp_path):
    recs = [place_rec(1), place_rec(2)]
    wrong_hash = deliver(tmp_path / "a", recs, sha="0" * 64)
    with pytest.raises(dlv.Refused) as e:
        dlv.read(wrong_hash)
    assert e.value.code == "hash"
    wrong_count = deliver(tmp_path / "b", recs, records_count=3)
    with pytest.raises(dlv.Refused) as e:
        dlv.read(wrong_count)
    assert e.value.code == "count"
    fine = deliver(tmp_path / "c", recs)
    assert len(dlv.read(fine).batch.places) == 2


def test_broken_share_fails_whole(tmp_path):
    good = [place_rec(n) for n in range(1, 20)]
    # 1 broken in 20 is 5%: kept, with the broken one counted by reason.
    ok = dlv.read(deliver(tmp_path / "a", [*good, "not json"]))
    assert len(ok.batch.places) == 19
    assert ok.skipped == {"not JSON": 1}
    # 2 broken in 20 is 10%: the whole file is refused.
    with pytest.raises(dlv.Refused) as e:
        dlv.read(deliver(tmp_path / "b", [*good[:18], "not json", place_rec(99, lat="far away")]))
    assert e.value.code == "broken_share"
