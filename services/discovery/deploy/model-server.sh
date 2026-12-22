#!/usr/bin/env bash
# Starts, stops or shows the small open model server on THIS machine, for the night batch and the category
# check. It only runs a program that is ALREADY installed, with a model that is ALREADY on disk: it never
# installs, downloads or pulls anything. If either is missing it says what a person has to do and exits 1.
#
#   model-server.sh start [--dry-run]   start in the background (pid in var/model-server.pid)
#   model-server.sh stop                stop the process this script started, and nothing else
#   model-server.sh status              say whether it runs
#   model-server.sh --dry-run           print the command that `start` would run; start nothing
#
# Settings (environment, or a file outside the repo: MODEL_SERVER_ENV_FILE, default
# ~/.config/plansy/model-server.env; a missing file is fine):
#   MODEL_SERVER_KIND=llama.cpp     llama.cpp (default) or ollama
#   MODEL_FILE=/path/to/model.gguf  llama.cpp: the model file (required)
#   MODEL_NAME=small-open-model     the name the server answers to (llama.cpp alias; ollama: the model tag)
#   MODEL_PORT=8080                 port on 127.0.0.1 (always 127.0.0.1: there is no setting for the address)
#   MODEL_THREADS=2                 CPU threads (of 4 on the server: staging keeps the rest)
#   MODEL_CTX=4096                  context size in tokens (bounds the memory for the cache)
#   MODEL_MEMORY_MAX_MB=8192        address-space limit for the process (ulimit -v)
#   LLAMA_SERVER_BIN=llama-server   the llama.cpp server program (a path, or a name on PATH)
#   OLLAMA_BIN=ollama               the Ollama program
#   OLLAMA_MODELS=~/.ollama/models  where Ollama keeps its models (read, never written by this script)
#
# Why llama.cpp is the default: one program, no daemon of its own, a fixed thread count, context and one
# slot set on the command line, and it never fetches a model by itself (only an explicit -hf/--hf-repo flag
# would, and this script never passes one). The research (knowledge/research/2026-11-30-open-model-bake-off.md)
# measured llama.cpp on this kind of ARM64 machine. Ollama is allowed as a choice.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="${MODEL_SERVER_ENV_FILE:-$HOME/.config/plansy/model-server.env}"
if [[ -f "$ENV_FILE" ]]; then
  # Tried first with all output thrown away: a badly quoted value would be printed in part.
  bash -eu -c '. "$1"' _ "$ENV_FILE" >/dev/null 2>&1 \
    || { echo "$ENV_FILE could not be read (put values in single quotes); not started." >&2; exit 2; }
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

ACTION="start"
DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    start|stop|status) ACTION="$arg" ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,24p' "$0"; exit 0 ;;
    *) echo "unknown argument: $arg (use start, stop, status or --dry-run)" >&2; exit 2 ;;
  esac
done

KIND="${MODEL_SERVER_KIND:-llama.cpp}"
HOST="127.0.0.1"   # never a setting: the server is for this machine only
PORT="${MODEL_PORT:-8080}"
THREADS="${MODEL_THREADS:-2}"
CTX="${MODEL_CTX:-4096}"
MEM_MB="${MODEL_MEMORY_MAX_MB:-8192}"
NAME="${MODEL_NAME:-small-open-model}"
VAR="${MODEL_SERVER_VAR_DIR:-$HERE/var}"
PID_FILE="$VAR/model-server.pid"
LOG="$VAR/log/model-server.log"

whole() { [[ "$1" =~ ^[0-9]+$ ]] && (( 10#$1 >= $2 && 10#$1 <= $3 )); }
whole "$PORT" 1024 65535 || { echo "MODEL_PORT must be a number from 1024 to 65535" >&2; exit 2; }
whole "$THREADS" 1 64 || { echo "MODEL_THREADS must be a number from 1 to 64" >&2; exit 2; }
whole "$CTX" 512 131072 || { echo "MODEL_CTX must be a number from 512 to 131072" >&2; exit 2; }
whole "$MEM_MB" 512 65536 || { echo "MODEL_MEMORY_MAX_MB must be a number from 512 to 65536" >&2; exit 2; }
[[ "$NAME" =~ ^[A-Za-z0-9._:/-]+$ ]] || { echo "MODEL_NAME may hold only letters, digits and . _ : / -" >&2; exit 2; }

# The process this script started, if it still runs: the pid file names it, and its command line must still
# be our server on our port (a reused pid of some other program is never touched).
our_pid() {
  [[ -f "$PID_FILE" ]] || return 1
  local pid
  pid="$(head -c 32 "$PID_FILE" | tr -dc '0-9')"
  [[ -n "$pid" && -r "/proc/$pid/cmdline" ]] || return 1
  local cmd
  cmd="$(tr '\0' ' ' <"/proc/$pid/cmdline")"
  case "$KIND" in
    ollama) [[ "$cmd" == *ollama*" serve"* ]] || return 1 ;;
    *) [[ "$cmd" == *"--port $PORT"* && "$cmd" == *"--host $HOST"* ]] || return 1 ;;
  esac
  echo "$pid"
}

if [[ "$ACTION" == "status" ]]; then
  if pid="$(our_pid)"; then echo "running: pid $pid on $HOST:$PORT"; else echo "not running"; fi
  exit 0
fi

if [[ "$ACTION" == "stop" ]]; then
  if pid="$(our_pid)"; then
    kill "$pid"
    for _ in 1 2 3 4 5 6 7 8 9 10; do
      [[ -d "/proc/$pid" ]] || break
      sleep 1
    done
    rm -f "$PID_FILE"
    echo "stopped pid $pid"
  else
    echo "nothing to stop: no server started by this script is running (no other process is touched)"
    rm -f "$PID_FILE"
  fi
  exit 0
fi

# ---- start: check that everything is already there; never fetch anything

SERVER_ENV=()
if [[ "$KIND" == "llama.cpp" ]]; then
  BIN="${LLAMA_SERVER_BIN:-llama-server}"
  if ! BIN_PATH="$(command -v -- "$BIN" 2>/dev/null)" || [[ ! -x "$BIN_PATH" ]]; then
    cat >&2 <<EOF
llama.cpp's server program ($BIN) is not installed. Nothing was installed or downloaded.
A person would have to: build or install llama.cpp (github.com/ggml-org/llama.cpp, the llama-server
program), then set LLAMA_SERVER_BIN to its path, or put it on PATH. See services/discovery/README.md.
EOF
    exit 1
  fi
  MODEL_FILE="${MODEL_FILE:-}"
  if [[ -z "$MODEL_FILE" || ! -f "$MODEL_FILE" || ! -r "$MODEL_FILE" ]]; then
    cat >&2 <<EOF
The model file is missing (MODEL_FILE=${MODEL_FILE:-not set}). Nothing was downloaded.
A person would have to: choose a model (README: a 4-bit GGUF of a 3B to 4B model), download it by
hand to a folder outside the repo, check its licence, and set MODEL_FILE to its path.
EOF
    exit 1
  fi
  size_mb=$(( $(stat -c %s -- "$MODEL_FILE") / 1048576 ))
  if (( size_mb + 1024 > MEM_MB )); then
    echo "the model file ($size_mb MB) does not fit MODEL_MEMORY_MAX_MB=$MEM_MB with 1 GB to spare: not started" >&2
    exit 1
  fi
  CMD=("$BIN_PATH" --model "$MODEL_FILE" --alias "$NAME" --host "$HOST" --port "$PORT"
       --threads "$THREADS" --threads-batch "$THREADS" --ctx-size "$CTX" --parallel 1 --n-gpu-layers 0)
elif [[ "$KIND" == "ollama" ]]; then
  BIN="${OLLAMA_BIN:-ollama}"
  if ! BIN_PATH="$(command -v -- "$BIN" 2>/dev/null)" || [[ ! -x "$BIN_PATH" ]]; then
    cat >&2 <<EOF
Ollama ($BIN) is not installed. Nothing was installed or downloaded.
A person would have to: install Ollama from ollama.com, then set OLLAMA_BIN or put it on PATH.
EOF
    exit 1
  fi
  MODELS="${OLLAMA_MODELS:-$HOME/.ollama/models}"
  base="${NAME%%:*}"
  tag="latest"
  [[ "$NAME" == *:* ]] && tag="${NAME#*:}"
  [[ "$base" == */* ]] || base="library/$base"
  if [[ ! -f "$MODELS/manifests/registry.ollama.ai/$base/$tag" ]]; then
    cat >&2 <<EOF
The Ollama model $NAME is not on this machine (looked in $MODELS). Nothing was pulled.
A person would have to: run "ollama pull $NAME" by hand once, after checking the model's licence.
EOF
    exit 1
  fi
  SERVER_ENV=("OLLAMA_HOST=$HOST:$PORT" "OLLAMA_MODELS=$MODELS" OLLAMA_NUM_PARALLEL=1 OLLAMA_MAX_LOADED_MODELS=1
              OLLAMA_MAX_QUEUE=4 "OLLAMA_CONTEXT_LENGTH=$CTX" OLLAMA_KEEP_ALIVE=10m OLLAMA_NOPRUNE=1)
  CMD=("$BIN_PATH" serve)
else
  echo "MODEL_SERVER_KIND must be llama.cpp or ollama (it is $KIND)" >&2
  exit 2
fi

# Low priority and bounded CPUs: lowest CPU priority, idle-only disk, and pinned to the first THREADS cores.
PREFIX=(nice -n 19)
command -v ionice >/dev/null 2>&1 && PREFIX+=(ionice -c 3)
if command -v taskset >/dev/null 2>&1 && command -v nproc >/dev/null 2>&1; then
  cores="$(nproc)"
  (( THREADS < cores )) && cores="$THREADS"
  PREFIX+=(taskset -c "0-$(( cores - 1 ))")
fi
FULL=(env "${SERVER_ENV[@]}" "${PREFIX[@]}" "${CMD[@]}")

if (( DRY_RUN )); then
  echo "would run (memory limit ${MEM_MB} MB, listening on $HOST:$PORT only):"
  printf '%q ' "${FULL[@]}"
  echo
  exit 0
fi

if pid="$(our_pid)"; then
  echo "already running: pid $pid on $HOST:$PORT"
  exit 0
fi
mkdir -p "$VAR/log"
(
  ulimit -v $(( MEM_MB * 1024 ))
  exec nohup "${FULL[@]}" >>"$LOG" 2>&1 </dev/null
) &
pid=$!
echo "$pid" >"$PID_FILE"
echo "started pid $pid on $HOST:$PORT (log $LOG); stop it with: $0 stop"
