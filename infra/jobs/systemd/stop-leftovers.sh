#!/usr/bin/env bash
# ExecStopPost of plansy-places.service. The places import runs in a Docker container, which is not part of the
# unit: when systemd cuts the job off (time limit, kill, stop), the container would go on writing and the next
# run would start a second import beside it. This removes it. When the runner ended by itself it has already
# dealt with its containers, so nothing is done (a container of a run started by hand is left alone).
#
#   bash infra/jobs/systemd/stop-leftovers.sh places      (systemd sets SERVICE_RESULT and EXIT_CODE)
set -uo pipefail
JOB=${1:-}
[[ "$JOB" =~ ^[a-z][a-z0-9-]{1,30}$ ]] || { echo "usage: stop-leftovers.sh <job>" >&2; exit 2; }
case "${SERVICE_RESULT:-}:${EXIT_CODE:-}" in
  timeout:*|*:killed|*:dumped) ;;
  *) exit 0 ;;
esac
command -v docker >/dev/null 2>&1 || exit 0
# Only the containers this run of the unit started. Without systemd's run id none can be told apart.
[ -n "${INVOCATION_ID:-}" ] || exit 0
ids=$(timeout 30 docker ps -q --filter "name=^plansy-job-$JOB-[0-9]+-[0-9]+-$INVOCATION_ID\$") || { echo "could not ask docker for leftover containers" >&2; exit 1; }
for id in $ids; do
  echo "removing the import container $id left by the stopped $JOB job"
  timeout 60 docker rm -f "$id" || exit 1
done
exit 0
