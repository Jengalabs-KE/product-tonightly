"""Source and market switches, rating holds, purge and takedown for own sources (plan/20 sections 5, 6).

Every switch-on names a person and a reason; the database refuses it otherwise (S4). Switching off
needs neither and works at once. Purge and platform blocks are the founder's; item takedowns are
staff work answered within 24 hours.
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb

from . import delivery as dlv
from .model import FAMILIES, KINDS, PLATFORMS
from .pgstore import PLATFORM_HOME, PgRunLog, connect, discovery_source_id, load_source
from .store import SourceInfo, google_key_vars

KEY = re.compile(r"^own\.([a-z0-9_]+)\.[a-z0-9_.-]+$")
MARKET = re.compile(r"^([A-Z]{2}|city:[a-z0-9-]+)$")


class OpError(SystemExit):
    pass


def _need_reason(reason: str | None) -> str:
    r = (reason or "").strip()
    if len(r) < 10:
        raise OpError('A decision needs a reason of 10 or more characters (--decided "...").')
    return r


def _own(conn: psycopg.Connection, key: str) -> SourceInfo:
    src = load_source(conn, key)
    if src is None:
        raise OpError(f"No source {key!r}.")
    if src.type != "own" or src.licence_class != "own_collected":
        raise OpError(f"Source {key!r} is not an own source; refusing.")
    return src


def _founder(conn: psycopg.Connection, who: str | None) -> str:
    if not who:
        raise OpError("Name the person deciding (--by <staff user id>).")
    row = conn.execute(
        """select 1 from public.staff_roles s join public.users u on u.id = s.user_id
           where s.user_id = %s and s.role = 'founder' and u.status = 'active'""",
        (who,),
    ).fetchone()
    if not row:
        raise OpError("Only the founder may do this; --by does not name an active founder.")
    return who


def _decide(cur: psycopg.Cursor, who: str, reason: str) -> None:
    cur.execute("select set_config('tonightly.actor', %s, true)", (who,))
    cur.execute("select set_config('tonightly.decision_reason', %s, true)", (reason,))


def add(url: str, key: str, platform: str, kinds: list[str], credit: str, name: str | None = None) -> dict:
    m = KEY.match(key)
    if not m:
        raise OpError("Source keys are own.<platform>.<tool>, for example own.instagram.instaloader.")
    if platform not in PLATFORMS or m.group(1) != platform:
        raise OpError("The key's platform and --platform must agree, and be a known platform.")
    if not kinds or any(k not in KINDS for k in kinds):
        raise OpError(f"--kinds is one or more of {', '.join(KINDS)}.")
    if platform in FAMILIES and set(kinds) != {"trends"}:
        raise OpError(f"A {platform} source delivers trend counts only: --kinds trends.")
    if not 2 <= len(credit) <= 60:
        raise OpError("--credit is 2 to 60 characters, naming the platform (choice C8).")
    with connect(url) as conn, conn.transaction():
        if load_source(conn, key):
            raise OpError(f"Source {key!r} already exists.")
        sid = conn.execute(
            """insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, schedule,
                                           paused, market_switches)
               values (%s, 'own', %s, %s, 'own_collected', 4, 0.5, 'delivered files', true, '{}'::jsonb)
               returning id::text""",
            (key, name or f"{credit} (collected by Plansy's founder)", f"{PLATFORM_HOME[platform]}#{key}"),
        ).fetchone()[0]
        conn.execute(
            "insert into public.own_sources (source_id, platform, kinds, credit_label) values (%s, %s, %s, %s)",
            (sid, platform, kinds, credit),
        )
        if "events" in kinds:
            conn.execute(
                """insert into public.discovery_sources (id, adapter, source_type, licence, risk_tier, source_ref)
                   values (%s, 'own_import', 'own_collected', 'own_collected', 'high', %s)
                   on conflict (id) do nothing""",
                ("own:" + key, sid),
            )
    return {"source": key, "paused": True, "market_switches": {}}


def status(url: str) -> list[dict]:
    with connect(url) as conn:
        rows = conn.execute(
            """select s.key, o.platform, o.kinds, s.paused, s.opted_out, s.market_switches, o.onboarded, o.checks,
                      o.corrections, o.credit_label,
                      (select count(*) from public.place_field_values v where v.source_id = s.id),
                      (select count(*) from public.place_review_excerpts e where e.source_id = s.id),
                      (select count(*) from ranking.buzz_observations b where b.source_id = s.id),
                      (select max(d.decided_at) from public.source_decisions d where d.source_id = s.id)
               from public.sources s join public.own_sources o on o.source_id = s.id order by s.key"""
        ).fetchall()
    keys = (
        "source",
        "platform",
        "kinds",
        "paused",
        "opted_out",
        "markets",
        "onboarded",
        "checks",
        "corrections",
        "credit",
        "field_values",
        "excerpts",
        "trend_rows",
        "last_decision",
    )
    return [dict(zip(keys, r, strict=True)) for r in rows]


def switch_on(
    url: str, key: str, who: str, reason: str, *, reopen_purged: bool = False, env: dict | None = None
) -> dict:
    reason = _need_reason(reason)
    with connect(url) as conn:
        conn.autocommit = True
        src = _own(conn, key)
        if src.platform == "google_maps" and google_key_vars(env):
            raise OpError("Refusing: a Google Places key is configured, so a google_maps own source stays off (S12).")
        _founder(conn, who)
        log = PgRunLog(url, src, "source_switch", fmt=None, file_name=None, sha256=None, dry_run=False)
        try:
            with conn.transaction(), conn.cursor() as cur:
                _decide(cur, who, reason)
                if reopen_purged:
                    cur.execute(
                        """insert into public.source_decisions (source_id, action, decided_by, reason)
                           values (%s, 'reopen_purged', %s, %s)""",
                        (src.id, who, reason),
                    )
                    # B08's purge marks the source's discovery store as opted out; reopening undoes that.
                    cur.execute(
                        "update public.discovery_sources set opted_out = false where id = %s and opted_out",
                        (discovery_source_id(src),),
                    )
                cur.execute("update public.sources set paused = false, opted_out = false where id = %s", (src.id,))
        except psycopg.Error as e:
            log.finish("failed", {"switched_on": 0}, [type(e).__name__])
            raise OpError(f"Refused by the database: {str(e).splitlines()[0]}") from None
        log.finish("done", {"switched_on": 1}, [])
    return {"source": key, "paused": False}


def switch_off(url: str, key: str, who: str | None = None, reason: str | None = None) -> dict:
    with connect(url) as conn:
        conn.autocommit = True
        src = _own(conn, key)
        log = PgRunLog(url, src, "source_switch", fmt=None, file_name=None, sha256=None, dry_run=False)
        with conn.transaction(), conn.cursor() as cur:
            if who:
                _decide(cur, who, reason or "")
            cur.execute("update public.sources set paused = true where id = %s", (src.id,))
        log.finish("done", {"switched_off": 1}, [])
    return {"source": key, "paused": True}


def market(url: str, key: str, where: str, on: bool, who: str, reason: str) -> dict:
    reason = _need_reason(reason)
    if not MARKET.match(where):
        raise OpError("A market is a country code (KE) or city:<slug> (city:nairobi).")
    with connect(url) as conn:
        conn.autocommit = True
        src = _own(conn, key)
        _founder(conn, who)
        log = PgRunLog(url, src, "market_switch", fmt=None, file_name=None, sha256=None, dry_run=False)
        try:
            with conn.transaction(), conn.cursor() as cur:
                _decide(cur, who, reason)
                cur.execute(
                    "update public.sources set market_switches = market_switches || jsonb_build_object(%s::text, %s::boolean) where id = %s",
                    (where, on, src.id),
                )
        except psycopg.Error as e:
            log.finish("failed", {}, [type(e).__name__])
            raise OpError(f"Refused by the database: {str(e).splitlines()[0]}") from None
        log.finish("done", {"market": 1}, [])
        now = load_source(conn, key)
    return {"source": key, "market_switches": now.market_switches if now else {}}


# Rating holds ------------------------------------------------------------------------------------


def holds(url: str) -> list[dict]:
    with connect(url) as conn:
        rows = conn.execute(
            """select h.id::text, s.key, h.place_id::text, h.old_rating, h.old_count, h.new_rating, h.new_count, h.reasons
               from public.vendor_rating_holds h join public.sources s on s.id = h.source_id
               where s.type = 'own' and h.state = 'open' order by h.created_at"""
        ).fetchall()
    keys = ("id", "source", "place", "old_rating", "old_count", "new_rating", "new_count", "reasons")
    return [dict(zip(keys, r, strict=True)) for r in rows]


def decide_hold(url: str, hold_id: str, accept: bool, who: str) -> dict:
    with connect(url) as conn, conn.transaction():
        row = conn.execute(
            """select h.place_id, h.source_id, h.new_rating, h.new_count, h.new_spread, h.new_as_of
               from public.vendor_rating_holds h join public.sources s on s.id = h.source_id
               where h.id = %s and h.state = 'open' and s.type = 'own' for update of h""",
            (hold_id,),
        ).fetchone()
        if not row:
            raise OpError("No open hold with that id for an own source.")
        if accept:
            conn.execute(
                """insert into public.place_ratings_external (place_id, source_id, rating, rating_count, spread, as_of)
                   values (%s, %s, %s, %s, %s, %s)
                   on conflict (place_id, source_id) do update set rating = excluded.rating,
                     rating_count = excluded.rating_count, spread = excluded.spread, as_of = excluded.as_of""",
                (row[0], row[1], row[2], row[3], Jsonb(row[4]) if row[4] else None, row[5]),
            )
        conn.execute(
            "update public.vendor_rating_holds set state = %s, decided_by = %s, decided_at = now() where id = %s",
            ("accepted" if accept else "rejected", who, hold_id),
        )
    return {"hold": hold_id, "state": "accepted" if accept else "rejected"}


# Purge and takedown ------------------------------------------------------------------------------


def purge(
    url: str,
    key: str,
    confirm: str,
    who: str,
    reason: str,
    request: str | None = None,
    block_platform: bool = False,
    inbox: Path | None = None,
) -> dict:
    """The whole source out, in one transaction (B08's purge_source through B21's founder door).
    `block_platform`: a platform's own notice; no own source for that platform can come back."""
    if confirm != key:
        raise OpError("Purge cannot be undone: repeat the source key after --confirm.")
    reason = _need_reason(reason)
    with connect(url) as conn:
        conn.autocommit = True
        src = _own(conn, key)
        _founder(conn, who)
        log = PgRunLog(url, src, "purge", fmt=None, file_name=None, sha256=None, dry_run=False)
        try:
            with conn.transaction():
                report = conn.execute(
                    "select private.admin_source_purge(%s, %s, %s, %s)", (who, src.id, request, reason)
                ).fetchone()[0]
                if block_platform:
                    conn.execute(
                        """insert into public.own_import_blocks (scope, platform, takedown_request_id, created_by)
                           values ('platform', %s, %s, %s)""",
                        (src.platform, request, who),
                    )
        except psycopg.Error as e:
            log.finish("failed", {}, [type(e).__name__])
            raise
        removed = remove_waiting(inbox, key) if inbox else 0
        counts = {k: v for k, v in (report or {}).items() if isinstance(v, int)}
        counts["inbox_folders_deleted"] = removed
        log.finish("done", counts, [])
    return {"source": key, "report": report, "inbox_folders_deleted": removed, "platform_blocked": block_platform}


def remove_waiting(inbox: Path, key: str) -> int:
    """Deletes delivered folders for this source still waiting in the inbox (plan/20 section 6.5)."""
    n = 0
    if not inbox or not inbox.is_dir():
        return 0
    for folder in sorted(p for p in inbox.iterdir() if p.is_dir()):
        try:
            man = json.loads((folder / dlv.MANIFEST).read_text(encoding="utf-8"))
        except (OSError, ValueError, UnicodeDecodeError):
            continue
        if isinstance(man, dict) and man.get("source_key") == key:
            shutil.rmtree(folder)
            n += 1
    return n


def takedown(url: str, key: str, kind: str, target: str, who: str, request: str | None = None) -> dict:
    """One item: an excerpt (any source; its text hash is blocked), or this source's data on one place,
    one event or one trend item (deleted, recomputed, hidden if the hiding rule says so, and blocked)."""
    if kind not in ("place", "event", "event_item", "trend", "excerpt"):
        raise OpError("A takedown names a --place, --event, --event-item, --trend or --excerpt.")
    with connect(url) as conn:
        conn.autocommit = True
        src = _own(conn, key)
        log = PgRunLog(url, src, "takedown", fmt=None, file_name=None, sha256=None, dry_run=False)
        with conn.transaction():
            conn.execute("select set_config('tonightly.actor', %s, true)", (who,))
            if kind == "excerpt":
                res = conn.execute("select private.vendor_excerpt_takedown(%s, %s)", (target, request)).fetchone()[0]
            elif kind == "event_item":
                res = conn.execute(
                    "select private.own_event_item_takedown(%s, %s, %s)", (src.id, target, request)
                ).fetchone()[0]
            else:
                res = conn.execute(
                    "select private.own_item_takedown(%s, %s, %s, %s)", (src.id, kind, target, request)
                ).fetchone()[0]
        log.finish("done", {k: v for k, v in (res or {}).items() if isinstance(v, int)}, [])
    return res


__all__ = [
    "OpError",
    "add",
    "decide_hold",
    "discovery_source_id",
    "holds",
    "market",
    "purge",
    "remove_waiting",
    "status",
    "switch_off",
    "switch_on",
    "takedown",
]
