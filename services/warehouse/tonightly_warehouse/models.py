"""Dimensions, facts and marts (plan/02 section 13), as DuckDB SQL over the landing files.

`raw_<table>`: every exported version of a row (exact repeats from the export overlap removed).
`cur_<table>`: the newest version of each row.
`{now}` is the run's clock; `{cutoff_day}` the first day whose tracked events are still rows (24 months).
Dates are local: each city's time zone, Africa/Nairobi when the row has no city. Weeks start on Monday, Nairobi
time (the scorecard's week).

Each model has a grain (the columns that make one row); the checks prove it holds.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Model:
    name: str
    grain: tuple[str, ...]
    sql: str
    publish: bool = False  # a mart the product reads back from Postgres


LOCAL = "coalesce((select time_zone from cur_cities c where c.id = {city}), 'Africa/Nairobi')"


def local_date(ts: str, city: str | None = "city_id") -> str:
    tz = LOCAL.format(city=city) if city else "'Africa/Nairobi'"
    return f"cast(timezone({tz}, {ts}) as date)"


def local_week(ts: str) -> str:
    return f"cast(date_trunc('week', timezone('Africa/Nairobi', cast({ts} as timestamptz))) as date)"


WEEK_NOW = local_week("{now}")
wk_now = WEEK_NOW


MODELS: list[Model] = [
    # Dimensions ------------------------------------------------------------------------------------
    Model("dim_date", ("date",), """
        select d::date as date, year(d) as year, month(d) as month, weekofyear(d) as iso_week,
               cast(date_trunc('week', d) as date) as week_start, isodow(d) as weekday, isodow(d) >= 6 as is_weekend,
               h.name is not null as is_public_holiday, h.name as holiday_name,
               coalesce(s.in_term, false) as in_school_term
        from range(date '2026-01-01', cast({now} as date) + interval 400 day, interval 1 day) t(d)
        left join ke_holidays h on h.date = d::date
        left join ke_school s on s.date = d::date"""),
    Model("dim_time_band", ("hour",), """
        select h as hour,
               case when h between 6 and 10 then 'morning' when h between 11 and 14 then 'lunch'
                    when h between 15 and 18 then 'after_work' when h between 19 and 21 then 'evening'
                    else 'late' end as time_band
        from range(0, 24) t(h)"""),
    Model("dim_city", ("city_id",), """
        select id as city_id, slug, name, country, time_zone, currency, launched, launched_on from cur_cities"""),
    Model("dim_area", ("area_id",), """
        select id as area_id, city_id, slug, name, status, priority from cur_areas"""),
    Model("dim_category", ("category_id",), """
        select id as category_id, slug, parent_id, name, is_top_level from cur_categories"""),
    Model("dim_tag", ("tag_id",), """
        select id as tag_id, slug, label, tag_group, status from cur_tags"""),
    # Versions of a place: the old rows from places_history and each current row seen by an export.
    Model("dim_place", ("place_id", "valid_from"), """
        with v as (
          select place_id, coalesce(valid_from, _changed_at) as valid_from, city_id, area_id, category, subcategory,
                 status, listing_status, price_band, price_per_head_minor, booking_method, group_capacity, age_limit,
                 opens_on, confidence, is_claimed, first_seen, last_seen, last_verified, has_phone, has_whatsapp,
                 has_website, has_hours, has_description
          from raw_places_history
          union
          select id, _changed_at, city_id, area_id, category, subcategory, status, listing_status, price_band,
                 price_per_head_minor, booking_method, group_capacity, age_limit, opens_on, confidence, is_claimed,
                 first_seen, last_seen, last_verified, has_phone, has_whatsapp, has_website, has_hours, has_description
          from raw_places),
        one as (select * from v qualify row_number() over (partition by place_id, valid_from order by last_seen desc nulls last) = 1)
        select md5(place_id::varchar || valid_from::varchar) as place_version_key, place_id, valid_from,
               lead(valid_from) over w as valid_to, lead(valid_from) over w is null as is_current, * exclude (place_id, valid_from)
        from one window w as (partition by place_id order by valid_from)"""),
    Model("dim_event", ("event_id", "valid_from"), """
        with v as (
          select event_id, coalesce(valid_from, _changed_at) as valid_from, changed_role, series_id, city_id, place_id,
                 category, starts_at, ends_at, status, listing_status, label, confidence, price_from_minor, currency,
                 age_limit, has_ticket_url, has_affiliate, first_seen, last_checked
          from raw_events_history
          union
          select id, _changed_at, null, series_id, city_id, place_id, category, starts_at, ends_at, status,
                 listing_status, label, confidence, price_from_minor, currency, age_limit, has_ticket_url,
                 has_affiliate, first_seen, last_checked
          from raw_events),
        one as (select * from v qualify row_number() over (partition by event_id, valid_from order by changed_role nulls last) = 1)
        select md5(event_id::varchar || valid_from::varchar) as event_version_key, event_id, valid_from,
               lead(valid_from) over w as valid_to, lead(valid_from) over w is null as is_current,
               * exclude (event_id, valid_from)
        from one window w as (partition by event_id order by valid_from)"""),
    Model("dim_source", ("source_id", "valid_from"), """
        with v as (
          select source_id, coalesce(valid_from, _changed_at) as valid_from, type, risk_tier, reliability,
                 licence_class, opted_out, paused from raw_sources_history
          union
          select id, _changed_at, type, risk_tier, reliability, licence_class, opted_out, paused from raw_sources),
        one as (select * from v qualify row_number() over (partition by source_id, valid_from order by reliability) = 1)
        select source_id, valid_from, lead(valid_from) over w as valid_to, lead(valid_from) over w is null as is_current,
               * exclude (source_id, valid_from),
               exists (select 1 from ledger l where l.kind = 'purge' and l.target_id = one.source_id) as purged
        from one window w as (partition by source_id order by valid_from)"""),
    Model("dim_user", ("user_pid", "valid_from"), """
        with one as (select * from raw_users
                     qualify row_number() over (partition by user_pid, _changed_at order by kind) = 1)
        select user_pid, _changed_at as valid_from, lead(_changed_at) over w as valid_to,
               lead(_changed_at) over w is null as is_current, kind, status, city_id, language, persona, home_area_id,
               signup_date, cast(date_trunc('week', signup_date) as date) as signup_week, declared_18_plus,
               personalisation_on, consent_location, consent_notifications, consent_marketing,
               consent_whatsapp_reminders, hidden_from_search,
               exists (select 1 from cur_staff_roles s where s.user_pid = one.user_pid) as is_staff
        from one window w as (partition by user_pid order by _changed_at)"""),
    Model("dim_crew", ("crew_id",), """
        with m as (select crew_id, count(*) as member_count from cur_crew_members group by 1)
        select id as crew_id, city_id, coalesce(m.member_count, 0) as member_count,
               case when coalesce(m.member_count, 0) <= 3 then '2_3' when m.member_count <= 6 then '4_6' when m.member_count <= 10 then '7_10'
                    else '11_plus' end as size_band,
               cast(date_diff('day', created_at, {now}) / 7 as integer) as age_weeks, deleted_at is not null as deleted
        from cur_crews c left join m on m.crew_id = c.id"""),
    Model("dim_occasion", ("occasion",), """
        select distinct coalesce(occasion, 'none') as occasion from cur_plans"""),
    Model("dim_route", ("route",), """
        select * from (values ('whatsapp', 'Tilly asks the venue on WhatsApp'), ('self_whatsapp', 'The organiser sends it'),
                              ('call_self', 'The organiser calls'), ('walk_in', 'Walk in'), ('tickets', 'Buy tickets'),
                              ('human', 'The booking desk'), ('partner', 'A booking partner')) t(route, label)"""),
    Model("dim_model_tier", ("model_tier",), """
        select distinct unnest(model_tiers) as model_tier from cur_agent_runs where model_tiers is not null"""),

    # Facts -----------------------------------------------------------------------------------------
    Model("fact_place_field_change", ("place_id", "field", "changed_at", "value_hash"), """
        with seen as (
          select place_id, field, source_id, value_hash, value_kind, min(coalesce(fetched_at, _changed_at)) as seen_at
          from raw_place_field_values group by all),
        seq as (select *, lag(value_hash) over w as old_hash, lag(value_kind) over w as old_kind
                from seen window w as (partition by place_id, field order by seen_at, value_hash))
        select place_id, field, source_id, seen_at as changed_at, value_hash,
               coalesce(old_kind, 'none') as old_value_class, value_kind as new_value_class
        from seq where old_hash is distinct from value_hash"""),
    Model("fact_event_status_change", ("event_id", "changed_at"), """
        with s as (select event_id, valid_from, status, starts_at, changed_role,
                          lag(status) over (partition by event_id order by valid_from) as prev from dim_event)
        select event_id, valid_from as changed_at, prev as from_status, status as to_status,
               coalesce(changed_role, 'export') as detected_by,
               round(date_diff('minute', valid_from, starts_at) / 60.0, 1) as hours_before_start
        from s where prev is not null and prev <> status"""),
    Model("fact_venue_change", ("venue_change_id",), """
        select id as venue_change_id, place_id, city_id, type, effective_date, source_id, confidence, created_at
        from cur_venue_changes"""),
    Model("fact_price_seen", ("target_kind", "target_id", "item", "seen_on", "price_minor"), """
        select distinct 'place' as target_kind, place_id as target_id, 'menu_item:' || id::varchar as item,
               cast(_changed_at as date) as seen_on, price_minor, currency
        from raw_menu_items where price_minor is not null
        union
        select distinct 'event', id, 'ticket_from', cast(_changed_at as date), price_from_minor, currency
        from raw_events where price_from_minor is not null
        union
        select distinct 'place', id, 'per_head', cast(_changed_at as date), price_per_head_minor, null
        from raw_places where price_per_head_minor is not null"""),
    Model("fact_rating_snapshot", ("place_id", "source_id", "month"), """
        select place_id, source_id, cast(date_trunc('month', as_of) as date) as month,
               arg_max(rating, as_of) as rating, arg_max(rating_count, as_of) as rating_count
        from raw_place_ratings_external group by all"""),
    Model("fact_discovery_item", ("candidate_id",), """
        select c.id as candidate_id, c.source_id, c.kind, c.confidence, c.decision, q.decision as queue_decision,
               q.state as queue_state, c.created_at, cast(timezone('Africa/Nairobi', c.created_at) as date) as date,
               case when c.decision = 'auto_published' then 0
                    when q.decision in ('publish', 'edit_publish') then date_diff('minute', c.created_at, q.decided_at)
               end as minutes_to_live,
               q.decision = 'edit_publish' as corrected_later
        from cur_candidates c
        left join (select * from cur_verification_queue
                   qualify row_number() over (partition by candidate_id order by created_at desc, id desc) = 1) q
          on q.candidate_id = c.id"""),
    Model("fact_verification", ("queue_id",), """
        select q.id as queue_id, q.candidate_id, c.source_id, c.kind, q.reason_codes, q.urgent, q.decision,
               q.decided_by_pid as staff_pid, q.created_at, q.decided_at,
               date_diff('minute', q.created_at, q.decided_at) as minutes_waited, q.decided_at <= q.due_by as within_due
        from cur_verification_queue q left join cur_candidates c on c.id = q.candidate_id
        where q.state = 'decided'"""),
    Model("fact_interaction", ("event_row_id", "occurred_at"), f"""
        select e.id as event_row_id, e.user_pid, e.session_id, e.name as event_name, e.sent_by, e.occurred_at,
               {local_date('e.occurred_at', 'e.city_id')} as date,
               hour(timezone({LOCAL.format(city='e.city_id')}, e.occurred_at)) as local_hour,
               e.platform, e.app_version, e.city_id, e.area_id, e.screen, e.place_id, e.event_id, e.plan_id,
               e.properties
        from (select * from raw_events_raw qualify row_number() over (partition by id, occurred_at order by _changed_at) = 1) e
        where {local_date('e.occurred_at', 'e.city_id')} >= {{cutoff_day}}"""),
    Model("agg_interaction_daily", ("date", "city_id", "event_name", "platform"), """
        with fresh as (
          select date, city_id, event_name, platform, count(*) as events, count(distinct user_pid) as users
          from fact_interaction group by all),
        kept as (select * from agg_interaction_daily_kept where date < {cutoff_day})
        select * from fresh union all select * from kept"""),
    Model("fact_ask", ("run_id",), """
        with ev as (
          select properties->>'run_id' as run_id,
                 max(case when event_name = 'ask_results_shown' then try_cast(properties->>'count' as integer) end) as shown,
                 bool_or(event_name = 'ask_result_tapped') as tapped, bool_or(event_name = 'ask_no_result') as no_result,
                 bool_or(event_name = 'ask_clarified') as clarified, bool_or(event_name = 'ask_report_wrong') as reported,
                 any_value(case when event_name = 'ask_submitted' then properties->>'mode' end) as mode,
                 any_value(area_id) as area_id
          from fact_interaction where event_name like 'ask\\_%' escape '\\' and properties->>'run_id' is not null
          group by 1)
        select r.id as run_id, r.user_pid, r.started_at, cast(timezone('Africa/Nairobi', r.started_at) as date) as date,
               r.level_used, r.intent_topic, r.intent_kind, r.intent_categories, r.intent_when, r.intent_part_of_day,
               r.intent_party_band, r.intent_language,
               ev.area_id, coalesce(ev.mode, 'text') as mode, coalesce(ev.shown, 0) as results_shown,
               coalesce(ev.tapped, false) as tapped, coalesce(ev.shown, 0) > 0 as answered,
               coalesce(ev.no_result, false) as no_result, coalesce(ev.clarified, r.intent_clarified, false) as clarified,
               coalesce(ev.reported, false) as reported_wrong, r.cost_micro_usd, r.latency_ms, r.outcome
        from cur_agent_runs r left join ev on ev.run_id = r.id::varchar
        where r.agent = 'finder'"""),
    Model("fact_plan", ("plan_id",), """
        with m as (select plan_id, count(*) as members, count(*) filter (where state = 'in') as members_in,
                          count(*) filter (where answered_at is not null) as answered,
                          count(*) filter (where state = 'in' and answered_at is not null) as answered_in
                   from cur_plan_members group by 1),
        p as (select plan_id, count(*) as pitches, count(*) filter (where by_tilly) as tilly_pitches
              from cur_pitches group by 1),
        v as (select plan_id, count(distinct user_pid) as voters from cur_votes group by 1),
        r as (select * from cur_plan_results qualify row_number() over (partition by plan_id order by created_at desc) = 1),
        pass_on_winner as (
          select r.plan_id, count(*) filter (where vt.value = 'pass') as passes
          from r join cur_votes vt on vt.pitch_id = r.winning_pitch_id
          join cur_plan_members pm on pm.plan_id = r.plan_id and pm.user_pid = vt.user_pid and pm.state = 'in'
          group by 1),
        b as (select plan_id, bool_or(state in ('confirmed', 'completed')) as booked, count(*) as attempts
              from cur_bookings group by 1)
        select pl.id as plan_id, pl.crew_id, pl.organiser_pid, pl.kind, coalesce(pl.occasion, 'none') as occasion,
               pl.city_id, pl.area_id, pl.plan_date, pl.created_at,
               cast(timezone(coalesce((select time_zone from cur_cities c where c.id = pl.city_id), 'Africa/Nairobi'),
                             pl.created_at) as date) as created_on, pl.status,
               coalesce(m.members, 0) as members, coalesce(m.members_in, 0) as members_in,
               coalesce(m.answered, 0) as answered, coalesce(m.answered_in, 0) as answered_in,
               coalesce(v.voters, 0) as voters, coalesce(p.pitches, 0) as pitches,
               coalesce(p.tilly_pitches, 0) as tilly_pitches, r.created_at as locked_at,
               date_diff('minute', pl.created_at, r.created_at) as minutes_to_lock, r.locked_how, r.winning_pitch_id,
               wp.by_tilly as tilly_pick_won, coalesce(pw.passes, 0) > 0 as pass_on_winner,
               coalesce(b.booked, false) as booked, coalesce(b.attempts, 0) as booking_attempts,
               pl.status = 'happened' as happened, pl.anonymous_votes, pl.tilly_picks_on
        from cur_plans pl
        left join m on m.plan_id = pl.id left join p on p.plan_id = pl.id left join v on v.plan_id = pl.id
        left join r on r.plan_id = pl.id left join cur_pitches wp on wp.id = r.winning_pitch_id
        left join pass_on_winner pw on pw.plan_id = pl.id left join b on b.plan_id = pl.id"""),
    Model("fact_pitch_vote", ("pitch_id", "user_pid"), """
        select v.plan_id, v.pitch_id, v.user_pid, v.value,
               case v.value when 'love' then 1.0 when 'in' then 0.8 when 'maybe' then 0.55 else 0.0 end as value_score,
               v.via, v.cast_at, p.source as pitch_source, p.by_tilly, p.place_id, p.event_id
        from cur_votes v left join cur_pitches p on p.id = v.pitch_id"""),
    # A reply counts only after the request left (a venue's own earlier message is not a reply).
    Model("fact_booking", ("booking_id",), """
        with sent as (
          select b.id as booking_id,
                 coalesce((select min(m.created_at) from cur_booking_messages m
                           where m.booking_id = b.id and m.direction = 'outbound'),
                          (select min(e.created_at) from cur_booking_events e
                           where e.booking_id = b.id and e.to_state = 'sent'), b.created_at) as sent_at,
                 (select count(*) from cur_booking_messages m where m.booking_id = b.id) as messages
          from cur_bookings b),
        reply as (
          select s.booking_id,
                 least((select min(e.created_at) from cur_booking_events e
                        where e.booking_id = s.booking_id and e.cause = 'venue' and e.created_at >= s.sent_at),
                       (select min(m.created_at) from cur_booking_messages m
                        where m.booking_id = s.booking_id and m.direction = 'inbound' and m.created_at >= s.sent_at))
                   as first_reply_at
          from sent s)
        select b.id as booking_id, b.plan_id, b.place_id, b.attempt, b.route, b.state as outcome, b.party_size,
               b.created_at as requested_at, cast(timezone('Africa/Nairobi', b.created_at) as date) as date, s.sent_at,
               r.first_reply_at,
               date_diff('minute', s.sent_at, r.first_reply_at) as minutes_to_reply,
               b.state in ('confirmed', 'completed', 'no_show') as confirmed,
               b.state in ('declined', 'cancelled_by_venue') as declined, b.state = 'no_reply' as no_reply,
               b.route = 'human' or b.state = 'human_review' as human, s.messages,
               b.attempt > 1 as replan_used, b.deposit_asked_minor is not null as deposit_asked
        from cur_bookings b join sent s on s.booking_id = b.id join reply r on r.booking_id = b.id"""),
    Model("fact_payment", ("payment_intent_id",), """
        select id as payment_intent_id, purpose, payer_pid, plan_id, target_kind, provider, state as outcome,
               case when amount_minor < 100000 then 'under_1k' when amount_minor < 500000 then '1k_5k'
                    when amount_minor < 2000000 then '5k_20k' else '20k_plus' end as amount_band,
               currency, created_at, date_diff('second', prompt_sent_at, final_at) as seconds_to_result, failure_reason
        from cur_payment_intents"""),
    Model("fact_take", ("take_id",), """
        with r as (select take_id, count(*) as reactions, count(*) filter (where kind = 'helpful') as helpful
                   from cur_take_reactions group by 1)
        select t.id as take_id, t.place_id, t.event_id, t.author_pid, t.plan_id, t.overall, t.criteria,
               t.verification_level, t.language, t.text_length > 0 as has_text, t.text_length,
               coalesce(len(t.tags), 0) as tag_count, t.is_safety_report, t.former_user, t.created_at,
               cast(timezone('Africa/Nairobi', t.created_at) as date) as date, coalesce(r.reactions, 0) as reactions, coalesce(r.helpful, 0) as helpful
        from cur_takes t left join r on r.take_id = t.id
        where t.deleted_at is null and t.status <> 'removed'"""),
    Model("fact_notification", ("notification_id",), """
        select id as notification_id, user_pid, type, channel, state, suppression_reason, state = 'opened' as opened,
               cost_minor, created_at, cast(timezone('Africa/Nairobi', created_at) as date) as date
        from cur_notifications where created_at >= {now} - interval 731 day"""),
    Model("fact_agent_run", ("run_id",), """
        select id as run_id, agent, user_pid, plan_id, trigger, level_used, model_tiers, tokens_in, tokens_out, tool_calls,
               cost_micro_usd, latency_ms, outcome, prompt_version, started_at,
               cast(timezone('Africa/Nairobi', started_at) as date) as date
        from cur_agent_runs"""),
    # B46 buzz (docs/product/19): outside signals per item, source, channel and local day, so we can see which
    # sources make buzz labels and tune the weights. Mentions leave out self, paid and suspect rows, as the label does.
    Model("fact_buzz_daily", ("kind", "item_id", "source_id", "channel", "day"), """
        select kind, item_id, any_value(place_id) as place_id, any_value(event_id) as event_id, source_id,
               any_value(family) as family, channel, day, count(*) as observations,
               coalesce(sum(voices) filter (where not suspect), 0) as voices,
               coalesce(sum(mentions) filter (where not suspect and not is_self and not is_paid), 0) as mentions,
               coalesce(sum(engagement) filter (where not suspect), 0) as engagement,
               count(*) filter (where is_self) as self_rows, count(*) filter (where is_paid) as paid_rows,
               count(*) filter (where suspect) as suspect_rows,
               coalesce(list_sort(list(distinct ticket_signal) filter (where ticket_signal is not null and not suspect)), []) as ticket_signals,
               max(observed_at) as newest_at
        from cur_buzz_observations group by kind, item_id, source_id, channel, day"""),
    Model("fact_cost_daily", ("day", "service"), """
        select day, service, spend_micro_usd, cap_micro_usd, breaker_state from cur_budget_days"""),
    Model("agg_demand_weekly", ("area_id", "category", "week"), """
        with a1 as (select area_id, unnest(coalesce(intent_categories, ['unknown'])) as category,
                           cast(date_trunc('week', timezone('Africa/Nairobi', started_at)) as date) as week, no_result, user_pid
                    from fact_ask where area_id is not null),
        asks as (
          select area_id, category, week, count(*) filter (where no_result) as unanswered,
                 count(distinct user_pid) filter (where no_result) as users
          from a1 group by all),
        sig as (select area_id, category, week, unanswered_asks, saves_without_supply, booking_failures from cur_demand_signals)
        select coalesce(s.area_id, a.area_id) as area_id, coalesce(s.category, a.category) as category,
               coalesce(s.week, a.week) as week,
               greatest(coalesce(s.unanswered_asks, 0), coalesce(a.unanswered, 0)) as unanswered_asks,
               coalesce(s.saves_without_supply, 0) as saves_without_supply,
               coalesce(s.booking_failures, 0) as booking_failures, coalesce(a.users, 0) as distinct_users,
               coalesce(a.users, 0) >= 20 as shareable
        from sig s full join asks a on a.area_id = s.area_id and a.category = s.category and a.week = s.week"""),
    Model("snap_taste_daily", ("user_pid", "date"), """
        select user_pid, cast(_changed_at as date) as date, arg_max(source, _changed_at) as source,
               arg_max(personalisation, _changed_at) as personalisation, arg_max(top_tags, _changed_at) as top_tags,
               arg_max(category_weights, _changed_at) as category_weights,
               arg_max(taste_vector, _changed_at) as taste_vector
        from raw_taste_profiles where _changed_at >= {now} - interval 366 day group by all"""),

    # Marts the product reads back --------------------------------------------------------------------
    Model("mart_quality_by_area", ("city_id", "area_id", "category"), """
        with p as (select * from dim_place where is_current and listing_status = 'live'),
        e as (select de.*, coalesce(dp.area_id, null) as area_id
              from dim_event de left join dim_place dp on dp.place_id = de.place_id and dp.is_current
              where de.is_current and de.listing_status = 'live'
                and de.starts_at between {now} and {now} + interval 14 day),
        by_area as (
          select coalesce(p.city_id, e.city_id) as city_id, coalesce(p.area_id, e.area_id) as area_id,
                 coalesce(p.category, e.category) as category,
                 count(distinct p.place_id) as live_places,
                 count(distinct p.place_id) filter (where greatest(p.last_verified, p.last_seen) >= {now} - interval 30 day) as checked_30d,
                 count(distinct p.place_id) filter (where p.has_hours) as with_hours,
                 count(distinct p.place_id) filter (where p.has_phone or p.has_whatsapp or p.has_website) as with_contact,
                 count(distinct p.place_id) filter (where p.is_claimed) as claimed,
                 count(distinct e.event_id) as live_events_14d,
                 count(distinct e.event_id) filter (where e.last_checked >= {now} - interval 48 hour) as events_checked_48h
          from p full join e on false group by all),
        merges as (select count(*) as n from fact_verification where decision = 'merge' and decided_at >= {now} - interval 30 day)
        select city_id, area_id, category, live_places, checked_30d, with_hours, with_contact, claimed,
               0 as duplicates_merged_30d, live_events_14d, events_checked_48h,
               round((checked_30d + events_checked_48h) / nullif(live_places + live_events_14d, 0), 4) as freshness_share,
               {now} as built_at
        from by_area
        union all
        select city_id, null, 'all', sum(live_places), sum(checked_30d), sum(with_hours), sum(with_contact), sum(claimed),
               (select n from merges), sum(live_events_14d), sum(events_checked_48h),
               round(sum(checked_30d + events_checked_48h) / nullif(sum(live_places + live_events_14d), 0), 4), {now}
        from by_area group by city_id""", publish=True),
    Model("mart_cost_daily", ("day", "service"), """
        with asks as (select date, count(*) as asks from fact_ask group by 1)  -- local days, as budget_days
        select c.day, c.service, c.spend_micro_usd, c.cap_micro_usd,
               round(c.spend_micro_usd / nullif(c.cap_micro_usd, 0), 4) as share_of_cap, c.breaker_state,
               a.asks,
               case when c.service in ('model_provider', 'web_search') and a.asks > 0
                    then cast(round(c.spend_micro_usd * 1000.0 / a.asks) as bigint) end as cost_per_1000_asks_micro_usd,
               {now} as built_at
        from fact_cost_daily c left join asks a on a.date = c.day
        where c.day >= cast({now} as date) - interval 120 day""", publish=True),
    # Each source's share of right answers over the last 12 weeks, pulled towards its current score
    # (10 decisions' worth) so a few items cannot swing it. An edited publish counts half right.
    Model("mart_source_reliability", ("source_id", "week"), """
        with d as (
          -- Only finished decisions: published by itself, rejected, or decided in the queue (publish, edit, reject).
          -- Items still waiting, merges and holds say nothing about whether the source was right.
          select source_id,
                 count(*) filter (where decision = 'auto_published' or queue_decision in ('publish', 'edit_publish')
                                  or decision = 'rejected' or queue_decision = 'reject') as decisions,
                 count(*) filter (where decision = 'auto_published' or queue_decision in ('publish', 'edit_publish')) as approved,
                 count(*) filter (where decision = 'rejected' or queue_decision = 'reject') as rejected,
                 count(*) filter (where decision = 'auto_published') as auto_published,
                 count(*) filter (where corrected_later) as corrections
          from fact_discovery_item where created_at >= {now} - interval 84 day group by 1),
        s as (select source_id, count(*) as spot_checks, count(*) filter (where correct) as spot_correct
              from cur_spot_checks where sampled_at >= {now} - interval 84 day group by 1),
        cur as (select source_id, reliability from dim_source where is_current)
        select cur.source_id, cast(date_trunc('week', timezone('Africa/Nairobi', {now})) as date) as week, coalesce(d.decisions, 0) as decisions,
               coalesce(d.approved, 0) as approved, coalesce(d.rejected, 0) as rejected,
               coalesce(d.auto_published, 0) as auto_published, coalesce(s.spot_checks, 0) as spot_checks,
               coalesce(s.spot_correct, 0) as spot_checks_correct, coalesce(d.corrections, 0) as corrections,
               coalesce(d.decisions, 0) + coalesce(s.spot_checks, 0) as sample_size, cur.reliability as current_reliability,
               round((coalesce(d.approved, 0) - 0.5 * coalesce(d.corrections, 0) + coalesce(s.spot_correct, 0)
                      + 10 * coalesce(cur.reliability, 0.5))
                     / (coalesce(d.decisions, 0) + coalesce(s.spot_checks, 0) + 10), 4) as proposed_reliability,
               false as applied, {now} as built_at
        from cur left join d on d.source_id = cur.source_id left join s on s.source_id = cur.source_id""", publish=True),
    Model("mart_venue_reply_time", ("place_id",), """
        select place_id, count(*) as requests, count(first_reply_at) as replies,
               round(count(first_reply_at) / count(*), 4) as reply_rate,
               quantile_cont(minutes_to_reply, 0.5) as median_reply_minutes,
               quantile_cont(minutes_to_reply, 0.9) as p90_reply_minutes,
               round(count(*) filter (where confirmed) / count(*), 4) as confirm_rate,
               max(requested_at) as last_request_at, {now} as built_at
        from fact_booking where route in ('whatsapp', 'partner') group by 1""", publish=True),
    # Each place with any activity in the last 12 weeks (or new in them), on a full grid of weeks with zeros, so
    # "the last 4 weeks" means calendar weeks. Momentum = this week's score over the 4 weeks before, plus one.
    Model("mart_place_momentum", ("place_id", "week"), f"""
        with weeks as (select {wk_now} - interval (7 * i) day as week from range(0, 12) t(i)),
        sig as (select place_id, {local_week('occurred_at')} as week,
                       count(*) filter (where event_name in ('place_viewed', 'card_tapped')) as views,
                       count(*) filter (where event_name = 'place_saved') as saves
                from fact_interaction where place_id is not null group by all),
        p as (select place_id, {local_week('created_at')} as week, count(*) as pitches
              from cur_pitches where place_id is not null group by all),
        w as (select wp.place_id, {local_week('f.locked_at')} as week, count(*) as plan_wins
              from fact_plan f join cur_pitches wp on wp.id = f.winning_pitch_id
              where wp.place_id is not null group by all),
        vi as (select place_id, {local_week('visit_date')} as week, count(*) as visits
               from cur_visits where place_id is not null group by all),
        tk as (select place_id, {local_week('created_at')} as week, count(*) as takes
               from fact_take where place_id is not null group by all),
        active as (select place_id from sig union select place_id from p union select place_id from w
                   union select place_id from vi union select place_id from tk
                   union select place_id from dim_place where is_current
                         and first_seen >= (select min(week) from weeks)),
        grid as (select a.place_id, wk.week from active a cross join weeks wk),
        scored as (
          select g.place_id, g.week, coalesce(sig.views, 0) as views, coalesce(sig.saves, 0) as saves,
                 coalesce(p.pitches, 0) as pitches, coalesce(w.plan_wins, 0) as plan_wins,
                 coalesce(vi.visits, 0) as visits, coalesce(tk.takes, 0) as takes
          from grid g
          left join sig on sig.place_id = g.place_id and sig.week = g.week
          left join p on p.place_id = g.place_id and p.week = g.week
          left join w on w.place_id = g.place_id and w.week = g.week
          left join vi on vi.place_id = g.place_id and vi.week = g.week
          left join tk on tk.place_id = g.place_id and tk.week = g.week),
        m as (select *, views + 3 * saves + 4 * pitches + 6 * plan_wins + 5 * visits + 4 * takes as score,
                     avg(views + 3 * saves + 4 * pitches + 6 * plan_wins + 5 * visits + 4 * takes)
                       over (partition by place_id order by week rows between 4 preceding and 1 preceding) as base
              from scored)
        select m.place_id, m.week, dp.city_id, dp.area_id, dp.category, m.views, m.saves, m.pitches, m.plan_wins,
               m.visits, m.takes, round(m.score / (coalesce(m.base, 0) + 1), 4) as momentum,
               dp.first_seen >= m.week and dp.first_seen < m.week + interval 7 day as new_this_week, {{now}} as built_at
        from m left join dim_place dp on dp.place_id = m.place_id and dp.is_current
        where m.week >= {wk_now} - interval 49 day
          and (m.score > 0 or (dp.first_seen >= m.week and dp.first_seen < m.week + interval 7 day))""", publish=True),
]
