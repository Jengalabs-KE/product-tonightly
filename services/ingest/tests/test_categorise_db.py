"""The sorting job against the local database, inside a transaction that is rolled back. Skips itself
when DATABASE_URL is not set (the db_conn fixture). Made-up places only."""

from __future__ import annotations

import json

from tonightly_ingest.areas import AREAS
from tonightly_ingest.categorise import AnswerCache, PgStore, run

NAIROBI = AREAS["nairobi"]
POINT = "extensions.st_setsrid(extensions.st_makepoint(36.80, -1.26), 4326)::extensions.geography"


class NoCommitStore(PgStore):
    def commit(self) -> None:  # the fixture rolls everything back
        pass


class FakeModel:
    def __init__(self):
        self.prompts = []

    def complete(self, messages):
        self.prompts.append(messages)
        places = json.loads(messages[-1]["content"])["places"]
        return json.dumps({"answers": [{"id": p["id"], "kind": "lounge", "confidence": 0.9} for p in places]})


def add_place(cur, key: str, name: str, category: str, sub: str | None, phone: str | None = None) -> str:
    cur.execute(
        f"INSERT INTO public.places (name, category, subcategory, location, phone, source_ids, listing_status) "
        f"VALUES (%s, %s, %s, {POINT}, %s, jsonb_build_object('overture', %s::text), 'live') RETURNING id::text",
        (name, category, sub, phone, f"ps203-db-{key}"),
    )
    return cur.fetchone()[0]


def kind_row(cur, pid: str):
    cur.execute("SELECT state, kind, method FROM public.place_kinds WHERE place_id = %s", (pid,))
    return cur.fetchone()


def category(cur, pid: str) -> str:
    cur.execute("SELECT category FROM public.places WHERE id = %s", (pid,))
    return cur.fetchone()[0]


def test_the_job_sorts_new_places_and_leaves_unclear_ones_pending_without_a_model(db_conn, tmp_path):
    with db_conn.cursor() as cur:
        office = add_place(cur, "1", "Test Office Hub", "business", "coworking_space")
        bar = add_place(cur, "2", "Test Bar", "drinks", "cocktail_bar")
        unknown = add_place(cur, "3", "Test Mystery Spot", "other", None, phone="+254700000000")
    rep = run(NoCommitStore(db_conn), None, AnswerCache(tmp_path / "a.json"), bbox=NAIROBI, limit=100000)
    with db_conn.cursor() as cur:
        assert kind_row(cur, office) == ("sorted", "everyday", "mapped")
        assert category(cur, office) == "other"
        assert kind_row(cur, bar) == ("sorted", "bar", "mapped")
        assert kind_row(cur, unknown) is None  # still pending
    assert rep.counts["left_pending"] >= 1


def test_the_job_asks_the_model_only_for_unclear_places_and_records_its_answer(db_conn, tmp_path):
    with db_conn.cursor() as cur:
        add_place(cur, "4", "Test Grill House", "food", "restaurant")
        unknown = add_place(cur, "5", "Test Mystery Lounge", "other", None, phone="+254700000001")
    model = FakeModel()
    run(NoCommitStore(db_conn), model, AnswerCache(tmp_path / "a.json"), bbox=NAIROBI, limit=100000)
    sent = json.dumps(model.prompts)
    assert "Test Mystery Lounge" in sent and "Test Grill House" not in sent and "+254700000001" not in sent
    with db_conn.cursor() as cur:
        assert kind_row(cur, unknown) == ("sorted", "lounge", "model")
        assert category(cur, unknown) == "nightlife"
