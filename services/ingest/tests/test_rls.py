"""Row level security on the people tables, run as signed-in users inside a rolled-back transaction.

These live with the ingest tests because they are the tests that already talk to the local database.
Schema v1 (B08) should move them next to its migrations.
"""

import uuid

import pytest

ALICE = str(uuid.uuid4())
BOB = str(uuid.uuid4())


def as_user(conn, user_id):
    conn.execute("RESET ROLE")
    claims = f'{{"sub":"{user_id}","role":"authenticated"}}'
    conn.execute("SELECT set_config('request.jwt.claims', %s, true)", (claims,))
    conn.execute("SET LOCAL ROLE authenticated")


@pytest.fixture()
def people(db_conn):
    """Two made-up users with profiles; Alice owns a crew Bob is not in."""
    with db_conn.cursor() as cur:
        for uid, handle in ((ALICE, "test_alice"), (BOB, "test_bob")):
            cur.execute("INSERT INTO auth.users (id) VALUES (%s)", (uid,))
            cur.execute(
                "INSERT INTO public.users (id, handle, display_name) VALUES (%s, %s, %s)", (uid, handle, handle)
            )
    as_user(db_conn, ALICE)
    with db_conn.cursor() as cur:
        cur.execute("INSERT INTO public.crews (name, created_by) VALUES ('Test crew', %s) RETURNING id", (ALICE,))
        crew_id = cur.fetchone()[0]
    return db_conn, crew_id


def test_creator_becomes_owner(people):
    conn, crew_id = people
    with conn.cursor() as cur:
        cur.execute("SELECT user_id::text, role FROM public.crew_members WHERE crew_id = %s", (crew_id,))
        assert cur.fetchall() == [(ALICE, "owner")]


def test_cannot_put_a_plan_in_someone_elses_crew(people):
    conn, crew_id = people
    as_user(conn, BOB)
    conn.execute("SAVEPOINT s")
    with pytest.raises(Exception, match="row-level security"):
        conn.execute("INSERT INTO public.plans (crew_id, created_by, title) VALUES (%s, %s, 'x')", (crew_id, BOB))
    conn.execute("ROLLBACK TO SAVEPOINT s")


def test_cannot_vote_on_a_pitch_you_cannot_see(people):
    conn, crew_id = people
    # Alice makes a plan in her crew and pitches a place.
    with conn.cursor() as cur:
        cur.execute("INSERT INTO public.plans (crew_id, created_by, title) VALUES (%s, %s, 'Friday') RETURNING id",
                    (crew_id, ALICE))
        plan_id = cur.fetchone()[0]
        conn.execute("RESET ROLE")
        cur.execute("SELECT id FROM public.places LIMIT 1")
        place = cur.fetchone()
        if place is None:
            pytest.skip("no places loaded")
        cur.execute("INSERT INTO public.pitches (plan_id, place_id, pitched_by) VALUES (%s, %s, %s) RETURNING id",
                    (plan_id, place[0], ALICE))
        pitch_id = cur.fetchone()[0]
    as_user(conn, BOB)
    conn.execute("SAVEPOINT s")
    with pytest.raises(Exception, match="row-level security"):
        conn.execute("INSERT INTO public.votes (pitch_id, user_id, value) VALUES (%s, %s, 'yes')", (pitch_id, BOB))
    conn.execute("ROLLBACK TO SAVEPOINT s")
    # Alice, who can see it, may vote.
    as_user(conn, ALICE)
    conn.execute("INSERT INTO public.votes (pitch_id, user_id, value) VALUES (%s, %s, 'yes')", (pitch_id, ALICE))


def test_only_owners_add_members(people):
    conn, crew_id = people
    as_user(conn, BOB)
    conn.execute("SAVEPOINT s")
    with pytest.raises(Exception, match="row-level security"):
        conn.execute("INSERT INTO public.crew_members (crew_id, user_id) VALUES (%s, %s)", (crew_id, BOB))
    conn.execute("ROLLBACK TO SAVEPOINT s")
    as_user(conn, ALICE)
    conn.execute("INSERT INTO public.crew_members (crew_id, user_id) VALUES (%s, %s)", (crew_id, BOB))
