#!/usr/bin/env bash
# Checks that the staging front door passes on the visitor's own address and no other.
# Runs the real Caddyfile in Caddy on this machine, in front of a small stand-in for the API and the web app.
#   CADDY=/path/to/caddy bash infra/staging/test-front-door.sh     (default: caddy on PATH; use the version in compose.yaml)
# Uses 127.0.0.1 ports 5186 to 5189. Stops only what it started.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
CADDY=${CADDY:-caddy}
command -v "$CADDY" >/dev/null || { echo "Caddy not found. Set CADDY=/path/to/caddy" >&2; exit 2; }
tmp=$(mktemp -d); pids=()
trap 'kill "${pids[@]}" 2>/dev/null || true; rm -rf "$tmp"' EXIT
export HOME="$tmp" XDG_DATA_HOME="$tmp" XDG_CONFIG_HOME="$tmp"

# The stand-in answers with the address it was given.
cat > "$tmp/echo.py" <<'PY'
import http.server
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        b = ("|".join(self.headers.get_all("X-Forwarded-For") or ["none"])).encode()
        self.send_response(200); self.send_header("content-length", str(len(b))); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", 5189), H).serve_forever()
PY
python3 "$tmp/echo.py" & pids+=($!)
# The same file, with only the ports and the two app addresses changed.
sed -e 's/:8080/:5187/g; s/:8081/:5188/g; s/api:5185/127.0.0.1:5189/; s/web:3000/127.0.0.1:5189/' "$HERE/Caddyfile" > "$tmp/Caddyfile"
"$CADDY" run --config "$tmp/Caddyfile" --adapter caddyfile > "$tmp/front.log" 2>&1 & pids+=($!)
# The fixed link's own command, on plain HTTP. Nobody is in front of it, so it believes nobody.
"$CADDY" reverse-proxy --from http://127.0.0.1:5186 --to 127.0.0.1:5188 > "$tmp/link.log" 2>&1 & pids+=($!)
for p in 5187/ 5186/; do
  for _ in $(seq 50); do curl -sf -o /dev/null "http://127.0.0.1:$p" && break; sleep 0.1; done
done

fail=0
is() { # is <description> <wanted> <port and path> [curl args...]
  local what=$1 want=$2 url=$3 got; shift 3
  got=$(curl -s --max-time 5 "$@" "http://127.0.0.1:$url" || true)
  if [ "$got" = "$want" ]; then echo "ok   $what"; else echo "FAIL $what (wanted $want, got $got)"; fail=1; fi
}
XFF="X-Forwarded-For"
for path in / /_api/x; do
  is "published port: the caller's own address ($path)" 127.0.0.1 "5187$path"
  is "published port: a forged address is dropped ($path)" 127.0.0.1 "5187$path" -H "$XFF: 203.0.113.9"
  is "inner port: the visitor the link names ($path)" 198.51.100.4 "5188$path" -H "$XFF: 198.51.100.4"
  is "inner port: a forged address left of the real one is dropped ($path)" 198.51.100.4 "5188$path" -H "$XFF: 203.0.113.9, 198.51.100.4"
  is "inner port: one of our own machines last is skipped ($path)" 198.51.100.4 "5188$path" -H "$XFF: 203.0.113.9, 198.51.100.4, 172.18.0.5"
  is "inner port: IPv6 visitor ($path)" 2001:db8::7 "5188$path" -H "$XFF: 2001:db8::7"
  is "inner port: nobody named ($path)" 127.0.0.1 "5188$path"
  is "through the fixed link: a forged address is dropped ($path)" 127.0.0.1 "5186$path" -H "$XFF: 203.0.113.9"
done
is "other address headers change nothing" 127.0.0.1 5186/ -H "X-Real-IP: 203.0.113.9" -H "Forwarded: for=203.0.113.9" -H "CF-Connecting-IP: 203.0.113.9"
[ "$fail" = 0 ] || tail -n 5 "$tmp/front.log" "$tmp/link.log"
exit "$fail"
