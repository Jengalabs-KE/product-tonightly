"""B46 buzz in the warehouse (docs/product/19): fact_buzz_daily from landing files, and a source purge, without a database."""

from datetime import UTC, datetime, timedelta

import duckdb
import pytest

from tonightly_warehouse import privacy
from tonightly_warehouse.lake import Lake
from tonightly_warehouse.models import MODELS
from tonightly_warehouse.specs import BY_NAME
from tonightly_warehouse.tombstones import Ledger

T0 = datetime(2027, 2, 5, 16, tzinfo=UTC)
PLACE = "00000000-0000-4000-8000-0000000000c1"
EVENT = "00000000-0000-4000-8000-0000000000e1"
IG = "00000000-0000-4000-8000-0000000000d1"
TIX = "00000000-0000-4000-8000-0000000000d2"

# id, kind, item_id, place_id, event_id, source_id, family, channel, day, voices, mentions, engagement,
# ticket_signal, is_self, is_paid, suspect, observed_at
ROWS = [
    (1, "place", PLACE, PLACE, None, IG, "instagram", "mention", "2027-02-04", 1, 2, 0, None, False, False, False),
    (2, "place", PLACE, PLACE, None, IG, "instagram", "mention", "2027-02-04", 1, 1, 0, None, False, False, False),
    (3, "place", PLACE, PLACE, None, IG, "instagram", "mention", "2027-02-04", 1, 1, 0, None, True, False, False),
    (4, "place", PLACE, PLACE, None, IG, "instagram", "mention", "2027-02-04", 1, 1, 0, None, False, True, False),
    (5, "place", PLACE, PLACE, None, IG, "instagram", "mention", "2027-02-04", 1, 5, 0, None, False, False, True),
    (6, "place", PLACE, PLACE, None, IG, "instagram", "own_post", "2027-02-04", 1, 1, 340, None, True, False, False),
    (7, "event", EVENT, None, EVENT, TIX, "ticketing", "ticket_signal", "2027-02-05", 1, 0, 0, "few_left", False, False, False),
    (8, "event", EVENT, None, EVENT, TIX, "ticketing", "ticket_signal", "2027-02-05", 1, 0, 0, "tier_sold_out", False, False, False),
]


def _values() -> str:
    def lit(v):
        if v is None:
            return "null"
        if isinstance(v, bool):
            return "true" if v else "false"
        if isinstance(v, int):
            return str(v)
        return f"'{v}'"
    return ", ".join("(" + ", ".join(lit(v) for v in r) + ")" for r in ROWS)


@pytest.fixture
def setup(tmp_path):
    lake = Lake(tmp_path)
    con = duckdb.connect()
    con.execute("set timezone = 'UTC'")
    f = lake.landing_dir("buzz_observations") / "b1.parquet"
    con.execute(f"""copy (
        select id::bigint as id, kind, item_id::uuid as item_id, place_id::uuid as place_id, event_id::uuid as event_id,
               source_id::uuid as source_id, family, channel, day::date as day, voices, mentions, engagement, ticket_signal,
               is_self, is_paid, suspect, timestamptz '{(T0 - timedelta(hours=2)).isoformat()}' as observed_at,
               timestamptz '{(T0 - timedelta(hours=2)).isoformat()}' as _changed_at
        from (values {_values()}) t(id, kind, item_id, place_id, event_id, source_id, family, channel, day, voices, mentions,
                                    engagement, ticket_signal, is_self, is_paid, suspect)
    ) to '{f}' (format parquet)""")
    return lake, con


def _fact(lake, con):
    con.execute(f"create or replace view cur_buzz_observations as select * from read_parquet('{lake.landing_glob('buzz_observations')}')")
    model = next(m for m in MODELS if m.name == "fact_buzz_daily")
    con.execute(f"create or replace table fact_buzz_daily as {model.sql}")
    return model


def test_the_export_spec_is_purged_with_its_source():
    t = BY_NAME["buzz_observations"]
    assert (t.source, t.purged_with_source, t.place, t.event) == ("source_id", True, "place_id", "event_id")


def test_fact_counts_mentions_like_the_label(setup):
    lake, con = setup
    model = _fact(lake, con)
    rows = con.execute("""select channel, observations, voices, mentions, engagement, self_rows, paid_rows, suspect_rows, ticket_signals
                          from fact_buzz_daily order by channel""").fetchall()
    assert rows == [
        # Mentions leave out the self-post, the paid post and the suspect row; voices leave out only the suspect one.
        ("mention", 5, 4, 3, 0, 1, 1, 1, []),
        ("own_post", 1, 1, 0, 340, 1, 0, 0, []),
        ("ticket_signal", 2, 2, 0, 0, 0, 0, 0, ["few_left", "tier_sold_out"]),
    ]
    grain = ", ".join(model.grain)
    dupes = con.execute(f"select count(*) from (select {grain} from fact_buzz_daily group by all having count(*) > 1)").fetchone()[0]
    assert dupes == 0


def test_a_purged_source_leaves_the_lake_and_the_fact(setup):
    lake, con = setup
    led = Ledger(lake, con)
    con.execute("insert into ledger values ('purge', ?, null, ?, ?)", [IG, T0, T0])
    led.rewrite_landing(BY_NAME["buzz_observations"])
    _fact(lake, con)
    assert con.execute("select distinct source_id::varchar from fact_buzz_daily").fetchall() == [(TIX,)]


def test_the_landing_file_passes_the_privacy_scan(setup):
    lake, _ = setup
    assert privacy.scan(lake) == []
