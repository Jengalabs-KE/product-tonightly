"""The Monday page: the scorecard from docs/product/13, written from the marts as one static HTML file.

`lake/scorecard/index.html`, no scripts and no outside requests. Serve it on the warehouse's preview port
(5188) with `bin/scorecard-preview.sh`, or open the file.
"""

from __future__ import annotations

import html
from datetime import datetime

import duckdb

from .lake import Lake

SECTIONS = [
    ("north_star", "North star"), ("hub", "The hub (always fresh)"), ("finder", "The finder"),
    ("activation", "Activation"), ("retention", "Retention"), ("group", "Group decisions"),
    ("booking", "Booking"), ("reviews", "Takes"), ("venue", "Venues"), ("economics", "Unit economics"),
    ("guardrails", "Guardrails"),
]

LABELS = {
    "nights_out_confirmed": "Nights out confirmed", "auto_publish_share": "Published without a person",
    "time_to_live_median_minutes": "Time to live (median)", "freshness": "Checked within target",
    "correction_rate_per_100": "Corrections per 100 listings", "takedown_within_24h": "Takedowns done in 24 hours",
    "answer_rate": "Asks with a tapped result", "level_1_share": "Answered from our data",
    "level_2_share": "Answered from the web", "level_3_share": "Needed deep search",
    "cost_per_1000_requests_usd": "Cost per 1,000 Asks", "click_outs_per_wau": "Ticket and venue taps per weekly user",
    "signups": "Sign-ups", "activated_within_7_days": "Activated within 7 days", "onboarding_completion": "Finished onboarding",
    "web_guest_to_member": "Web guests who became members", "week_1_retention": "Back in week 2",
    "month_1_retention": "Back after a month", "wau_over_mau": "Weekly / monthly users",
    "crews_planning_2_of_4_weeks": "Crews planning 2 of the last 4 weeks", "alert_open_rate": "Alerts opened",
    "plan_completion": "Plans that lock", "time_to_decision_median_minutes": "Time to decision (median)",
    "invite_open_rate": "Invites opened", "response_rate": "Members who answered",
    "vote_participation": "Members who voted on 3 or more", "tilly_pick_win_rate": "Plans won by a Tilly pick",
    "fairness_no_pass_on_winner": "No one said Pass to the winner", "group_satisfaction": "Group rating after",
    "viral_factor": "New people per Plan", "booking_request_rate": "Locked Plans that ask to book",
    "booking_confirmation_rate": "Requests the venue confirmed", "venue_reply_median_minutes": "Venue reply (median)",
    "replan_success": "Declined, then booked elsewhere", "human_escalations": "Handed to a person",
    "review_rate": "Visits with a Take in 3 days", "verified_share": "Verified Takes",
    "helpful_per_review": "Helpful taps per Take", "voice_share": "Takes started by voice",
    "claimed_venues": "Claimed venues", "whatsapp_opted_in": "Venues taking WhatsApp requests",
    "model_cost_per_wau_usd": "Model cost per weekly user", "whatsapp_cost_per_plan_usd": "WhatsApp cost per Plan",
    "notifications_suppressed_share": "Notifications held back by limits",
}


def fmt(v: float | None, unit: str) -> str:
    if v is None:
        return "–"
    if unit == "share":
        return f"{v * 100:.0f}%"
    if unit == "minutes":
        return f"{v:.0f} min" if v < 120 else f"{v / 60:.1f} h"
    if unit == "usd":
        return f"${v:,.2f}"
    if unit == "count":
        return f"{v:,.0f}"
    return f"{v:,.2f}"


def write(lake: Lake, con: duckdb.DuckDBPyConnection, now: datetime, run_id: str) -> str:
    rows = con.execute("select week, section, metric, value, numerator, denominator, target, unit "
                       "from mart_funnel_weekly order by section, metric, week").fetchall()
    weeks = sorted({r[0] for r in rows})[-6:]
    by = {(r[1], r[2]): {} for r in rows}
    meta = {}
    for w, s, m, v, n, d, t, u in rows:
        by[(s, m)][w] = (v, n, d)
        meta[(s, m)] = (t, u)
    head = "".join(f"<th>{w:%d %b}</th>" for w in weeks)
    body = []
    for key, title in SECTIONS:
        metrics = sorted(m for (s, m) in by if s == key)
        if not metrics:
            continue
        body.append(f'<tr class="sec"><th colspan="{len(weeks) + 2}">{html.escape(title)}</th></tr>')
        for m in metrics:
            t, u = meta[(key, m)]
            cells = []
            for w in weeks:
                v = by[(key, m)].get(w)
                tip = f' title="{v[1]:.0f} of {v[2]:.0f}"' if v and v[1] is not None and v[2] else ""
                cells.append(f"<td{tip}>{fmt(v[0] if v else None, u)}</td>")
            body.append(f"<tr><th>{html.escape(LABELS.get(m, m))}</th>{''.join(cells)}"
                        f"<td class='t'>{html.escape(t or '')}</td></tr>")
    q = con.execute("""select coalesce(sum(live_places), 0), coalesce(sum(live_events_14d), 0),
                              max(freshness_share) from mart_quality_by_area where category = 'all'""").fetchone()
    c = con.execute("""select coalesce(sum(spend_micro_usd), 0) / 1e6 from mart_cost_daily
                       where day >= cast(? as date) - interval 7 day""", [now]).fetchone()
    page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tonightly scorecard</title>
<style>
:root {{ --bg: #fbf8f3; --ink: #1d1b19; --muted: #6b645c; --line: #e6dfd4; --accent: #e2553a; --sec: #f3ede3; }}
@media (prefers-color-scheme: dark) {{ :root {{ --bg: #161412; --ink: #f2ede6; --muted: #a89f94; --line: #2e2a26;
  --accent: #ff7a5c; --sec: #221f1b; }} }}
body {{ margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }}
main {{ max-width: 1040px; margin: 0 auto; padding: 24px 16px 48px; }}
h1 {{ font-size: 24px; margin: 0 0 4px; }} p.sub {{ color: var(--muted); margin: 0 0 20px; }}
.tiles {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 24px; }}
.tile {{ border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }}
.tile b {{ display: block; font-size: 24px; }} .tile span {{ color: var(--muted); font-size: 13px; }}
.wrap {{ overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; }}
table {{ border-collapse: collapse; width: 100%; min-width: 640px; }}
th, td {{ padding: 7px 10px; border-bottom: 1px solid var(--line); text-align: right; font-variant-numeric: tabular-nums; }}
tr th:first-child {{ text-align: left; font-weight: 500; }} thead th {{ color: var(--muted); font-weight: 500; }}
tr.sec th {{ background: var(--sec); text-align: left; font-weight: 650; color: var(--accent); }}
td.t {{ color: var(--muted); font-size: 13px; text-align: left; }}
footer {{ color: var(--muted); font-size: 13px; margin-top: 16px; }}
</style></head><body><main>
<h1>Tonightly scorecard</h1>
<p class="sub">Weeks start on Monday. Built {now:%a %d %b %Y, %H:%M} UTC from the warehouse (run {html.escape(run_id)}).
People appear only as counts.</p>
<div class="tiles">
<div class="tile"><b>{q[0]:,}</b><span>live places</span></div>
<div class="tile"><b>{q[1]:,}</b><span>live events in the next 14 days</span></div>
<div class="tile"><b>{fmt(q[2], "share")}</b><span>checked within target</span></div>
<div class="tile"><b>${c[0]:,.2f}</b><span>spend in the last 7 days</span></div>
</div>
<div class="wrap"><table><thead><tr><th>Metric</th>{head}<th>Target</th></tr></thead>
<tbody>{"".join(body)}</tbody></table></div>
<footer>Definitions: services/warehouse/README.md and docs/product/13. Hover a share to see its count.</footer>
</main></body></html>
"""
    f = lake.path("scorecard", "index.html")
    f.write_text(page)
    return str(f)
