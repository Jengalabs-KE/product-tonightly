"""Six weeks of made-up activity on top of the fixture world, for the warehouse tests and demo.

@tonightly/fixtures holds the world (people, places, Plans). It has no tracked events, Ask runs,
discovery decisions, notifications or costs, which the warehouse is mostly built from. This makes
them, deterministically (same seed, same rows), and on purpose plants personal-looking text where
the database allows it (Ask text, candidate fields, chat, booking notes, review bodies, encrypted
phones) so the privacy check has something real to catch.

Events in the last 7 days go through `private.track_events` exactly as the API would send them;
older ones (which the API would refuse as too old) are written straight to `events_raw`, through
the same guard trigger.
"""

from __future__ import annotations

import json
import random
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

import psycopg

DAYS = 42
NS = uuid.UUID("6f1c2a3e-0b32-4b32-9b32-000000000b32")


def uid(*parts: Any) -> str:
    return str(uuid.uuid5(NS, ":".join(str(p) for p in parts)))


def iso(t: datetime) -> str:
    return t.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


class Activity:
    def __init__(self, conn: psycopg.Connection, now: datetime, seed: str = "b32") -> None:
        self.conn = conn
        self.now = now
        self.rng = random.Random(seed)
        self.events: list[tuple[str | None, dict]] = []
        self.counts: dict[str, int] = {}

    def q(self, sql: str, args: tuple = ()) -> list[tuple]:
        with self.conn.cursor() as cur:
            cur.execute(sql, args)
            return cur.fetchall() if cur.description else []

    def ins(self, table: str, rows: list[dict], conflict: str = "") -> None:
        if not rows:
            return
        cols = sorted({k for r in rows for k in r})
        cl = ", ".join(cols)
        with self.conn.cursor() as cur:
            cur.execute(f"insert into public.{table} ({cl}) select {cl} from "
                        f"jsonb_populate_recordset(null::public.{table}, %s::jsonb) {conflict}",
                        (json.dumps(rows, default=str),))
            self.counts[table] = self.counts.get(table, 0) + cur.rowcount

    def ev(self, user: str | None, name: str, at: datetime, props: dict | None = None, **refs: str | None) -> None:
        if at > self.now:
            return
        e = {"id": uid("ev", len(self.events), name), "name": name, "occurred_at": iso(at),
             "platform": refs.pop("platform", None) or "android", "properties": props or {}}
        for k, v in refs.items():
            if v:
                e[k] = v
        self.events.append((user, e))

    # ------------------------------------------------------------------------------------------------
    def load_world(self) -> None:
        self.city = self.q("select id::text from public.cities where slug = 'nairobi'")[0][0]
        self.users = self.q("select id::text, kind from public.users order by id")
        self.staff = dict(self.q("select role, user_id::text from public.staff_roles"))
        self.places = self.q("select id::text, area_id::text, category from public.places where listing_status = 'live'"
                             " order by id")
        self.event_ids = [r[0] for r in self.q("select id::text from public.events order by id")]
        self.sources = [r[0] for r in self.q("select id::text from public.sources where not paused and not opted_out"
                                                " order by key")]
        self.areas = [r[0] for r in self.q("select distinct area_id::text from public.places where area_id is not null")]
        self.signup: dict[str, datetime] = {}
        rng = self.rng
        # Signed up over the six weeks, more early on (the fixture people are the first users).
        for u, _kind in self.users:
            self.signup[u] = self.now - timedelta(days=rng.choice([41, 40, 38, 35, 33, 30, 28, 21, 14, 9, 6, 3]),
                                                  hours=rng.randint(0, 12))
        with self.conn.cursor() as cur:
            cur.executemany("update public.users set created_at = %s where id = %s",
                            [(t, u) for u, t in self.signup.items()])

    def sessions(self) -> None:
        rng = self.rng
        for u, kind in self.users:
            start = self.signup[u]
            self.ev(u, "signup_started", start - timedelta(minutes=4), {"method": "guest_link" if kind == "guest" else "phone"})
            self.ev(u, "signup_completed", start, {"kind": kind, "method": "guest_link" if kind == "guest" else "phone"})
            if rng.random() < 0.85:
                self.ev(u, "onboarding_completed", start + timedelta(minutes=3), {"steps_skipped": rng.randint(0, 2)})
                self.ev(u, "taste_picked", start + timedelta(minutes=2), {"count": rng.randint(3, 8)})
                self.ev(u, "consent_given", start + timedelta(minutes=1), {"type": "notifications"})
                self.ev(u, "allergy_set", start + timedelta(minutes=2), {"has_any": rng.random() < 0.4})
            keep = rng.uniform(0.25, 0.8)  # how often this person comes back
            d = start
            while d < self.now:
                if d == start or rng.random() < keep * (0.97 ** ((d - start).days)):
                    self.session(u, d.replace(hour=rng.choice([7, 12, 16, 18, 19, 20, 21])) + timedelta(minutes=rng.randint(0, 59)))
                d += timedelta(days=1)

    def session(self, u: str, t: datetime) -> None:
        rng = self.rng
        sid = uid("session", u, t.isoformat())
        area = rng.choice(self.areas)
        ctx = {"session_id": sid, "city_id": self.city, "area_id": area}
        self.ev(u, "app_opened", t, {"cold_start": rng.random() < 0.6}, **ctx, screen="tonight")
        feed = rng.choice(["events_tonight", "new_this_week", "for_you", "this_weekend", "right_now"])
        self.ev(u, "feed_viewed", t + timedelta(seconds=5), {"feed": feed}, **ctx, screen="tonight")
        picks = rng.sample(self.places, 4)
        for i, (p, _a, _c) in enumerate(picks):
            self.ev(u, "card_impression", t + timedelta(seconds=8 + i), {"feed": feed, "position": i, "target": "place"},
                    **ctx, place_id=p, screen="tonight")
        if rng.random() < 0.7:
            p = picks[rng.randrange(4)][0]
            self.ev(u, "card_tapped", t + timedelta(seconds=20), {"feed": feed, "position": 1, "target": "place"},
                    **ctx, place_id=p, screen="tonight")
            self.ev(u, "place_viewed", t + timedelta(seconds=21), {"from": "feed"}, **ctx, place_id=p, screen="place")
            if rng.random() < 0.25:
                self.ev(u, "place_saved", t + timedelta(seconds=40), {"target": "place"}, **ctx, place_id=p, screen="place")
            if rng.random() < 0.2:
                self.ev(u, "outbound_link_tapped", t + timedelta(seconds=50), {"kind": "venue_site", "affiliate": False},
                        **ctx, place_id=p, screen="place")
        if rng.random() < 0.35:
            self.ask(u, t + timedelta(minutes=2), ctx)
        if rng.random() < 0.1:
            self.ev(u, "map_opened", t + timedelta(minutes=3), {}, **ctx, screen="map")

    def ask(self, u: str, t: datetime, ctx: dict) -> None:
        rng = self.rng
        run = uid("run", u, t.isoformat())
        level = rng.choices([1, 2, 3], [70, 25, 5])[0]
        shown = rng.choice([0, 2, 3, 5, 6]) if level == 1 else rng.choice([0, 1, 3])
        tapped = shown > 0 and rng.random() < 0.62
        cost = {1: 300, 2: 9000, 3: 30000}[level] + rng.randint(0, 400)
        self.agent_runs.append({
            "id": run, "agent": "finder", "user_id": u, "trigger": "ask", "level_used": level,
            "model_tiers": ["small"] if level == 1 else ["small", "large"], "tokens_in": 800 * level,
            "tokens_out": 120 * level, "tool_calls": level, "cost_micro_usd": cost, "latency_ms": 400 * level + rng.randint(0, 900),
            "outcome": "answered" if shown else "no_result", "prompt_version": "finder-v1",
            "started_at": iso(t), "created_at": iso(t),
            # Planted on purpose: a venue name and an area typed by the person, and a diet. The export keeps
            # only the fixed words and bands.
            "parsed_intent": {"topic": "going_out", "intent": rng.choice(["venue", "food", "event"]),
                              "categories": [rng.choice(["food", "drinks", "nightlife"])], "venueName": "Mama Oliech",
                              "area": "near Amani's flat", "when": {"kind": "tonight", "partOfDay": "evening"},
                              "budgetMaxKes": rng.choice([800, 2500, 5000, 9000]), "partySize": rng.randint(1, 9),
                              "diet": ["halal"] if rng.random() < 0.2 else [], "language": "en"}})
        self.ask_texts.append({"run_id": run, "body": "rooftop for 6 near Amani, call me on +254000100001"})
        self.ev(u, "ask_submitted", t, {"mode": rng.choice(["text", "text", "voice"]), "run_id": run}, **ctx, screen="ask")
        self.ev(u, "ask_level_used", t + timedelta(seconds=1), {"run_id": run, "level": level}, **ctx, screen="ask",
                platform="android")
        if shown:
            self.ev(u, "ask_results_shown", t + timedelta(seconds=3), {"run_id": run, "count": shown, "level": level},
                    **ctx, screen="ask")
            if tapped:
                self.ev(u, "ask_result_tapped", t + timedelta(seconds=9), {"run_id": run, "position": 0, "label": "verified"},
                        **ctx, screen="ask", place_id=rng.choice(self.places)[0])
        else:
            self.ev(u, "ask_no_result", t + timedelta(seconds=3), {"run_id": run}, **ctx, screen="ask")

    def plan_events(self) -> None:
        for pid, org, created, _status, area in self.q(
                "select id::text, organiser_id::text, created_at, status, area_id::text from public.plans"):
            ctx = {"plan_id": pid, "city_id": self.city, "area_id": area}
            self.ev(org, "plan_created", created, {"kind": "plan", "from": "crew", "occasion": "dinner"}, **ctx,
                    screen="plan")
            self.ev(org, "invite_sent", created + timedelta(minutes=2), {"channel": "whatsapp", "count": 5}, **ctx,
                    screen="plan")
            for (m,) in self.q("select user_id::text from public.plan_members where plan_id = %s and role <> 'organiser'",
                               (pid,)):
                self.ev(m, "invite_opened", created + timedelta(minutes=self.rng.randint(3, 90)), {"channel": "whatsapp"},
                        **ctx, screen="plan")
            for m, a in self.q("select user_id::text, answer from public.plan_availability where plan_id = %s", (pid,)):
                self.ev(m, "availability_answered", created + timedelta(minutes=30), {"answer": a}, **ctx, screen="plan")
        for pid, u, v, via, at in self.q("select plan_id::text, user_id::text, value, via, cast_at from public.votes"):
            self.ev(u, "vote_cast", at, {"value": v, "via": via}, plan_id=pid, city_id=self.city, screen="plan/vote")
        for pid, how, at, org in self.q("""select r.plan_id::text, r.locked_how, r.created_at, p.organiser_id::text
                                           from public.plan_results r join public.plans p on p.id = r.plan_id"""):
            self.ev(org, "plan_locked", at, {"how": how, "tilly_pick_won": False}, plan_id=pid, city_id=self.city)
        for _b, pid, u, route, at, state in self.q("""select id::text, plan_id::text, requested_by::text, route, created_at,
                                                     state from public.bookings"""):
            self.ev(u, "booking_requested", at, {"route": route, "attempt": 1}, plan_id=pid, city_id=self.city)
            if state in ("confirmed", "completed"):
                self.ev(u, "booking_confirmed", at + timedelta(minutes=12), {"route": route, "minutes_to_reply": 12},
                        plan_id=pid, city_id=self.city)
        for _t, u, lvl, at in self.q("select id::text, author_id::text, verification_level, created_at from public.takes"
                                    " where author_id is not null"):
            self.ev(u, "review_posted", at, {"level": lvl, "has_photo": False, "mode": "text"}, city_id=self.city)

    def data_ops(self) -> None:
        rng = self.rng
        curator = self.staff.get("curator")
        cands, queue, spots, runs = [], [], [], []
        for day in range(DAYS):
            d = self.now - timedelta(days=DAYS - day)
            for s in self.sources:
                runs.append({"id": uid("drun", s, day), "source_id": s, "started_at": iso(d), "finished_at": iso(d + timedelta(minutes=9)),
                             "fetched": rng.randint(20, 80), "new_count": rng.randint(0, 6), "changed": rng.randint(0, 9),
                             "errors": rng.choice([0, 0, 0, 1]), "cost_micro_usd": rng.randint(0, 20000)})
            for i in range(rng.randint(10, 18)):
                cid = uid("cand", day, i)
                src = rng.choice(self.sources)
                conf = round(rng.uniform(0.4, 0.99), 2)
                decision = "auto_published" if conf >= 0.9 else ("held" if conf < 0.6 else "queued")
                if decision == "queued" and rng.random() < 0.1:
                    decision = "rejected"
                at = d + timedelta(hours=rng.randint(0, 20))
                cands.append({"id": cid, "kind": rng.choice(["place", "event", "event", "venue_change"]), "source_id": src,
                              "fetched_at": iso(at), "confidence": conf, "decision": decision, "created_at": iso(at),
                              # Planted: what a page might say. Never exported.
                              "fields": {"name": "Wanjiru's pop-up", "phone": "+254000100002", "lat": -1.2921},
                              "evidence": {"quote": "call Wanjiru on +254000100002"}})
                if decision in ("queued", "rejected"):
                    waited = rng.randint(20, 600)
                    queue.append({"id": uid("vq", cid), "candidate_id": cid, "reason_codes": ["mid_confidence"],
                                  "urgent": rng.random() < 0.2, "due_by": iso(at + timedelta(hours=12)),
                                  "state": "decided", "decision": "reject" if decision == "rejected" else
                                  rng.choice(["publish", "publish", "edit_publish", "reject", "merge"]),
                                  "decided_by": curator, "decided_at": iso(at + timedelta(minutes=waited)),
                                  "created_at": iso(at)})
                if decision == "auto_published" and rng.random() < 0.3:
                    spots.append({"id": uid("spot", cid), "item_table": "places", "item_id": rng.choice(self.places)[0],
                                  "source_id": src, "sampled_at": iso(at + timedelta(days=1)), "checked_by": curator,
                                  "correct": rng.random() < 0.9, "error_type": None})
        self.ins("discovery_runs", runs)
        self.ins("candidates", cands)
        self.ins("verification_queue", queue)
        self.ins("spot_checks", spots)
        reports = [{"id": uid("fr", i), "user_id": rng.choice(self.users)[0], "target_table": "places",
                    "target_id": rng.choice(self.places)[0], "field": "hours", "claim": "wrong_hours",
                    "trust_weight": 0.5, "created_at": iso(self.now - timedelta(days=rng.randint(1, 30)))} for i in range(14)]
        self.ins("field_reports", reports)
        changes = [{"id": uid("vc", i), "place_id": self.places[i * 7][0], "city_id": self.city,
                    "type": rng.choice(["opening", "new_menu", "closure_temporary", "renovation"]),
                    "effective_date": str((self.now - timedelta(days=rng.randint(0, 40))).date()),
                    "source_id": rng.choice(self.sources), "confidence": 0.8, "evidence": {}} for i in range(12)]
        self.ins("venue_changes", changes)
        takedowns = []
        for i, late in enumerate([False, False, True]):
            got = self.now - timedelta(days=10 - 3 * i, hours=4)
            takedowns.append({"id": uid("td", i), "channel": "email", "scope": "item", "targets": [],
                              "received_at": iso(got), "due_at": iso(got + timedelta(hours=24)),
                              "hidden_at": iso(got + timedelta(hours=30 if late else 5)), "state": "removed",
                              "requester_contact_enc": None})
        self.ins("takedown_requests", takedowns)
        for i in range(4):  # some listing history: price and status changes by the open-data loader
            p = self.places[i * 11][0]
            with self.conn.cursor() as cur:
                cur.execute("select set_config('tonightly.source', (select key from public.sources where type = 'dataset'"
                            " order by key limit 1), true)")
                cur.execute("update public.places set price_band = least(4, coalesce(price_band, 1) + 1) where id = %s", (p,))
        with self.conn.cursor() as cur:
            cur.execute("update public.events set status = 'cancelled' where id = any(%s::uuid[])", (self.event_ids[:3],))

    def money_and_messages(self) -> None:
        rng = self.rng
        services = {"model_provider": 1_500_000, "web_search": 600_000, "whatsapp": 900_000, "sms": 400_000,
                    "vendor_data": 500_000}
        rows = []
        for day in range(DAYS):
            d = (self.now - timedelta(days=DAYS - day)).date()
            for s, cap in services.items():
                spend = int(cap * rng.uniform(0.1, 0.8))
                rows.append({"day": str(d), "service": s, "spend_micro_usd": spend, "cap_micro_usd": cap,
                             "breaker_state": "warn_70" if spend > 0.7 * cap else "ok"})
        self.ins("budget_days", rows)
        notes = []
        for i in range(160):
            u = rng.choice(self.users)[0]
            at = self.now - timedelta(days=rng.randint(0, DAYS - 1), hours=rng.randint(0, 20))
            state = rng.choices(["delivered", "opened", "suppressed"], [60, 25, 15])[0]
            notes.append({"id": uid("n", i), "user_id": u, "type": rng.choice(["thursday_plan", "review_nudge", "new_opening_nearby"]),
                          "channel": "push", "state": state, "suppression_reason": "limit" if state == "suppressed" else None,
                          "payload": {"title": "Amani, 3 ideas for Saturday"}, "created_at": iso(at)})
        self.ins("notifications", notes)
        weeks = sorted({(self.now - timedelta(days=d)).date() - timedelta(days=(self.now - timedelta(days=d)).weekday())
                        for d in range(0, DAYS, 7)})
        self.ins("demand_signals", [{"area_id": a, "category": c, "week": str(w), "unanswered_asks": rng.randint(0, 30),
                                     "saves_without_supply": rng.randint(0, 10), "booking_failures": rng.randint(0, 3),
                                     "example_intents": ["kids birthday venue"]}
                                    for a in self.areas[:5] for c in ("food", "family") for w in weeks])
        # Planted: words in the Plan chat and a booking note.
        with self.conn.cursor() as cur:
            cur.execute("update public.bookings set notes = 'Ask for Kevin, +254000100013' where notes = '' or notes is null")

    def write_events(self) -> None:
        recent: dict[str | None, list[dict]] = {}
        old: list[tuple[str | None, dict]] = []
        cutoff = self.now - timedelta(days=6, hours=20)
        for u, e in self.events:
            if datetime.fromisoformat(e["occurred_at"].replace("Z", "+00:00")) >= cutoff:
                recent.setdefault(u, []).append(e)
            else:
                old.append((u, e))
        sender = dict(self.q("select key, value ->> 'from' from jsonb_each(private.tracking_plan())"))
        with self.conn.cursor() as cur:
            for u, all_evs in recent.items():
                # As the API would: a phone's batch as 'client', what the API and worker did as 'server'.
                for who in ("client", "server"):
                    evs = [e for e in all_evs if sender[e["name"]] == who]
                    for i in range(0, len(evs), 50):
                        cur.execute("select private.track_events(%s, %s::jsonb, %s)", (u, json.dumps(evs[i:i + 50]), who))
                        res = cur.fetchone()[0]
                        if res["rejected"]:
                            raise RuntimeError(f"fixture events refused: {res}")
                        self.counts["events_raw (through track_events)"] = (
                            self.counts.get("events_raw (through track_events)", 0) + res["accepted"])
            cur.execute("select private.ensure_events_raw_partitions(1)")
            cur.executemany("""
              insert into public.events_raw (id, pseudo_user_id, session_id, name, occurred_at, platform, city_id, area_id,
                                             screen, place_id, event_id, plan_id, properties, created_at)
              values (%s, private.pseudonym_of(%s), %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)""",
                [(e["id"], u, e.get("session_id"), e["name"], e["occurred_at"], e["platform"], e.get("city_id"),
                  e.get("area_id"), e.get("screen"), e.get("place_id"), e.get("event_id"), e.get("plan_id"),
                  json.dumps(e["properties"]), e["occurred_at"]) for u, e in old])
            self.counts["events_raw (older, direct)"] = len(old)

    def run(self) -> dict[str, int]:
        self.agent_runs: list[dict] = []
        self.ask_texts: list[dict] = []
        self.load_world()
        self.sessions()
        self.plan_events()
        self.ins("agent_runs", self.agent_runs)
        self.ins("ask_texts", self.ask_texts)
        self.data_ops()
        self.money_and_messages()
        self.write_events()
        return self.counts


def generate(conninfo: str, now: datetime | None = None) -> dict[str, int]:
    with psycopg.connect(conninfo) as conn:
        db = conn.execute("select current_database()").fetchone()[0]
        if not db.startswith("tonightly_b32"):
            raise SystemExit(f"refusing to write activity into {db}: only tonightly_b32* test databases")
        when = now or conn.execute("select date_trunc('minute', now())").fetchone()[0]
        counts = Activity(conn, when).run()
        conn.commit()
        return counts


def today() -> date:
    return datetime.now(UTC).date()
