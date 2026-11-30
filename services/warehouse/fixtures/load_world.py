"""Load the made-up Nairobi from @tonightly/fixtures into B08's real schema, in tonightly_b32 only.

The fixtures package writes one JSON file per table (`pnpm --filter @tonightly/fixtures seed --only json`)
with column names from plan/02. B08's migrations differ in places; this maps each table onto the real
columns. Fixture city, area and tag IDs are re-pointed at the rows B08 already seeds (same slug).

It refuses any database not named tonightly_b32*: the shared database is never written.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import psycopg

Row = dict[str, Any]


def _ts(s: str | None) -> datetime | None:
    return datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None


def _iso(d: datetime | None) -> str | None:
    return d.isoformat() if d else None


def _point(p: dict | None) -> str | None:
    return f"SRID=4326;POINT({p['lng']} {p['lat']})" if p else None


def _range(w: dict | None) -> str | None:
    return f"[{w['start']},{w['end']})" if w else None


def _slug_key(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


TAG_GROUPS = {"time", "company", "taste", "portion", "vibe", "music", "style", "meal", "service", "diet", "safety",
              "price", "access", "setting", "city_food", "other"}
ANSWERS = {"counter": "other_time", "confirm": "yes", "decline": "no", "question": "needs_info", "full": "no"}
PERSONAS = {"founder_or_executive": "founder_exec", "parent": "family", "tourist": "visitor"}
SOURCE_TYPES = {"fixture": "staff", "vendor": "vendor", "open_data": "dataset", "venue_claim": "venue",
                "public_page": "site", "partner": "partner", "form": "form"}


class Loader:
    def __init__(self, conn: psycopg.Connection, world: Path) -> None:
        self.conn = conn
        self.dir = world
        self.remap: dict[str, str] = {}
        self.source_keys: dict[str, str] = {}
        self.counts: dict[str, int] = {}

    def rows(self, table: str) -> list[Row]:
        data = json.loads((self.dir / f"{table}.json").read_text())
        return [self._remap(r) for r in data]

    def _remap(self, v: Any) -> Any:
        if isinstance(v, dict):
            return {k: self._remap(x) for k, x in v.items()}
        if isinstance(v, list):
            return [self._remap(x) for x in v]
        if isinstance(v, str):
            return self.remap.get(v, v)
        return v

    def insert(self, table: str, rows: list[Row], conflict: str = "") -> int:
        if not rows:
            return 0
        cols = sorted({k for r in rows for k in r})
        collist = ", ".join(cols)
        sql = (f"insert into public.{table} ({collist}) select {collist} "
               f"from jsonb_populate_recordset(null::public.{table}, %s::jsonb) {conflict}")
        with self.conn.cursor() as cur:
            cur.execute(sql, (json.dumps(rows, default=str),))
            n = cur.rowcount
        self.counts[table] = self.counts.get(table, 0) + n
        return n

    # Reference --------------------------------------------------------------------------------------
    def reference(self) -> None:
        with self.conn.cursor() as cur:
            for c in self.rows("cities"):
                cur.execute("select id::text from public.cities where slug = %s", (c["slug"],))
                got = cur.fetchone()
                if got:
                    self.remap[c["id"]] = got[0]
                else:
                    self.insert("cities", [{"id": c["id"], "slug": c["slug"], "name": c["name"], "country": c["country"],
                                            "time_zone": c["time_zone"], "currency": c["currency"],
                                            "centre": _point(c["centre"]), "launched": True}])
        with self.conn.cursor() as cur:
            for a in self.rows("areas"):
                cur.execute("select id::text from public.areas where city_id = %s and slug = %s", (a["city_id"], a["slug"]))
                got = cur.fetchone()
                if got:
                    self.remap[a["id"]] = got[0]
                else:
                    self.insert("areas", [{"id": a["id"], "city_id": a["city_id"], "slug": a["slug"], "name": a["name"],
                                           "status": "draft"}])
            for t in self.rows("tags"):
                cur.execute("select id::text from public.tags where slug = %s", (t["slug"],))
                got = cur.fetchone()
                if got:
                    self.remap[t["id"]] = got[0]
                else:
                    self.insert("tags", [{"id": t["id"], "slug": t["slug"], "label": t["slug"].replace("-", " "),
                                          "tag_group": t["group"] if t["group"] in TAG_GROUPS else "company",
                                          "status": t["status"]}])

    def sources(self) -> None:
        out = []
        for i, s in enumerate(self.rows("sources")):
            key = f"fixture_{_slug_key(s['type']).replace('-', '_')}_{i}"
            self.source_keys[s["id"]] = key
            out.append({"id": s["id"], "key": key, "type": SOURCE_TYPES[s["type"]], "name": s["name"],
                        "url_or_handle": s["url_or_handle"], "risk_tier": s["risk_tier"],
                        "reliability": s["reliability_score"], "licence_class": s["licence_class"],
                        "opted_out": s["opt_out"], "paused": s["paused"], "market_switches": s["market_switches"]})
        self.insert("sources", out)

    # People -----------------------------------------------------------------------------------------
    def people(self) -> None:
        users = self.rows("users")
        with self.conn.cursor() as cur:
            cur.executemany("insert into auth.users (id) values (%s) on conflict do nothing", [(u["id"],) for u in users])
        out = []
        for u in users:
            out.append({"id": u["id"], "kind": u["kind"], "first_name": u["first_name"], "photo_path": None,
                        "city_id": u["city_id"], "phone_hash": u["phone_hash"], "email": u["email"],
                        "declared_18_plus": u["declared_18_plus"], "language": u["language"],
                        "trust_score": u["trust_score"], "status": u["status"],
                        "handle": _slug_key(u["fixture_key"].split(":")[1]).replace("-", "_")})
        self.insert("users", out)
        # The phone, sealed the way the API seals it (pgcrypto with a fixture key), so the privacy
        # check has a real encrypted column to prove it never exports.
        with self.conn.cursor() as cur:
            cur.executemany(
                "update public.users set phone_enc = extensions.pgp_sym_encrypt(%s, 'fixture-key') where id = %s",
                [(u["phone"], u["id"]) for u in users])
        privacy_words = {"public": "everyone", "crews": "friends", "friends": "friends", "only_me": "only_me",
                         "everyone": "everyone"}
        profiles = []
        for p in self.rows("user_profiles"):
            pv = {k: (privacy_words.get(v, v) if isinstance(v, str) else v) for k, v in p["privacy"].items()}
            profiles.append({"user_id": p["user_id"], "bio": p["bio"], "favourite_cuisine": p["favourite_cuisine"],
                             "home_area_id": p["home_area_id"], "persona": PERSONAS.get(p["persona"], p["persona"]),
                             "privacy": pv})
        self.insert("user_profiles", profiles)
        self.insert("user_sensitive", [{
            "user_id": s["user_id"], "allergies": s["allergies"], "intolerances": s["intolerances"], "diet": s["diet"],
            "faith_rules": s["faith_rules"], "date_of_birth": s["date_of_birth"],
            "usual_start_areas": s["usual_start_area_ids"], "usual_spend_minor": s["usual_spend_per_head_minor"],
            "currency": "KES"} for s in self.rows("user_sensitive")])
        self.insert("taste_profiles", [{
            "user_id": t["user_id"], "category_weights": t["category_weights"], "top_tags": t["top_tags"],
            "source": t["source"], "personalisation": t["personalisation_on"]} for t in self.rows("taste_profiles")])
        self.insert("consents", [{
            "id": c["id"], "user_id": c["user_id"], "type": c["type"], "granted": c["granted"],
            "wording_version": c["wording_version"], "surface": c["surface"], "at": c["at"], "created_at": c["at"]}
            for c in self.rows("consents")])
        self.insert("staff_roles", [{"user_id": s["user_id"], "role": s["role"]} for s in self.rows("staff_roles")])
        self.insert("follows", [{"follower_id": f["follower_id"], "followed_id": f["followed_id"]}
                                for f in self.rows("follows")], "on conflict do nothing")

    # Places -----------------------------------------------------------------------------------------
    def places(self) -> None:
        open_source = next(k for sid, k in self.source_keys.items() if "_open_data_" in k)
        with self.conn.cursor() as cur:
            cur.execute("select set_config('tonightly.source', %s, true)", (open_source,))
        out = []
        for p in self.rows("places"):
            out.append({k: p.get(k) for k in ("id", "name", "category", "subcategory", "address", "area_id", "city_id",
                                               "phone", "website", "hours", "status", "opens_on", "price_band",
                                               "price_per_head_minor", "currency", "booking_method", "group_capacity",
                                               "age_limit", "description", "listing_status", "confidence",
                                               "claimed_by", "first_seen", "last_seen", "last_verified")}
                       | {"location": _point(p["location"]), "whatsapp": p.get("whatsapp_number"),
                          "instagram": p.get("instagram_handle"), "source_ids": {open_source: p["id"]}})
        self.insert("places", out)
        self.insert("place_field_values", [{
            "id": v["id"], "place_id": v["place_id"], "field": v["field_name"], "value": v["value"],
            "source_id": v["source_id"], "licence_class": v["licence_class"], "fetched_at": v["fetched_at"],
            "confidence": v["confidence"], "is_current": False} for v in self.rows("place_field_values")])
        # The import above recorded the open-data values; the database picks each field's winner.
        with self.conn.cursor() as cur:
            cur.execute("""select private.recompute_place_fields(p) from
                             (select distinct place_id as p from public.place_field_values) x""")
        by_name: dict[str, str] = {}
        with self.conn.cursor() as cur:
            cur.execute("select id::text, type from public.sources")
            for sid, typ in cur.fetchall():
                by_name.setdefault(typ, sid)
        rating_source = by_name.get("vendor")
        # B27 ships vendor sources paused (switched off). These made-up ratings are test data in a
        # throwaway database, so switch the vendor source on here, as B27's own tests do.
        if rating_source:
            with self.conn.cursor() as cur:
                cur.execute("update public.sources set paused = false where id = %s and paused", (rating_source,))
        self.insert("place_ratings_external", [{
            "id": r["id"], "place_id": r["place_id"], "source_id": rating_source, "rating": r["rating"],
            "rating_count": r["count"], "as_of": r["as_of"]} for r in self.rows("place_ratings_external")])
        self.insert("menus", [{k: m[k] for k in ("id", "place_id", "source", "fetched_at", "page_hash",
                                                 "confirmed_by_venue_at")} for m in self.rows("menus")])
        self.insert("menu_items", [{k: i[k] for k in ("id", "menu_id", "name", "section", "price_minor", "diet_labels",
                                                      "allergens", "allergens_confirmed")} | {"currency": "KES"}
                                   for i in self.rows("menu_items")])
        self.insert("place_tags", [{k: t[k] for k in ("place_id", "tag_id", "weight", "origin", "count")}
                                   for t in self.rows("place_tags")], "on conflict do nothing")
        self.insert("deals", [{
            "id": d["id"], "place_id": d["place_id"], "title": d["terms"][:60], "terms": d["terms"],
            "days": [["mon", "tue", "wed", "thu", "fri", "sat", "sun"].index(x) + 1 for x in d["days"]],
            "valid_from": d["valid_from"], "valid_to": d["valid_to"], "source_id": d["source_id"],
            "is_offer_label": d["labelled_as_offer"], "listing_status": "live"} for d in self.rows("deals")])
        self.insert("venue_claims", [{
            "id": c["id"], "place_id": c["place_id"], "user_id": c["user_id"], "method": c["method"],
            "status": c["status"], "verified_at": c.get("verified_at"), "terms_version": c["terms_version"],
            "channel": "app"} for c in self.rows("venue_claims")])
        self.insert("venue_messaging_optins", [{
            "id": o["id"], "place_id": o["place_id"], "channel": "whatsapp", "whatsapp_number": o["whatsapp_number"],
            "opted_in_at": o["opted_in_at"], "how": o["how_given"], "evidence_ref": o["evidence_ref"],
            "opted_out_at": o["opted_out_at"], "paused": o["paused"]} for o in self.rows("venue_messaging_optins")])

    def events(self) -> None:
        self.insert("event_series", [{
            "id": s["id"], "city_id": s["city_id"], "title": s["title"], "organiser_name": s["organiser"],
            "usual_month": s["usual_month"], "usual_place_id": s["usual_place_id"],
            "recurrence_rule": s["recurrence_rule"]} for s in self.rows("event_series")])
        out = []
        for e in self.rows("events"):
            out.append({k: e.get(k) for k in ("id", "series_id", "title", "category", "subcategories", "place_id",
                                               "venue_text", "city_id", "starts_at", "ends_at", "time_zone",
                                               "price_tiers", "price_from_minor", "currency", "ticket_url",
                                               "affiliate_tag", "performers", "age_limit", "dress_code", "status",
                                               "listing_status", "label", "confidence", "description", "first_seen",
                                               "last_checked")}
                       | {"organiser_name": e.get("organiser"),
                          "venue_location": None if e.get("place_id") else _point(e.get("location"))})
        self.insert("events", out)
        self.insert("event_sources", [{k: s[k] for k in ("id", "event_id", "source_id", "url", "first_seen",
                                                         "last_checked", "evidence", "confidence")}
                                      | {"poster_url": s.get("poster_link")} for s in self.rows("event_sources")])

    # Crews and Plans --------------------------------------------------------------------------------
    def plans(self) -> None:
        self.insert("crews", [{"id": c["id"], "name": c["name"], "created_by": c["created_by"], "city_id": c["city_id"],
                               "repeat_rule": c["repeat_rule"]} for c in self.rows("crews")])
        self.insert("crew_members", [{
            "crew_id": m["crew_id"], "user_id": m["user_id"], "role": "owner" if m["role"] == "admin" else "member",
            "joined_at": m["joined"], "fairness_credit": m["fairness_credit"]} for m in self.rows("crew_members")],
            "on conflict do nothing")
        first_msg: dict[str, datetime] = {}
        for m in self.rows("plan_messages"):
            t = _ts(m["at"])
            if t and (m["plan_id"] not in first_msg or t < first_msg[m["plan_id"]]):
                first_msg[m["plan_id"]] = t
        out = []
        for p in self.rows("plans"):
            created = first_msg.get(p["id"]) or (_ts(p["deadline"]) - timedelta(hours=8))
            settings = {k: v for k, v in p["settings"].items()
                        if k in ("anonymous_pitches", "anonymous_votes", "tilly_picks", "pitch_limit", "open_voting",
                                 "show_pitched_by", "anyone_with_link", "approval_needed")}
            out.append({"id": p["id"], "crew_id": p["crew_id"], "organiser_id": p["organiser_id"], "kind": p["kind"],
                        "occasion": p["occasion"], "title": p["title"], "city_id": p["city_id"], "area_id": p["area_id"],
                        "plan_date": p["date"], "proposed_window": _range(p["proposed_window"]),
                        "agreed_window": _range(p["agreed_window"]), "deadline": p["deadline"],
                        "extended": p["extended"], "status": p["status"], "settings": settings,
                        "link_code": p["link_code"], "keycode": p["keycode"], "max_members": p["max_members"],
                        "created_at": _iso(created)})
        self.insert("plans", out)
        self.insert("plan_members", [{k: m[k] for k in ("plan_id", "user_id", "role", "state", "joined_via",
                                                        "join_approved", "answered_at")}
                                     for m in self.rows("plan_members")],
                    "on conflict (plan_id, user_id) do update set role = excluded.role, state = excluded.state, "
                    "joined_via = excluded.joined_via, answered_at = excluded.answered_at")
        self.insert("plan_availability", [{
            "plan_id": a["plan_id"], "user_id": a["user_id"], "answer": a["answer"],
            "ranges": [_range(r) for r in a.get("ranges") or []]} for a in self.rows("plan_availability")],
            "on conflict do nothing")
        self.insert("plan_private_needs", [{
            "plan_id": n["plan_id"], "user_id": n["user_id"], "budget_cap_minor": n["budget_cap_minor"],
            "currency": "KES", "not_tonight": n["not_tonight"], "start_area_id": n["start_area_id"],
            "start_point": _point(n["start_point"])} for n in self.rows("plan_private_needs")])
        pitches = []
        for p in self.rows("pitches"):
            tilly = p["pitched_by"] == "tilly"
            pitches.append({"id": p["id"], "plan_id": p["plan_id"],
                            "place_id": p["target_id"] if p["target_type"] == "place" else None,
                            "event_id": p["target_id"] if p["target_type"] == "event" else None,
                            "pitched_by": None if tilly else p["pitched_by"], "by_tilly": tilly, "source": p["source"],
                            "reason": p["reason"], "status": p["status"],
                            "hard_limit_flags": {k: v for k, v in (p["hard_limit_flags"] or {}).items()
                                                 if not isinstance(v, (list, dict))}})
        self.insert("pitches", pitches)
        self.insert("votes", [{k: v[k] for k in ("plan_id", "pitch_id", "user_id", "value", "via", "cast_at")}
                              | {"created_at": v["cast_at"]} for v in self.rows("votes")])
        self.insert("plan_results", [{
            "id": r["id"], "plan_id": r["plan_id"], "winning_pitch_id": r["winning_pitch_id"],
            "runner_up_ids": r["runner_up_pitch_ids"], "locked_how": r["locked_how"], "tie_break": r["tie_break"],
            "engine_version": r["engine_version"], "weights_version": r["weights_version"],
            "created_at": r["locked_at"]} for r in self.rows("plan_results")])

    def bookings(self) -> None:
        first_event: dict[str, str] = {}
        for e in self.rows("booking_events"):
            if e["booking_id"] not in first_event or e["at"] < first_event[e["booking_id"]]:
                first_event[e["booking_id"]] = e["at"]
        self.insert("bookings", [{k: b[k] for k in ("id", "plan_id", "place_id", "requested_by", "attempt", "route",
                                                    "state", "requested_slot", "party_size", "table_name", "notes",
                                                    "code", "confirmed_slot", "confirmed_by", "deposit_asked_minor",
                                                    "hard_stop_at", "message_count", "state_version")}
                                 | {"acceptable_window": _range(b["acceptable_window"]), "currency": "KES",
                                    "created_at": first_event.get(b["id"])} for b in self.rows("bookings")])
        events = sorted(self.rows("booking_events"), key=lambda e: e["at"])
        plan_of = {b["id"]: b["plan_id"] for b in self.rows("bookings")}
        self.insert("booking_events", [{
            "booking_id": e["booking_id"], "plan_id": plan_of.get(e["booking_id"]), "from_state": e["from_state"],
            "to_state": e["to_state"], "cause": e["cause"], "detail": {}, "created_at": e["at"]} for e in events])
        self.insert("booking_messages", [{
            "id": m["id"], "booking_id": m["booking_id"], "direction": m["direction"], "template_name": m["template"],
            "wa_message_id": m["wa_message_id"], "status": m["status"],
            "parsed_answer": ANSWERS.get(m["parsed_answer"], m["parsed_answer"]),
            "parse_confidence": m["parse_confidence"], "body": m["text"], "created_at": m["at"]}
            for m in self.rows("booking_messages")])

    # Takes and social -------------------------------------------------------------------------------
    def social(self) -> None:
        self.insert("takes", [{
            "id": t["id"], "author_id": t["author_id"], "plan_id": t["plan_id"],
            "place_id": t["target_id"] if t["target_type"] == "place" else None,
            "event_id": t["target_id"] if t["target_type"] == "event" else None, "overall": t["overall"],
            "criteria": t["criteria"], "body": t["text"], "language": t["language"], "tags": t["tags"],
            "verification_level": t["verification_level"], "weight": t["weight"], "status": t["status"],
            "is_safety_report": t["is_safety_report"], "created_at": t["posted_at"]} for t in self.rows("takes")])
        self.insert("visits", [{
            "id": v["id"], "user_id": v["user_id"], "plan_id": v["plan_id"],
            "place_id": v["target_id"] if v["target_type"] == "place" else None,
            "event_id": v["target_id"] if v["target_type"] == "event" else None, "visit_date": v["date"],
            "evidence": v["evidence"], "shared": v["shared"], "created_at": v["date"]} for v in self.rows("visits")])
        self.insert("saves", [{
            "id": s["id"], "user_id": s["user_id"], "place_id": s["target_id"] if s["target_type"] == "place" else None,
            "event_id": s["target_id"] if s["target_type"] == "event" else None,
            "folder": s.get("collection")} for s in self.rows("saves") if s["target_type"] in ("place", "event")],
            "on conflict do nothing")

    def run(self) -> dict[str, int]:
        self.reference()
        self.sources()
        self.people()
        self.places()
        self.events()
        self.plans()
        self.bookings()
        self.social()
        return self.counts


def load(conninfo: str, world: Path) -> dict[str, int]:
    with psycopg.connect(conninfo) as conn:
        with conn.cursor() as cur:
            cur.execute("select current_database()")
            db = cur.fetchone()[0]
        if not db.startswith("tonightly_b32"):
            raise SystemExit(f"refusing to load fixtures into {db}: only tonightly_b32* test databases")
        counts = Loader(conn, world).run()
        conn.commit()
        return counts


def by_table(counts: dict[str, int]) -> str:
    d = defaultdict(int, counts)
    return ", ".join(f"{k} {v}" for k, v in sorted(d.items()))
