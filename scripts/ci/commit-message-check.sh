#!/usr/bin/env bash
# Usage: commit-message-check.sh <rev-range>
# Fails if any commit message in the range carries an AI credit line (decision 146).
set -euo pipefail
range="${1:?rev range}"
bad=$(git log --format='%H %s%n%b' "$range" | grep -inE 'co-authored-by: *claude|generated with.*claude' || true)
if [ -n "$bad" ]; then
  echo "Commit messages must not carry an AI credit:" >&2
  echo "$bad" >&2
  exit 1
fi
echo "Commit messages are clean ($(git rev-list --count "$range") checked)."
