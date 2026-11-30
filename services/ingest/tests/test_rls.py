"""Row level security smoke check on the people tables, run as a signed-in user in a rolled-back transaction.

The full security rules (every table, every wrong role) are tested by the pgTAP suite in
`supabase/tests/` (B08). Schema v1 keeps all crew, plan, pitch and vote writes behind the API,
so a signed-in user must not be able to write those tables directly. This file only proves that
from the ingest side, so the ingest test job notices if a migration ever opens them up again.
"""

import uuid

import pytest

ALICE = str(uuid.uuid4())


def as_user(conn, user_id):
    conn.execute("RESET ROLE")
    claims = f'{{"sub":"{user_id}","role":"authenticated"}}'
    conn.execute("SELECT set_config('request.jwt.claims', %s, true)", (claims,))
    conn.execute("SET LOCAL ROLE authenticated")


@pytest.fixture()
def alice(db_conn):
    """One made-up signed-in user."""
    with db_conn.cursor() as cur:
        cur.execute("INSERT INTO auth.users (id) VALUES (%s)", (ALICE,))
        cur.execute(
            "INSERT INTO public.users (id, handle, first_name) VALUES (%s, %s, %s)", (ALICE, "test_alice", "Alice")
        )
    as_user(db_conn, ALICE)
    return db_conn


@pytest.mark.parametrize(
    "statement",
    [
        "INSERT INTO public.crews (name, created_by) VALUES ('Test crew', %(me)s)",
        "UPDATE public.places SET name = 'changed'",
        "DELETE FROM public.place_sources",
    ],
)
def test_signed_in_user_cannot_write_api_owned_tables(alice, statement):
    alice.execute("SAVEPOINT s")
    with pytest.raises(Exception, match="permission denied|row-level security"):
        alice.execute(statement, {"me": ALICE})
    alice.execute("ROLLBACK TO SAVEPOINT s")
