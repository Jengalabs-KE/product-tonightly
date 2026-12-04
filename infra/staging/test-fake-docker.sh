#!/usr/bin/env bash
# A stand-in for `docker`, used only by test-staging.sh. It never calls the real docker.
# It keeps its state in $FAKE_DIR and answers the calls deploy.sh makes.
#   FAKE_DB_STATE      what `docker inspect` says about the database container (default: running)
#   FAKE_NET_BIND      what the network inspect says (default: 127.0.0.1)
#   FAKE_BUILD_FAIL=1  `compose build` fails
#   FAKE_PGDUMP        ok (default) | fail | kill (the dump kills deploy.sh half way, like Ctrl-C)
#   FAKE_RESTORE_OUT   a file whose text pg_restore prints (on stderr); FAKE_RESTORE_RC its exit code
# Every call is appended to $FAKE_DIR/calls.log. Images are files in $FAKE_DIR/images/<name>@<tag>.
set -u
: "${FAKE_DIR:?FAKE_DIR is not set}"
mkdir -p "$FAKE_DIR/images"
echo "docker $*" >> "$FAKE_DIR/calls.log"

img_file() { echo "$FAKE_DIR/images/${1//[:\/]/@}"; }
img_id() { local f; f=$(img_file "$1"); if [ -f "$f" ]; then cat "$f"; else echo "$1"; fi; }

case "${1:-}" in
  compose)
    for a in "$@"; do
      case "$a" in
        config) exit 0 ;;
        build)
          [ "${FAKE_BUILD_FAIL:-0}" = 1 ] && { echo "fake: build failed" >&2; exit 1; }
          echo "NEW-api-$$" > "$(img_file plansy-staging-api:current)"
          echo "NEW-web-$$" > "$(img_file plansy-staging-web:current)"
          exit 0 ;;
      esac
    done
    exit 0 ;;
  image)
    case "$2" in
      inspect) [ -f "$(img_file "${@: -1}")" ] || exit 1; [ "$3" = -f ] && cat "$(img_file "${@: -1}")"; exit 0 ;;
      tag) img_id "$3" > "$(img_file "$4")"; exit 0 ;;
    esac
    exit 0 ;;
  inspect) echo "${FAKE_DB_STATE:-running}"; exit 0 ;;
  network) echo "${FAKE_NET_BIND-127.0.0.1}"; exit 0 ;;
  exec)
    shift
    [ "${1:-}" = -i ] && shift
    shift # the container name
    case "${1:-}" in
      pg_dump)
        echo "fake dump data"
        case "${FAKE_PGDUMP:-ok}" in
          fail) exit 1 ;;
          kill) kill -TERM "$PPID"; sleep 1; exit 1 ;;
        esac
        exit 0 ;;
      pg_restore)
        cat > /dev/null
        [ -n "${FAKE_RESTORE_OUT:-}" ] && cat "$FAKE_RESTORE_OUT" >&2
        exit "${FAKE_RESTORE_RC:-0}" ;;
      psql)
        case "$*" in
          *"from pg_database"*) echo 1 ;;
          *) cat > /dev/null ;;
        esac
        exit 0 ;;
    esac
    exit 0 ;;
esac
echo "fake docker: unhandled call: $*" >&2
exit 1
