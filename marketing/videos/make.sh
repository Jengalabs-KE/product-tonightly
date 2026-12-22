#!/usr/bin/env bash
# Makes all nine Plansy videos from the real app on made-up data.
#
#   bash marketing/videos/make.sh          # everything: build, film, draw, check
#   bash marketing/videos/make.sh film     # film the screens again (the app is already built)
#   bash marketing/videos/make.sh draw     # draw and check only, after a change to words or timing
#
# Needs Docker, Node 22, pnpm (with `pnpm install` done), ffmpeg, and Chrome or Chromium.
# Finished files: marketing/videos/out/*.mp4 (not in git).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
cd "$HERE/../.."
export NODE_PATH="$PWD/node_modules"
step() { echo "== $1"; }
what=${1:-all}
case "$what" in all | film | draw) ;; *) echo "usage: make.sh [all|film|draw]" >&2; exit 2 ;; esac
for tool in ffmpeg ffprobe node; do command -v "$tool" >/dev/null || { echo "$tool is missing" >&2; exit 1; }; done

if [ "$what" = all ]; then step "build the app and its test database"; bash "$HERE/src/stack.sh" build; fi
if [ "$what" != draw ]; then
  trap 'bash "$HERE/src/stack.sh" stop' EXIT
  step "start the app"; bash "$HERE/src/stack.sh" start
  step "film the screens"; node "$HERE/src/shots.mjs"
  bash "$HERE/src/stack.sh" stop
fi
step "draw the videos"; node "$HERE/src/render.mjs"
step "check them"; node "$HERE/src/check.mjs"
