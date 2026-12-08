"""One import run against the in-memory store (plan/20 sections 4.1 to 4.3, C4, C6, S12)."""

from __future__ import annotations

import json
from dataclasses import replace

import pytest
from conftest import FakeStore, deliver, own_source, place_rec

from tonightly_own import delivery as dlv
from tonightly_own import formats, importer
from tonightly_own.shared import match
from tonightly_own.store import Blocks


def _category(rec: dict) -> str:
    return formats.get("own-places-v1").read(rec).category


def test_dry_run_rolls_back(tmp_path):
    store = FakeStore()
    before = store.stored_text()
    rep = importer.run(store, deliver(tmp_path, [place_rec(1), place_rec(2)]), dry_run=True)
    assert rep.dry_run and rep.state == "done"
    assert rep.counts["new_held_for_a_person"] == 2
    assert store.stored_text() == before
    assert len(store.run_logs) == 1
    assert store.run_logs[0]["dry_run"] is True
    assert (tmp_path / "delivery-1").is_dir()


def test_error_midway_keeps_nothing_in_memory(tmp_path):
    store = FakeStore(own_source(onboarded=True))
    store.fail_after = 3
    before = store.stored_text()
    with pytest.raises(RuntimeError):
        importer.run(store, deliver(tmp_path, [place_rec(1), place_rec(2)]))
    assert store.stored_text() == before
    assert store.run_logs[0]["state"] == "failed"


def test_match_09_merges_06_holds_below_new(tmp_path):
    store = FakeStore(own_source(onboarded=True))
    r1, r2, r3 = place_rec(1), place_rec(2), place_rec(3)
    cat = _category(r1)
    a = store.add_place("Made-up Place 1")
    b = store.add_place("Made-up Place 2 Annex")
    c = store.add_place("Totally Different Spot")
    store.state["cands"] = {
        r1["external_id"]: [match.Candidate(a, "Made-up Place 1", cat, 10.0, same_website=True)],
        r2["external_id"]: [match.Candidate(b, "Made-up Place 2 Annex", cat, 30.0)],
        r3["external_id"]: [match.Candidate(c, "Totally Different Spot", "nightlife", 90.0)],
    }
    rep = importer.run(store, deliver(tmp_path, [r1, r2, r3]))
    assert rep.counts["matched_auto"] == 1
    assert rep.counts["queued_for_a_person"] == 1
    assert rep.counts["new_places"] == 1
    assert {v["place_id"] for v in store.state["values"]} >= {a}
    assert b not in {v["place_id"] for v in store.state["values"]}
    assert [q["reason"] for q in store.state["queue"]] == ["mid_confidence"]


def test_new_place_queued_until_onboarded(tmp_path):
    store = FakeStore(own_source(onboarded=False))
    rep = importer.run(store, deliver(tmp_path / "a", [place_rec(1)]))
    assert rep.counts["new_held_for_a_person"] == 1
    assert rep.counts["new_places"] == 0
    assert store.state["queue"] == [{"external_id": "plc-0001-example", "signal": "new", "reason": "new_source"}]
    assert store.state["values"] == []
    store.sources["own.web.example"] = own_source(onboarded=True)
    rep = importer.run(store, deliver(tmp_path / "b", [place_rec(1)]))
    assert rep.counts["new_places"] == 1


def test_rating_jump_held_old_value_kept(tmp_path):
    store = FakeStore()
    pid = store.add_place("Made-up Place 1")
    store.state["cands"] = {
        "plc-0001-example": [match.Candidate(pid, "Made-up Place 1", None, 5.0, same_vendor_id=True)]
    }
    store.state["ratings"][pid] = (4.5, 200)
    rep = importer.run(store, deliver(tmp_path, [place_rec(1, rating=3.5, rating_count=210)]))
    assert rep.counts["ratings_held"] == 1
    assert store.state["ratings"][pid] == (4.5, 200)
    assert store.state["holds"][0]["reasons"] == ["rating_jump"]


def test_closed_status_makes_venue_change(tmp_path):
    store = FakeStore()
    pid = store.add_place("Made-up Place 1", status="open")
    store.state["cands"] = {
        "plc-0001-example": [match.Candidate(pid, "Made-up Place 1", None, 5.0, same_vendor_id=True)]
    }
    rep = importer.run(store, deliver(tmp_path, [place_rec(1, status="closed_permanently")]))
    assert rep.counts["closure_flags"] == 1
    assert {"external_id": "plc-0001-example", "signal": "closure", "reason": "closed_permanently"} in store.state[
        "queue"
    ]
    # The closure goes to a person; our status value is not written by the file.
    assert not [v for v in store.state["values"] if v["field"] == "status"]


def test_optout_and_removed_skipped(tmp_path):
    store = FakeStore(own_source(onboarded=True))
    removed = store.add_place("Made-up Place 2", listing="removed")
    blocked = store.add_place("Made-up Place 3")
    store.state["optouts"] = [("place-1.example", "domain")]
    store.state["blocks"] = Blocks(external_ids=frozenset({"plc-0004-example"}), place_ids=frozenset({blocked}))
    store.state["cands"] = {
        "plc-0002-example": [match.Candidate(removed, "Made-up Place 2", None, 5.0, same_vendor_id=True)],
        "plc-0003-example": [match.Candidate(blocked, "Made-up Place 3", None, 5.0, same_vendor_id=True)],
    }
    rep = importer.run(store, deliver(tmp_path, [place_rec(n) for n in (1, 2, 3, 4)]))
    assert rep.counts["skipped_opted_out"] == 1
    assert rep.counts["skipped_taken_down"] == 1
    assert rep.counts["skipped_blocked"] == 2
    assert store.state["values"] == []
    assert rep.counts["new_places"] == 0


def test_google_key_refuses_google_maps_source(tmp_path):
    src = own_source(key="own.google_maps.example", platform="google_maps")
    store = FakeStore(src)
    folder = deliver(tmp_path, [place_rec(1)], key="own.google_maps.example", platform="google_maps")
    with pytest.raises(dlv.Refused) as e:
        importer.run(store, folder, env={"GOOGLE_PLACES_API_KEY": "made-up-key"})
    assert e.value.code == "google_key"
    assert store.state["values"] == [] and store.state["queue"] == []
    # Without the key the same file goes through.
    rep = importer.run(store, folder, env={}, delete_after=False)
    assert rep.state == "done"
    # A web source is not affected by the key.
    web = FakeStore()
    rep = importer.run(web, deliver(tmp_path / "w", [place_rec(1)]), env={"GOOGLE_PLACES_API_KEY": "made-up-key"})
    assert rep.state == "done"


def test_run_log_counts_and_hashes_only(tmp_path):
    store = FakeStore()
    recs = [place_rec(1, name="Made-up Secret Garden", address="9 Hidden Lane"), place_rec(2), "not json"]
    recs += [place_rec(n) for n in range(3, 21)]
    folder = deliver(tmp_path, recs)
    sha = dlv.read(folder).sha256
    importer.run(store, folder, delete_after=False)
    row = store.run_logs[0]
    assert row["sha256"] == sha
    text = json.dumps(row, default=str)
    for content in ("Secret Garden", "Hidden Lane", "place-1.example", "plc-0001-example", "-1.26"):
        assert content not in text
    assert all(isinstance(v, int) for v in row["counts"].values())
    assert row["errors"] == ["record 3: not JSON"]


def test_inbox_folder_deleted_after_import(tmp_path):
    store = FakeStore()
    inbox = tmp_path / "inbox"
    done = deliver(inbox, [place_rec(1)], name="d1")
    rep = importer.run(store, done)
    assert rep.counts["inbox_folder_deleted"] == 1
    assert not done.exists()
    # A dry run, a refused file and a folder outside an inbox are never deleted.
    dry = deliver(inbox, [place_rec(1)], name="d2")
    importer.run(store, dry, dry_run=True)
    assert dry.exists()
    refused = deliver(inbox, [place_rec(1)], name="d3", sha="0" * 64)
    with pytest.raises(dlv.Refused):
        importer.run(store, refused)
    assert refused.exists()
    outside = deliver(tmp_path / "elsewhere", [place_rec(1)], name="d4")
    importer.run(store, outside)
    assert outside.exists()


def test_paused_or_market_off_source_refuses_import_but_allows_dry_run(tmp_path):
    for src in (own_source(paused=True), own_source(market_switches={}), own_source(market_switches={"KE": False})):
        store = FakeStore(src)
        folder = deliver(tmp_path / src.id / str(len(src.market_switches)) / str(src.paused), [place_rec(1)])
        with pytest.raises(dlv.Refused):
            importer.run(store, folder)
        rep = importer.run(store, folder, dry_run=True)
        assert rep.state == "done"
        if src.paused:  # counted, though a paused source may not be written
            assert rep.counts["new_held_for_a_person"] == 1
        assert store.stored_text() == FakeStore(src).stored_text()
    purged = FakeStore(replace(own_source(), purged=True))
    with pytest.raises(dlv.Refused) as e:
        importer.run(purged, deliver(tmp_path / "p", [place_rec(1)]), dry_run=True)
    assert e.value.code == "purged"


def _trend_run(tmp_path, *rows):
    src = own_source(key="own.instagram.example", platform="instagram", kinds=("trends",))
    store = FakeStore(src)
    pid = store.add_place()
    store.state["known"][("place", "plc-0001-example")] = pid
    recs = [
        {
            "item_kind": "place",
            "item_external_id": "plc-0001-example",
            "family": "instagram",
            "channel": "mention",
            "day": "2026-12-06",
            **r,
        }
        for r in rows
    ]
    folder = deliver(tmp_path, recs, kind="trends", key=src.key, platform="instagram")
    rep = importer.run(store, folder, delete_after=False)
    return rep, store


def test_own_trend_row_earns_talked_about(tmp_path):
    rep, store = _trend_run(tmp_path, {"voices": 14, "mentions": 17, "self_posts": 2, "paid_posts": 3})
    rows = store.state["trends"]
    assert len(rows) == 1
    assert rows[0]["mentions"] == 12
    assert rows[0]["voices"] == min(14, 12)
    assert rows[0]["is_self"] is False and rows[0]["is_paid"] is False
    assert rep.counts["self_posts_not_counted"] == 2
    assert rep.counts["paid_posts_not_counted"] == 3


def test_own_trend_all_self_row_skipped_and_voices_capped(tmp_path):
    rep, store = _trend_run(
        tmp_path,
        {"day": "2026-12-01", "voices": 4, "mentions": 4, "self_posts": 4},
        {"day": "2026-12-02", "voices": 6, "mentions": 6, "self_posts": 1, "paid_posts": 5},
        {"day": "2026-12-03", "voices": 9, "mentions": 10, "self_posts": 1},
        {"day": "2026-12-04", "voices": 2, "mentions": 3, "channel": "own_post"},
    )
    assert rep.counts["skipped_no_organic_mentions"] == 3
    assert [(r["mentions"], r["voices"]) for r in store.state["trends"]] == [(9, 9)]


def test_own_trend_cap_applies_after_self_and_paid_are_off(tmp_path):
    rep, store = _trend_run(
        tmp_path,
        {"day": "2026-12-01", "voices": 5, "mentions": 30, "self_posts": 10, "paid_posts": 5},
        {"day": "2026-12-02", "voices": 2, "mentions": 20, "self_posts": 10, "paid_posts": 4},
        {"day": "2026-12-03", "voices": 2, "mentions": 40, "self_posts": 1},
        {"day": "2026-12-04", "voices": 7, "mentions": 9, "self_posts": 9},
    )
    got = {r["day"]: (r["mentions"], r["voices"]) for r in store.state["trends"]}
    assert got == {"2026-12-01": (15, 5), "2026-12-02": (6, 2), "2026-12-03": (6, 2)}
    assert rep.counts["skipped_no_organic_mentions"] == 1


def test_dry_run_on_paused_source_decides_and_counts_without_writing(tmp_path):
    store = FakeStore(own_source(paused=True, onboarded=True))
    store.state["cands"] = {}
    rep = importer.run(store, deliver(tmp_path, [place_rec(1), place_rec(2)]), dry_run=True)
    assert rep.state == "done" and rep.dry_run
    assert rep.counts["new_places"] == 2
    assert rep.counts["field_values_written"] > 0
    assert store.state["values"] == [] and store.state["links"] == []
    assert store.state["writes"] == 0
    assert store.run_logs[0]["state"] == "done"
    # the same file as a real import is refused before any write
    with pytest.raises(dlv.Refused):
        importer.run(store, deliver(tmp_path / "real", [place_rec(1)]))
