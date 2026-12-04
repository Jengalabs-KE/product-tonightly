#!/usr/bin/env bash
# Sends one alert to the team over the routes named in ALERT_ROUTES. The message body is read from stdin.
#
#   echo "details" | bash infra/monitoring/alert.sh <FAIL|WARN|RECOVERED|TEST> "subject"
#
# Routes (comma list in ALERT_ROUTES; default "log"). Each one is off until the Mac fills its names:
#   log        append to ALERT_LOG (default: <state dir>/alerts.log). Always safe, always on.
#   email      SMTP through a mailbox the team already has. Names: ALERT_SMTP_URL, ALERT_SMTP_USER,
#              ALERT_SMTP_PASS, ALERT_EMAIL_FROM, ALERT_EMAIL_TO.
#   whatsapp   the team's WhatsApp Cloud API TEST number (free, up to 5 test recipients).
#              Names: WHATSAPP_TEST_PHONE_NUMBER_ID, WHATSAPP_TEST_ACCESS_TOKEN, ALERT_WHATSAPP_TO (comma list).
#   ntfy       free push to a phone through ntfy.sh, no account. Names: NTFY_TOPIC (long and random), optional NTFY_URL.
#
# ALERT_DRY_RUN=1 prints what would be sent and sends nothing. A route that is not fully set up is
# reported as "skipped", never as sent. Exit 0 if at least one route delivered (or dry run), else 1. When a paging
# route (email, whatsapp, ntfy) is in ALERT_ROUTES, only a paging route counts: the log alone gives exit 1, so the
# health check tries again on the next run instead of waiting for ALERT_REPEAT_MINUTES.
# Secrets are read from the environment by name and never printed. Alerts carry check names and counts only,
# never user data.
set -uo pipefail

HERE=$(cd "$(dirname "$0")" && pwd)
ENV_FILE="${MONITORING_ENV_FILE:-$HERE/monitoring.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi

level=${1:-}; subject=${2:-}
case "$level" in FAIL|WARN|RECOVERED|TEST) ;; *) echo "usage: alert.sh <FAIL|WARN|RECOVERED|TEST> \"subject\" < body" >&2; exit 2 ;; esac
[ -n "$subject" ] || { echo "usage: alert.sh <level> \"subject\" < body" >&2; exit 2; }
body=$(head -c 3000)
host_name=$(hostname -s 2>/dev/null || echo server)
stamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)
STATE_DIR=${MONITORING_STATE_DIR:-${XDG_STATE_HOME:-$HOME/.local/state}/plansy-monitoring}
ALERT_LOG=${ALERT_LOG:-$STATE_DIR/alerts.log}
DRYRUN=${ALERT_DRY_RUN:-0}
delivered=0   # any route delivered (the log counts)
paged=0       # a paging route (email, whatsapp, ntfy) delivered

# Values go into a curl config file inside "..." : escape backslash and double quote so a password can not break the line.
cfg_escape() { sed 's/[\\"]/\\&/g' <<<"$1"; }
say() { printf 'alert[%s]: %s\n' "$1" "$2"; }

route_log() {
  if [ "$DRYRUN" = 1 ]; then say log "would append to $ALERT_LOG"; delivered=1; return; fi
  mkdir -p "$(dirname "$ALERT_LOG")" && printf '%s %s %s | %s\n' "$stamp" "$level" "$subject" "$(tr '\n' ';' <<<"$body")" >>"$ALERT_LOG" \
    && { say log "written to $ALERT_LOG"; delivered=1; } || say log "FAILED to write $ALERT_LOG"
}

route_email() {
  local missing=()
  for v in ALERT_SMTP_URL ALERT_SMTP_USER ALERT_SMTP_PASS ALERT_EMAIL_FROM ALERT_EMAIL_TO; do [ -n "${!v:-}" ] || missing+=("$v"); done
  if [ ${#missing[@]} -gt 0 ]; then say email "skipped, not set: ${missing[*]}"; return; fi
  if [ "$DRYRUN" = 1 ]; then say email "would send to the address in ALERT_EMAIL_TO through ALERT_SMTP_URL"; delivered=1; return; fi
  local msg; msg=$(mktemp); trap 'rm -f "$msg"' RETURN
  { printf 'From: Plansy monitoring <%s>\r\nTo: %s\r\nSubject: [%s] %s\r\nDate: %s\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n' \
      "$ALERT_EMAIL_FROM" "$ALERT_EMAIL_TO" "$level" "$subject" "$(date -R)"
    printf '%s\r\n\r\nHost: %s\r\nTime: %s\r\n' "${body//$'\n'/$'\r\n'}" "$host_name" "$stamp"; } >"$msg"
  local args=(--ssl-reqd --silent --show-error --max-time 30 --url "$ALERT_SMTP_URL" --mail-from "$ALERT_EMAIL_FROM" -T "$msg")
  IFS=',' read -ra rcpt <<<"$ALERT_EMAIL_TO"
  for r in "${rcpt[@]}"; do args+=(--mail-rcpt "$r"); done
  # The login goes in on stdin as a curl config, so it never shows in the process list.
  if printf 'user = "%s:%s"\n' "$(cfg_escape "$ALERT_SMTP_USER")" "$(cfg_escape "$ALERT_SMTP_PASS")" | curl -K - "${args[@]}"; then say email "sent"; delivered=1; paged=1; else say email "FAILED"; fi
}

route_whatsapp() {
  local missing=()
  for v in WHATSAPP_TEST_PHONE_NUMBER_ID WHATSAPP_TEST_ACCESS_TOKEN ALERT_WHATSAPP_TO; do [ -n "${!v:-}" ] || missing+=("$v"); done
  if [ ${#missing[@]} -gt 0 ]; then say whatsapp "skipped, not set: ${missing[*]}"; return; fi
  if [ "$DRYRUN" = 1 ]; then say whatsapp "would send to each number in ALERT_WHATSAPP_TO from the test number"; delivered=1; return; fi
  local text="[$level] $subject"$'\n'"$(head -c 700 <<<"$body")" ok=0 n=0 to
  IFS=',' read -ra tos <<<"$ALERT_WHATSAPP_TO"
  for to in "${tos[@]}"; do
    n=$((n + 1))
    # The token goes in on stdin as a curl config, so it never shows in the process list.
    if printf 'header = "Authorization: Bearer %s"\n' "$WHATSAPP_TEST_ACCESS_TOKEN" \
      | curl -K - -fsS --max-time 20 -o /dev/null -H 'Content-Type: application/json' \
          --data "$(jq -nc --arg to "$to" --arg t "$text" '{messaging_product:"whatsapp",to:$to,type:"text",text:{body:$t}}')" \
          "https://graph.facebook.com/${WHATSAPP_GRAPH_VERSION:-v21.0}/$WHATSAPP_TEST_PHONE_NUMBER_ID/messages"; then ok=$((ok + 1)); fi
  done
  say whatsapp "$ok of $n delivered (free text only reaches a number that wrote to the test number in the last 24 hours)"
  [ "$ok" -gt 0 ] && { delivered=1; paged=1; }
}

route_ntfy() {
  if [ -z "${NTFY_TOPIC:-}" ]; then say ntfy "skipped, not set: NTFY_TOPIC"; return; fi
  if [ "$DRYRUN" = 1 ]; then say ntfy "would post to ${NTFY_URL:-https://ntfy.sh} on the topic in NTFY_TOPIC"; delivered=1; return; fi
  local prio=default; [ "$level" = FAIL ] && prio=high
  # The topic is the secret: the URL goes in on stdin as a curl config, so it never shows in the process list.
  if printf 'url = "%s"\n' "$(cfg_escape "${NTFY_URL:-https://ntfy.sh}/$NTFY_TOPIC")" | curl -K - -fsS --max-time 15 -o /dev/null -H "Title: [$level] $subject" -H "Priority: $prio" -H "Tags: $([ "$level" = RECOVERED ] && echo white_check_mark || echo rotating_light)" \
       -d "$body"; then say ntfy "sent"; delivered=1; paged=1; else say ntfy "FAILED"; fi
}

[ "$DRYRUN" = 1 ] && say dry-run "[$level] $subject (nothing is sent)"
IFS=',' read -ra routes <<<"${ALERT_ROUTES:-log}"
for r in "${routes[@]}"; do
  case "${r// /}" in
    log) route_log ;; email) route_email ;; whatsapp) route_whatsapp ;; ntfy) route_ntfy ;;
    *) say "${r// /}" "unknown route, ignored" ;;
  esac
done
# If a paging route is named in ALERT_ROUTES, only a paging route that delivered counts as "sent": the log alone must not
# stop the next run from trying again. In a dry run nothing is sent, so the check is skipped.
if [ "$DRYRUN" != 1 ] && grep -Eq '(^|,) *(email|whatsapp|ntfy) *(,|$)' <<<"${ALERT_ROUTES:-log}"; then [ "$paged" = 1 ]; else [ "$delivered" = 1 ]; fi
