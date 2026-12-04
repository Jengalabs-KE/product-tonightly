# Sourced by nightly-backup.sh and backup-drill.sh. ONE list of the schemas that are backed up and restored.
# It must match APP_SCHEMAS in infra/staging/deploy.sh (branch oracle/p2stage). The Supabase-owned schemas
# (auth, storage, realtime, vault, extensions) belong to other roles: restoring them as postgres stops on
# "permission denied" and "must be owner", so they are never dumped. test.sh checks the two lists are equal.
APP_SCHEMAS=(public private pseudo ranking wh_export staging_ops)
SCHEMA_ARGS=(); for s in "${APP_SCHEMAS[@]}"; do SCHEMA_ARGS+=(-n "$s"); done
