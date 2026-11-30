"""`mart_funnel_weekly`: the scorecard in docs/product/13, one row per week and metric.

Weeks start on Monday, Nairobi time. Each metric is a query that returns `week`, `numerator`, `denominator` and
`value` (a share is numerator / denominator; a median or a count gives `value` directly). Targets are
copied from docs/product/13 as text, since several are ranges or "month 3" goals.

Not computable yet, and so not here: coverage against the hand-sampled "true list" (needs the
curator's weekly sample), crash-free sessions and app size (error tracking, B35), live finds later
verified (needs the finder's write-back link, B28), no-shows and false confirmations (need the
"we went" check after a booking, B20), menus with allergen data (B21's venue page).
"""

from __future__ import annotations

from dataclasses import dataclass

from .models import Model


@dataclass(frozen=True)
class Metric:
    section: str
    name: str
    unit: str  # share, count, minutes, usd, ratio
    target: str
    sql: str


WEEK = "cast(date_trunc('week', timezone('Africa/Nairobi', cast({col} as timestamptz))) as date)"


def wk(col: str) -> str:
    return WEEK.format(col=col)


# Active means the person used the app: events their own app sent, not ones the server logged for them (an
# alert sent to a dormant user is not a visit).
ACTIVE = ("(select distinct user_pid, occurred_at from fact_interaction where user_pid is not null "
          "and sent_by = 'client')")
CLIENT = "fact_interaction where sent_by = 'client'"

METRICS: list[Metric] = [
    # North star ------------------------------------------------------------------------------------
    Metric("north_star", "nights_out_confirmed", "count", "1,500 a month by month 3", f"""
        select week, count(*) as value, null as numerator, null as denominator from (
          select {wk('locked_at')} as week from fact_plan where locked_at is not null and (booked or happened)
          union all
          select {wk('visit_date')} from cur_visits where plan_id is null and evidence in ('booking', 'location_check')
        ) group by 1"""),
    # The hub ---------------------------------------------------------------------------------------
    Metric("hub", "auto_publish_share", "share", "60-70%", f"""
        select {wk('created_at')} as week, count(*) filter (where decision = 'auto_published') as numerator,
               count(*) filter (where decision <> 'held') as denominator, null as value
        from fact_discovery_item group by 1"""),
    Metric("hub", "time_to_live_median_minutes", "minutes", "under 360 (6 hours)", f"""
        select {wk('created_at')} as week, quantile_cont(minutes_to_live, 0.5) as value, null as numerator,
               null as denominator
        from fact_discovery_item where minutes_to_live is not null group by 1"""),
    Metric("hub", "freshness", "share", "90%", f"""
        select {wk('built_at')} as week, sum(checked_30d + events_checked_48h) as numerator,
               sum(live_places + live_events_14d) as denominator, null as value
        from mart_quality_by_area where category = 'all' group by 1"""),
    Metric("hub", "correction_rate_per_100", "ratio", "under 3", f"""
        select {wk('created_at')} as week, count(*) * 100.0 as numerator,
               (select count(*) from dim_place where is_current and listing_status = 'live') as denominator, null as value
        from cur_field_reports group by 1"""),
    Metric("hub", "takedown_within_24h", "share", "100%", f"""
        select {wk('received_at')} as week, count(*) filter (where hidden_at <= received_at + interval 24 hour) as numerator,
               count(*) as denominator, null as value
        from cur_takedown_requests group by 1"""),
    # The finder ------------------------------------------------------------------------------------
    Metric("finder", "answer_rate", "share", "60%", f"""
        select {wk('started_at')} as week, count(*) filter (where tapped) as numerator, count(*) as denominator,
               null as value from fact_ask group by 1"""),
    *[Metric("finder", f"level_{lv}_share", "share", t, f"""
        select {wk('started_at')} as week, count(*) filter (where level_used = {lv}) as numerator, count(*) as denominator,
               null as value from fact_ask group by 1""") for lv, t in ((1, "70%"), (2, "25%"), (3, "5%"))],
    Metric("finder", "cost_per_1000_requests_usd", "usd", "under 25", f"""
        select {wk('started_at')} as week, sum(cost_micro_usd) / 1e6 * 1000 as numerator, count(*) as denominator,
               null as value from fact_ask group by 1"""),
    Metric("finder", "click_outs_per_wau", "ratio", "1.5", f"""
        select {wk('occurred_at')} as week,
               count(*) filter (where event_name = 'ticket_link_tapped'
                                or (event_name = 'outbound_link_tapped'
                                    and properties->>'kind' in ('ticket', 'venue_site', 'menu'))) as numerator,
               count(distinct user_pid) as denominator, null as value from {CLIENT} group by 1"""),
    # Activation ------------------------------------------------------------------------------------
    Metric("activation", "signups", "count", "", """
        select signup_week as week, count(*) as value, null as numerator, null as denominator
        from dim_user where is_current group by 1"""),
    Metric("activation", "activated_within_7_days", "share", "40%", """
        with u as (select user_pid, min(signup_date) as signup from dim_user group by 1),
        acts as (
          select u.user_pid,
                 (count(*) filter (where i.event_name in ('plan_created', 'web_guest_joined', 'availability_answered')) > 0)::int
               + (count(*) filter (where i.event_name = 'place_saved') >= 3)::int
               + (count(*) filter (where i.event_name = 'follow') >= 3)::int
               + (count(*) filter (where i.event_name in ('booking_requested', 'ticket_link_tapped')
                                     or (i.event_name = 'outbound_link_tapped' and i.properties->>'kind' = 'ticket')) > 0)::int
               + (count(*) filter (where i.event_name = 'review_posted') > 0)::int as done
          from u left join fact_interaction i on i.user_pid = u.user_pid
               and i.occurred_at >= u.signup and i.occurred_at < u.signup + interval 7 day
          group by 1)
        select cast(date_trunc('week', u.signup) as date) as week, count(*) filter (where a.done >= 2) as numerator,
               count(*) as denominator, null as value
        from u join acts a using (user_pid) where u.signup <= cast({now} as date) - interval 7 day group by 1"""),
    Metric("activation", "onboarding_completion", "share", "80%", """
        with u as (select user_pid, min(signup_date) as signup from dim_user group by 1)
        select cast(date_trunc('week', u.signup) as date) as week,
               count(*) filter (where exists (select 1 from fact_interaction i where i.user_pid = u.user_pid
                                              and i.event_name = 'onboarding_completed')) as numerator,
               count(*) as denominator, null as value from u group by 1"""),
    Metric("activation", "web_guest_to_member", "share", "25% within 30 days", """
        with g as (select user_pid, min(signup_date) as signup,
                          min(valid_from) filter (where kind = 'member') as member_from
                   from dim_user group by 1 having bool_or(kind = 'guest')
                      and min(valid_from) filter (where kind = 'guest') <= coalesce(min(valid_from) filter (where kind = 'member'), 'infinity'))
        select cast(date_trunc('week', signup) as date) as week,
               count(*) filter (where member_from < signup + interval 30 day) as numerator,
               count(*) as denominator, null as value from g group by 1"""),
    # Retention -------------------------------------------------------------------------------------
    *[Metric("retention", name, "share", target, f"""
        with u as (select user_pid, min(signup_date) as signup from dim_user group by 1)
        select cast(date_trunc('week', u.signup) as date) as week,
               count(*) filter (where exists (select 1 from {ACTIVE} a where a.user_pid = u.user_pid
                                and a.occurred_at >= u.signup + interval {lo} day
                                and a.occurred_at < u.signup + interval {hi} day)) as numerator,
               count(*) as denominator, null as value
        from u where u.signup <= cast({{now}} as date) - interval {hi} day group by 1""")
      for name, target, lo, hi in (("week_1_retention", "35%", 7, 14), ("month_1_retention", "25%", 28, 35))],
    Metric("retention", "wau_over_mau", "share", "35%", f"""
        with a as (select user_pid, {wk('occurred_at')} as week from {ACTIVE} x),
        weeks as (select distinct week from a)
        select w.week, (select count(distinct user_pid) from a where a.week = w.week) as numerator,
               (select count(distinct user_pid) from a where a.week between w.week - interval 21 day and w.week) as denominator,
               null as value from weeks w"""),
    Metric("retention", "crews_planning_2_of_4_weeks", "share", "30% of active crews", f"""
        with weeks as (select distinct {wk('created_at')} as week from fact_plan),
        cw as (select crew_id, {wk('created_at')} as week from fact_plan where crew_id is not null group by all)
        -- Active crews: those with a Plan in any of the last 4 weeks.
        select w.week,
               (select count(*) from (select crew_id from cw where cw.week > w.week - interval 28 day and cw.week <= w.week
                                      group by 1 having count(*) >= 2)) as numerator,
               (select count(distinct crew_id) from cw where cw.week > w.week - interval 28 day and cw.week <= w.week)
                 as denominator, null as value
        from weeks w"""),
    Metric("retention", "alert_open_rate", "share", "15%", f"""
        select {wk('created_at')} as week, count(*) filter (where opened) as numerator,
               count(*) filter (where state <> 'suppressed') as denominator, null as value from fact_notification group by 1"""),
    # Group conversion ------------------------------------------------------------------------------
    Metric("group", "plan_completion", "share", "70%", f"""
        select {wk('created_at')} as week, count(*) filter (where locked_at is not null) as numerator,
               count(*) filter (where status <> 'draft') as denominator, null as value from fact_plan group by 1"""),
    Metric("group", "time_to_decision_median_minutes", "minutes", "under 180 (3 hours)", f"""
        select {wk('created_at')} as week, quantile_cont(minutes_to_lock, 0.5) as value, null as numerator,
               null as denominator from fact_plan where minutes_to_lock is not null group by 1"""),
    Metric("group", "invite_open_rate", "share", "60%", f"""
        select {wk('occurred_at')} as week,
               count(distinct (user_pid, plan_id)) filter (where event_name = 'invite_opened') as numerator,
               sum(case when event_name = 'invite_sent' then coalesce(try_cast(properties->>'count' as integer), 1) end)
                 as denominator, null as value
        from fact_interaction where event_name in ('invite_sent', 'invite_opened') group by 1"""),
    Metric("group", "response_rate", "share", "80%", f"""
        select {wk('created_at')} as week, sum(answered_in) as numerator, sum(members_in) as denominator,
               null as value from fact_plan group by 1"""),
    Metric("group", "vote_participation", "share", "70%", f"""
        with per as (select v.plan_id, v.user_pid, count(*) as n from fact_pitch_vote v group by all)
        select {wk('p.created_at')} as week,
               count(*) filter (where per.n >= least(3, p.pitches)) as numerator, count(*) as denominator, null as value
        from fact_plan p join cur_plan_members m on m.plan_id = p.plan_id and m.state = 'in'
        left join per on per.plan_id = p.plan_id and per.user_pid = m.user_pid
        where p.pitches > 0 group by 1"""),
    Metric("group", "tilly_pick_win_rate", "share", "30-50%", f"""
        select {wk('locked_at')} as week, count(*) filter (where tilly_pick_won) as numerator, count(*) as denominator,
               null as value from fact_plan where locked_at is not null group by 1"""),
    Metric("group", "fairness_no_pass_on_winner", "share", "85%", f"""
        select {wk('locked_at')} as week, count(*) filter (where not pass_on_winner) as numerator, count(*) as denominator,
               null as value from fact_plan where locked_at is not null group by 1"""),
    Metric("group", "group_satisfaction", "ratio", "4.2 of 5", f"""
        select {wk('created_at')} as week, avg(overall) as value, null as numerator, null as denominator
        from fact_take where plan_id is not null group by 1"""),
    Metric("group", "viral_factor", "ratio", "1.5 new users per plan", """
        -- People who first came as a web guest from a Plan link, whatever they are now.
        with first as (select user_pid, signup_date, kind from dim_user
                       qualify row_number() over (partition by user_pid order by valid_from) = 1),
        g as (select cast(date_trunc('week', signup_date) as date) as week, count(*) as n
              from first where kind = 'guest' group by 1),
        p as (select cast(date_trunc('week', created_at) as date) as week, count(*) as n from fact_plan group by 1)
        select p.week, coalesce(g.n, 0) as numerator, p.n as denominator, null as value
        from p left join g on g.week = p.week"""),
    # Booking ---------------------------------------------------------------------------------------
    Metric("booking", "booking_request_rate", "share", "60%", f"""
        select {wk('locked_at')} as week, count(*) filter (where booking_attempts > 0) as numerator, count(*) as denominator,
               null as value from fact_plan where locked_at is not null group by 1"""),
    Metric("booking", "booking_confirmation_rate", "share", "75%", f"""
        select {wk('requested_at')} as week, count(*) filter (where confirmed) as numerator, count(*) as denominator,
               null as value from fact_booking group by 1"""),
    Metric("booking", "venue_reply_median_minutes", "minutes", "under 15", f"""
        select {wk('requested_at')} as week, quantile_cont(minutes_to_reply, 0.5) as value, null as numerator,
               null as denominator from fact_booking where minutes_to_reply is not null group by 1"""),
    Metric("booking", "replan_success", "share", "60%", f"""
        -- Declined, then booked at another venue within 30 minutes.
        with d as (select plan_id, place_id, requested_at as declined_at from fact_booking where declined
                   qualify row_number() over (partition by plan_id order by requested_at) = 1)
        select {wk('d.declined_at')} as week,
               count(*) filter (where exists (select 1 from fact_booking b where b.plan_id = d.plan_id and b.confirmed
                                              and b.place_id <> d.place_id and b.requested_at > d.declined_at
                                              and b.requested_at <= d.declined_at + interval 30 minute)) as numerator,
               count(*) as denominator, null as value from d group by 1"""),
    Metric("booking", "human_escalations", "share", "under 10%", f"""
        select {wk('requested_at')} as week, count(*) filter (where human) as numerator, count(*) as denominator,
               null as value from fact_booking group by 1"""),
    # Reviews ---------------------------------------------------------------------------------------
    Metric("reviews", "review_rate", "share", "20% within 3 days", f"""
        select {wk('v.visit_date')} as week,
               count(*) filter (where exists (select 1 from fact_take t where t.author_pid = v.user_pid
                                and t.place_id = v.place_id and t.created_at >= v.visit_date
                                and t.created_at < v.visit_date + interval 4 day)) as numerator,
               count(*) as denominator, null as value from cur_visits v where v.place_id is not null group by 1"""),
    Metric("reviews", "verified_share", "share", "50%", f"""
        select {wk('created_at')} as week, count(*) filter (where verification_level in ('v1', 'v2', 'v3')) as numerator,
               count(*) as denominator, null as value from fact_take group by 1"""),
    Metric("reviews", "helpful_per_review", "ratio", "1.5", f"""
        select {wk('created_at')} as week, sum(helpful) as numerator, count(*) as denominator, null as value
        from fact_take group by 1"""),
    Metric("reviews", "voice_share", "share", "30%", f"""
        select {wk('occurred_at')} as week, count(*) filter (where properties->>'mode' = 'voice') as numerator,
               count(*) as denominator, null as value from fact_interaction where event_name = 'review_started' group by 1"""),
    # Venues ----------------------------------------------------------------------------------------
    Metric("venue", "claimed_venues", "count", "100 by month 3", """
        with weeks as (select distinct week_start as week from dim_date where date <= cast({now} as date)
                       and date >= cast({now} as date) - interval 84 day)
        select w.week, (select count(distinct place_id) from cur_venue_claims c where c.status = 'verified'
                        and c.verified_at < w.week + interval 7 day) as value, null as numerator, null as denominator
        from weeks w"""),
    Metric("venue", "whatsapp_opted_in", "count", "60 by month 3", """
        with weeks as (select distinct week_start as week from dim_date where date <= cast({now} as date)
                       and date >= cast({now} as date) - interval 84 day)
        select w.week, (select count(distinct place_id) from cur_venue_messaging_optins o
                        where o.opted_in_at < w.week + interval 7 day
                          and (o.opted_out_at is null or o.opted_out_at >= w.week + interval 7 day)) as value,
               null as numerator, null as denominator from weeks w"""),
    # Unit economics --------------------------------------------------------------------------------
    Metric("economics", "model_cost_per_wau_usd", "usd", "user cost KES 18 (about $0.14) per monthly user, all in", f"""
        with c as (select {wk('day')} as week, sum(spend_micro_usd) / 1e6 as usd from fact_cost_daily
                   where service = 'model_provider' group by 1),
        a as (select {wk('occurred_at')} as week, count(distinct user_pid) as wau from fact_interaction group by 1)
        select c.week, c.usd as numerator, a.wau as denominator, null as value from c left join a using (week)"""),
    Metric("economics", "whatsapp_cost_per_plan_usd", "usd", "watch", f"""
        with c as (select {wk('day')} as week, sum(spend_micro_usd) / 1e6 as usd from fact_cost_daily
                   where service = 'whatsapp' group by 1),
        p as (select {wk('created_at')} as week, count(*) as plans from fact_plan group by 1)
        select c.week, c.usd as numerator, p.plans as denominator, null as value from c left join p using (week)"""),
    # Guardrails ------------------------------------------------------------------------------------
    Metric("guardrails", "notifications_suppressed_share", "share", "watch (limits and quiet hours working)", f"""
        select {wk('created_at')} as week, count(*) filter (where state = 'suppressed') as numerator,
               count(*) as denominator, null as value from fact_notification group by 1"""),
]


def funnel_model() -> Model:
    parts = []
    for m in METRICS:
        parts.append(f"""
          select week, '{m.section}' as section, '{m.name}' as metric,
                 coalesce(cast(value as double), cast(numerator as double) / nullif(cast(denominator as double), 0)) as value,
                 cast(numerator as double) as numerator, cast(denominator as double) as denominator,
                 '{m.target.replace("'", "''")}' as target, '{m.unit}' as unit
          from ({m.sql}) q""")
    body = "\n          union all".join(parts)
    sql = f"""
        with allm as ({body})
        select week, section, metric, round(value, 4) as value, numerator, denominator, nullif(target, '') as target, unit,
               {{now}} as built_at
        from allm
        where week is not null
          and week >= cast(date_trunc('week', timezone('Africa/Nairobi', {{now}})) as date) - interval 77 day
          and week <= cast(timezone('Africa/Nairobi', {{now}}) as date)"""
    return Model("mart_funnel_weekly", ("week", "section", "metric"), sql, publish=True)
