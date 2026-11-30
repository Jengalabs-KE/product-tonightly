"""The switches: the whole-source kill switch and the review-text switch per market.

Kill switch (plan/03 11.5): `sources.paused`. Pausing stops the source's values being served at
once (B08 recomputes every place's winners) and refuses every new row from it (error 55000).
Resuming is the founder's decision and must say so (`--founder-decided "<why>"`).

Review-text switch (docs/product/08): `vendor_review_text` per market in app_config. Off hides
excerpts at read time at once (row-level security and private.place_vendor_ratings); this command
then deletes them (B08's follow-up job) and proves none is readable. On lets the next import store
them. DECISIONS 25: on in the closed beta, off at public launch; the dated steps live in
app_config `vendor_review_text.plan` and `--apply-plan` applies each step once, on or after its date.
"""

from __future__ import annotations

import re
import time
from datetime import date, datetime
from zoneinfo import ZoneInfo

from psycopg.types.json import Jsonb

from . import db

MARKET = re.compile(r"^[A-Z]{2}$")


def _log(url: str, src: db.Source, mode: str, counts: dict, state: str = "done") -> str:
    log = db.RunLog(url, src, mode)
    log.finish(state, counts)
    return log.id


def source_counts(conn, src: db.Source) -> dict:
    """Rows from this source in every table that records one (found from the foreign keys)."""
    out = {}
    tables = conn.execute(
        """select c.conrelid::regclass::text, a.attname
           from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
           where c.contype = 'f' and c.confrelid = 'public.sources'::regclass and c.confkey = array[
             (select attnum from pg_attribute where attrelid = 'public.sources'::regclass and attname = 'id')]::smallint[]
           order by 1"""
    ).fetchall()
    for tbl, col in tables:
        out[tbl.removeprefix("public.")] = conn.execute(
            f'select count(*) from {tbl} where "{col}" = %s', (src.id,)
        ).fetchone()[0]
    out["place_sources"] = conn.execute(
        "select count(*) from public.place_sources where source = %s", (src.key,)
    ).fetchone()[0]
    out["place_external_ids"] = conn.execute(
        "select count(*) from public.place_external_ids where system = %s", (src.key,)
    ).fetchone()[0]
    out["places_with_source_id"] = conn.execute(
        "select count(*) from public.places where source_ids ? %s", (src.key,)
    ).fetchone()[0]
    return out


def status(url: str, key: str) -> dict:
    with db.connect(url) as conn:
        src = db.get_source(conn, key)
        texts = conn.execute(
            "select scope, value from public.app_config where key = 'vendor_review_text' order by scope"
        ).fetchall()
        return {
            "source": key,
            "paused": src.paused,
            "opted_out": src.opted_out,
            "vendor_sources_flag_on": db.vendor_sources_on(conn),
            "vendor_source_on": db.vendor_source_on(conn),
            "google_key_configured": db.google_key_vars(),
            "review_text": {s: v for s, v in texts},
            "rows": source_counts(conn, src),
            "places_hidden_by_the_switch": conn.execute(
                "select count(*) from public.vendor_switched_off_places where source_id = %s", (src.id,)
            ).fetchone()[0],
        }


def off(url: str, key: str) -> dict:
    """Vendor data off at once. The global `vendor_sources` switch goes off, which pauses every
    vendor source (b27 migration): their values stop being served, places only a vendor knew are
    hidden, and new rows are refused (55000). The same happens from the admin console's switch."""
    t0 = time.monotonic()
    with db.connect(url) as conn, conn.transaction():
        # A running import holds the source row; wait for it rather than give up half way.
        conn.execute("set local lock_timeout = '15min'")
        src = db.get_source(conn, key)
        conn.execute(
            """insert into public.app_config (scope, key, value, is_public, note)
               values ('global', 'vendor_sources', 'false', true, 'Switched off by vendor-import')
               on conflict (scope, key) do update set value = excluded.value"""
        )
        # A source the switch had already let go of (switched on by name) is paused too.
        conn.execute("update public.sources set paused = true where id = %s and not paused", (src.id,))
    with db.connect(url) as conn:
        served = conn.execute(
            "select count(*) from public.place_field_values v where v.source_id = %s and v.is_current", (src.id,)
        ).fetchone()[0]
        hidden = conn.execute(
            "select count(*) from public.vendor_switched_off_places where source_id = %s", (src.id,)
        ).fetchone()[0]
        live_vendor_only = conn.execute(
            """select count(*) from public.places p
               where p.listing_status = 'live' and p.source_ids ? %s
                 and not exists (select 1 from public.place_field_values v join public.sources s on s.id = v.source_id
                                 where v.place_id = p.id and not s.paused and not s.opted_out)""",
            (key,),
        ).fetchone()[0]
        src = db.get_source(conn, key)
        still_on = db.vendor_source_on(conn)
    rep = {
        "source": key,
        "vendor_source_on": still_on,
        "paused": src.paused,
        "values_still_winning": served,
        "vendor_only_places_hidden": hidden,
        "vendor_only_places_still_live": live_vendor_only,
        "seconds": round(time.monotonic() - t0, 2),
    }
    _log(url, src, "source_switch", {"action": "off", **rep})
    return rep


def last_purge(conn, key: str) -> tuple[str, str, str | None] | None:
    """The source's latest purge that no later `source on --reopen-purged` answered, or None."""
    return conn.execute(
        """select r.id::text, r.started_at::date::text, r.takedown_request_id::text
           from public.purge_runs r join public.sources s on s.id = r.source_id
           where s.key = %s
             and r.started_at > coalesce((select max(v.started_at) from public.vendor_import_runs v
                                          where v.source_id = s.id and v.mode = 'source_switch'
                                            and v.counts ->> 'reopened_purged' = 'true'), '-infinity')
           order by r.started_at desc limit 1""",
        (key,),
    ).fetchone()


def on(url: str, key: str, founder_decided: str, *, reopen_purged: bool = False) -> dict:
    """Vendor data on: the founder's decision, never with a Google Places key in this environment.
    Brings back the places the switch hid (unless a takedown holds them). A purged source stays
    stopped unless the founder reopens it by name (`--reopen-purged`): a purge often answers a
    takedown, and a plain "on" must never let that data write back."""
    if not founder_decided or len(founder_decided.strip()) < 10:
        raise SystemExit(
            'Switching vendor data on is the founder\'s decision: pass --founder-decided "<date and why>".'
        )
    with db.connect(url) as conn:
        db.guard_google_key(conn, turning_on=True)
        purged = last_purge(conn, key)
        if purged and not reopen_purged:
            why = f" to answer takedown {purged[2]}" if purged[2] else ""
            raise SystemExit(
                f"Source {key} was purged on {purged[1]}{why} and stays stopped; nothing was switched on. "
                "To switch on another vendor, name it with --source. Reopening this one is the founder's "
                "decision: add --reopen-purged."
            )
        with conn.transaction():
            src = db.get_source(conn, key)
            conn.execute(
                """insert into public.app_config (scope, key, value, is_public, note)
                   values ('global', 'vendor_sources', 'true', true, %s)
                   on conflict (scope, key) do update set value = excluded.value, note = excluded.note""",
                (f"Switched on by vendor-import: {founder_decided.strip()[:200]}",),
            )
            conn.execute("update public.sources set paused = false where id = %s and paused", (src.id,))
        on_now = db.vendor_source_on(conn)
    rep = {"source": key, "vendor_source_on": on_now, "founder_decided": founder_decided.strip()[:300]}
    if purged:
        rep["reopened_purged"] = "true"
    _log(url, src, "source_switch", {"action": "on", **rep})
    return rep


def _served_excerpts(conn, market: str) -> int:
    """Excerpts a signed-out visitor could read in this market right now (row-level security)."""
    with conn.transaction():
        conn.execute("set local role anon")
        n = conn.execute("select count(*) from public.place_review_excerpts where market = %s", (market,)).fetchone()[0]
        conn.execute("reset role")
    return n


def text_switch(url: str, market: str, on: bool, *, plan_step: str | None = None) -> dict:
    market = market.upper()
    if not MARKET.match(market):
        raise SystemExit("A market is a two-letter country code, such as KE.")
    t0 = time.monotonic()
    with db.connect(url) as conn:
        conn.autocommit = True
        src = db.get_source(conn, "vendor.apify")
        if on:
            db.guard_google_key(conn)
        with conn.transaction():
            conn.execute(
                """insert into public.app_config (scope, key, value, is_public, note)
                   values (%s, 'vendor_review_text', %s, true, 'Set by vendor-import text-switch')
                   on conflict (scope, key) do update set value = excluded.value""",
                (f"country:{market}", Jsonb(on)),
            )
        rep: dict = {"market": market, "review_text": "on" if on else "off"}
        if plan_step:
            rep["plan_step"] = plan_step
        if on:
            rep["next"] = "Re-run the import of the latest vendor file (or a reviews file) to load excerpts."
        else:
            rep["served_right_after"] = _served_excerpts(conn, market)
            rep["deleted"] = conn.execute("select private.delete_switched_off_excerpts()").fetchone()[0]
            rep["served_after_delete"] = _served_excerpts(conn, market)
            rep["stored_after_delete"] = conn.execute(
                "select count(*) from public.place_review_excerpts where market = %s", (market,)
            ).fetchone()[0]
        rep["seconds"] = round(time.monotonic() - t0, 2)
    _log(url, src, "text_switch", rep)
    return rep


def nairobi_today() -> date:
    return datetime.now(ZoneInfo("Africa/Nairobi")).date()


def apply_plan(url: str, today: date | None = None) -> dict:
    """Applies each dated step of `vendor_review_text.plan` once, on or after its date (Nairobi
    time). A later manual change is respected: a step already applied is never applied again. The
    API's read already treats a due "off" step as off (b27 migration), so a late run only delays the
    deletion, never the hiding."""
    today = today or nairobi_today()
    done: list[dict] = []
    failed: list[dict] = []
    with db.connect(url) as conn:
        plan = db.config(conn, "vendor_review_text.plan", {}) or {}
        applied = {
            r[0]
            for r in conn.execute(
                """select counts ->> 'plan_step' from public.vendor_import_runs
                   where mode = 'text_switch' and state = 'done' and counts ? 'plan_step'"""
            ).fetchall()
        }
    for market, steps in sorted(plan.items()):
        due = [s for s in steps if date.fromisoformat(s["from"]) <= today]
        if not due:
            continue
        step = max(due, key=lambda s: s["from"])
        tag = f"{market}:{step['from']}:{'on' if step['on'] else 'off'}"
        if tag in applied:
            continue
        try:
            done.append(text_switch(url, market, bool(step["on"]), plan_step=tag))
        except (SystemExit, Exception) as e:  # one market's refusal or error must not stop the others
            failed.append(
                {"market": market, "step": tag, "refused": str(e).splitlines()[0] if str(e) else type(e).__name__}
            )
    return {"today": today.isoformat(), "applied": done, "refused": failed}
