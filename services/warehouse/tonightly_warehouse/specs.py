"""What the warehouse takes from `wh_export`, and how deletions reach each table.

Every table here is a view in the migration `…_b32_warehouse.sql`. `key` identifies one row (the
lake keeps every version of it, one per `_changed_at`). The other fields say which columns name a
person (pseudonymous), a place, an event or a source, so account deletion and purge by source can
find the rows to remove.
"""

from __future__ import annotations

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Table:
    name: str
    key: tuple[str, ...]
    # Columns whose person the row is about: the row goes when that account is deleted.
    owners: tuple[str, ...] = ()
    # Columns that mention a person in passing (the organiser of a Plan, the curator of a decision):
    # the ID is blanked when that account is deleted, the row stays.
    mentions: tuple[str, ...] = ()
    place: str | None = None
    event: str | None = None
    source: str | None = None
    # Removed with a purge of their source (plan/02 section 14 and the B08 purge).
    purged_with_source: bool = False
    # Old versions of a listing that a purge of one of its sources removes (B08 deletes the history).
    listing_history_of: str | None = None
    # Keep rows this many days in the lake; None keeps them forever (plan/02 section 13).
    keep_days: int | None = None
    # True: rows older than keep_days go even if they are the newest version (the database dropped them long
    # before). False: only versions a newer version replaced go; the row the database still holds stays.
    prune_all: bool = False
    # A delete in the app undoes the row (unsave, unfollow, leave a Plan). Each night the lake marks rows the
    # database no longer has as gone, but only while the parent still exists (when a Plan is deleted after 12
    # months, its votes stay in the warehouse as history). (parent column, parent table) or None.
    undo: bool = False
    undo_parent: tuple[str, str] | None = None
    # When a row is gone, its earlier versions go too (a withdrawn consent: the profile is not kept as history).
    forget_on_undo: bool = False
    time_col: str = "_changed_at"
    reference: bool = False
    notes: str = field(default="", compare=False)


TABLES: tuple[Table, ...] = (
    # People
    Table("users", ("user_pid",), owners=("user_pid",)),
    Table("consents", ("id",), owners=("user_pid",)),
    Table("staff_roles", ("user_pid", "role"), owners=("user_pid",), undo=True),
    # Undo: turning personalisation off takes the profile out of the export, so it leaves the current table.
    Table("taste_profiles", ("user_pid",), owners=("user_pid",), keep_days=366, undo=True, forget_on_undo=True),
    Table("follows", ("follower_pid", "followed_pid"), owners=("follower_pid", "followed_pid"), undo=True),
    # Crews and Plans
    Table("crews", ("id",)),
    Table("crew_members", ("crew_id", "user_pid"), owners=("user_pid",), undo=True, undo_parent=("crew_id", "crews")),
    Table("plans", ("id",), mentions=("organiser_pid",)),
    Table("plan_members", ("plan_id", "user_pid"), owners=("user_pid",), undo=True, undo_parent=("plan_id", "plans")),
    Table("pitches", ("id",), mentions=("pitched_by_pid",), place="place_id", event="event_id"),
    Table("votes", ("pitch_id", "user_pid"), owners=("user_pid",), undo=True, undo_parent=("plan_id", "plans")),
    Table("plan_results", ("id",)),
    # Bookings and payments
    Table("bookings", ("id",), mentions=("requested_by_pid",), place="place_id"),
    Table("booking_events", ("seq",)),
    Table("booking_messages", ("id",)),
    Table("payment_intents", ("id",), mentions=("payer_pid",), keep_days=7 * 366, prune_all=True,
          time_col="created_at"),
    # Takes and social
    Table("takes", ("id",), owners=("author_pid",), place="place_id", event="event_id"),
    Table("take_reactions", ("take_id", "user_pid", "kind"), owners=("user_pid",), undo=True,
          undo_parent=("take_id", "takes")),
    Table("visits", ("id",), owners=("user_pid",), place="place_id", event="event_id"),
    Table("saves", ("id",), owners=("user_pid",), place="place_id", event="event_id", undo=True),
    Table("notifications", ("id",), owners=("user_pid",), keep_days=731, prune_all=True),
    # Listings
    Table("places", ("id",), place="id", listing_history_of="id"),
    Table("places_history", ("history_id",), place="place_id", listing_history_of="place_id"),
    Table("events", ("id",), event="id", place="place_id", listing_history_of="id"),
    Table("events_history", ("history_id",), event="event_id", listing_history_of="event_id"),
    Table("place_field_values", ("id",), place="place_id", source="source_id", purged_with_source=True),
    Table("place_ratings_external", ("id",), place="place_id", source="source_id", purged_with_source=True),
    Table("menu_items", ("id",), place="place_id"),
    Table("deals", ("id",), place="place_id", source="source_id", purged_with_source=True),
    Table("event_sources", ("id",), event="event_id", source="source_id", purged_with_source=True),
    Table("venue_changes", ("id",), place="place_id", source="source_id", purged_with_source=True),
    Table("venue_claims", ("id",), place="place_id"),
    Table("venue_messaging_optins", ("id",), place="place_id"),
    Table("sources", ("id",)),
    Table("sources_history", ("history_id",)),
    Table("place_tags", ("place_id", "tag_id"), place="place_id", undo=True, undo_parent=("place_id", "places")),
    # B46 buzz: outside signals as counts (no link, no account fingerprint), purged with their source.
    Table("buzz_observations", ("id",), place="place_id", event="event_id", source="source_id",
          purged_with_source=True),
    # Data operations
    Table("candidates", ("id",), source="source_id", purged_with_source=True),
    Table("verification_queue", ("id",), mentions=("decided_by_pid",)),
    Table("spot_checks", ("id",), source="source_id"),
    Table("field_reports", ("id",)),
    Table("discovery_runs", ("id",), source="source_id"),
    Table("takedown_requests", ("id",)),
    Table("purge_runs", ("id",)),
    Table("demand_signals", ("area_id", "category", "week")),
    # Tilly and costs
    Table("agent_runs", ("id",), mentions=("user_pid",)),
    Table("agent_tool_calls", ("id",)),
    Table("budget_days", ("day", "service")),
    # Tracked events: 24 months of rows, then daily totals only (plan/02 fact_interaction).
    Table("events_raw", ("id", "occurred_at"), owners=("user_pid",), place="place_id", event="event_id",
          keep_days=731, prune_all=True, time_col="occurred_at"),
    Table("tracking_plan", ("name",), reference=True, undo=True),
    # Reference
    Table("cities", ("id",), reference=True),
    Table("areas", ("id",), reference=True),
    Table("categories", ("id",), reference=True),
    Table("tags", ("id",), reference=True),
    # Proof outside the database
    Table("audit_anchors", ("id",)),
)

BY_NAME = {t.name: t for t in TABLES}

# Names a privacy scan allows in a `name` or `label` column: public words, not people.
REFERENCE_TEXT_COLUMNS = {
    ("cities", "name"), ("areas", "name"), ("categories", "name"), ("tags", "label"),
    ("dim_city", "name"), ("dim_area", "name"), ("dim_category", "name"), ("dim_tag", "label"),
    ("events_raw", "name"), ("tracking_plan", "name"), ("fact_interaction", "event_name"),
    ("agg_interaction_daily", "event_name"),
}
