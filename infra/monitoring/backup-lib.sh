# Sourced by nightly-backup.sh, verify-backup.sh, restore.sh, deletion-list.sh and backup-drill.sh.
# Settings, the encryption, the database helpers and the one check of a backup file. Nothing runs on source.
# The caller sets HERE (this folder) first.

ROOT=$(cd "$HERE/../.." && pwd)
ENV_FILE="${MONITORING_ENV_FILE:-$HERE/monitoring.env}"
if [ -f "$ENV_FILE" ]; then set -a; . "$ENV_FILE"; set +a; fi
# shellcheck source=schemas.sh
. "$HERE/schemas.sh"

DB=${STAGING_DB:-tonightly_staging}
DB_CONTAINER=${SUPABASE_DB_CONTAINER:-supabase_db_tonightly}
# How commands reach Postgres. Default: inside the Supabase container. A test can set PG_PREFIX=env.
PG_PREFIX=${PG_PREFIX:-docker exec -i $DB_CONTAINER}
ADMIN_USER=${DRILL_ADMIN_USER:-supabase_admin}
BACKUP_ROOT=${STAGING_BACKUPS:-$ROOT/infra/staging/backups}
NIGHTLY="$BACKUP_ROOT/nightly"
# The list of people who asked to be deleted or were deleted. Beside the backups, never inside one.
DELETION_FILE="$BACKUP_ROOT/deletion-list.gpg"
# The passphrase file. On the server only, never in git. Lose it and every backup is unreadable.
BACKUP_KEY_FILE=${BACKUP_KEY_FILE:-$HOME/.config/plansy/backup.key}

# The rules for old files (docs/runbooks/restore.md states them).
KEEP=${KEEP_BACKUPS:-7}              # newest backups kept
KEEP_DAYS=${BACKUP_KEEP_DAYS:-30}    # and none older than this, except the newest one
LIST_DAYS=${DELETION_LIST_DAYS:-45}  # deletion list entries kept this long; a backup this old is never restored

DUMP_KEEP_DAYS=${DUMP_KEEP_DAYS:-7}  # deploy.sh's plain dumps: not encrypted, so gone after this many days (the same rule as in deploy.sh)

# Photo store: the Supabase Storage API. Empty means photos are not switched on.
STORAGE_API=${BACKUP_STORAGE_URL:-}
[ -n "$STORAGE_API" ] || [ -z "${SUPABASE_URL:-}" ] || STORAGE_API="${SUPABASE_URL%/}/storage/v1"
STORAGE_KEY=${BACKUP_STORAGE_KEY:-${SUPABASE_SERVICE_ROLE_KEY:-}}

# Harmless pg_restore errors on the Supabase image (see backup-drill.sh).
ALLOWED_ERRORS=${DRILL_ALLOWED_ERRORS:-'schema "public" already exists|permission denied to change default privileges'}
# How an empty database is prepared: supabase (extensions, vault, managed schemas), schemas (managed only), none.
PREP=${DRILL_SCRATCH_PREP:-supabase}

die() { echo "STOP: $*" >&2; exit 1; }
usage_die() { echo "STOP: $*" >&2; exit 2; }

check_settings() {
  [[ "$KEEP" =~ ^[0-9]+$ ]] && [ "$KEEP" -ge 3 ] || usage_die "KEEP_BACKUPS must be a number, 3 or more."
  [[ "$KEEP_DAYS" =~ ^[0-9]+$ ]] && [[ "$LIST_DAYS" =~ ^[0-9]+$ ]] && [ "$KEEP_DAYS" -ge 7 ] && [ "$LIST_DAYS" -gt "$KEEP_DAYS" ] \
    || usage_die "BACKUP_KEEP_DAYS must be 7 or more, and DELETION_LIST_DAYS larger than it."
  [[ "$DUMP_KEEP_DAYS" =~ ^[0-9]+$ ]] && [ "$DUMP_KEEP_DAYS" -ge 1 ] && [ "$DUMP_KEEP_DAYS" -le 30 ] || usage_die "DUMP_KEEP_DAYS must be 1 to 30."
  [[ "$DB" =~ ^[a-z_][a-z0-9_]{2,40}$ ]] && [ "$DB" != postgres ] || usage_die "STAGING_DB must be a plain name and not 'postgres'."
  case "$PREP" in supabase|schemas|none) ;; *) usage_die "DRILL_SCRATCH_PREP must be supabase, schemas or none." ;; esac
}

need_key() {
  [ -f "$BACKUP_KEY_FILE" ] || die "no key file at $BACKUP_KEY_FILE (docs/runbooks/restore.md, 'The key')."
  case "$(stat -c %a "$BACKUP_KEY_FILE")" in 400|600) ;; *) die "the key file must be readable by its owner only (chmod 600 $BACKUP_KEY_FILE)." ;; esac
  [ "$(head -1 "$BACKUP_KEY_FILE" | tr -d '\n' | wc -c)" -ge 32 ] || die "the key in $BACKUP_KEY_FILE is shorter than 32 characters."
}

# ---- Work folder. It holds plain copies of the data while a script runs: owner only, removed on exit. ----
WORKDIR=""
make_workdir() {
  umask 077
  mkdir -p "$BACKUP_ROOT"
  # A run that was killed can leave plain data behind. Anything older than a day is nobody's.
  find "$BACKUP_ROOT" -maxdepth 1 -type d -name '.work-*' -mtime +0 -exec rm -rf -- {} + 2>/dev/null || true
  WORKDIR=$(mktemp -d "$BACKUP_ROOT/.work-XXXXXX")
  mkdir -m 700 "$WORKDIR/gnupg"
}
drop_workdir() {
  [ -n "$WORKDIR" ] || return 0
  gpgconf --homedir "$WORKDIR/gnupg" --kill gpg-agent >/dev/null 2>&1 || true
  rm -rf -- "${WORKDIR:?}"; WORKDIR=""
}

# ---- Encryption: gpg, AES-256, with its own integrity check (a changed or cut file does not decrypt). ----
gpg_run() { gpg --homedir "$WORKDIR/gnupg" --batch --quiet --no-tty --pinentry-mode loopback --no-symkey-cache --passphrase-file "$BACKUP_KEY_FILE" "$@"; }
encrypt_to() { gpg_run --symmetric --cipher-algo AES256 --compress-algo none --output "$1"; }   # plain text on stdin
decrypt_file() { gpg_run --decrypt "$1"; }

# ---- Database ----
pg_admin() { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U "$ADMIN_USER" "$@"; }
pg_owner() { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres "$@"; }
db_exists() { [ "$(pg_admin -d postgres -c "select 1 from pg_database where datname = '$1'")" = 1 ]; }

# One line per table: schema.table|row count. Exact counts, only the schemas in schemas.sh (the ones backed up and restored).
SCHEMA_LIST=$(printf "'%s'," "${APP_SCHEMAS[@]}"); SCHEMA_LIST=${SCHEMA_LIST%,}
COUNT_SQL="select table_schema || '.' || table_name || '|' ||
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
  from information_schema.tables where table_type = 'BASE TABLE'
  and table_schema in ($SCHEMA_LIST)
  order by 1"
# The rights a dump of our schemas can lose without any count changing: default privileges (what a function made later
# allows), who may use each schema, and the row policies, ours and those our migrations put on Supabase's own tables.
# One line each. Read with an empty search_path, so a policy's text reads the same in both databases.
RIGHTS_SCHEMAS="$SCHEMA_LIST,'extensions','auth','realtime','storage','vault'"
RIGHTS_SQL="select line from (
    select 'default privileges|' || r.rolname || '|' || coalesce(n.nspname, '(every schema)') || '|' || d.defaclobjtype::text || '|' || coalesce((
        select string_agg(x.who, ',' order by x.who) from (
          select case when a.grantee = 0 then 'public' else coalesce(g.rolname, a.grantee::text) end || '=' || a.privilege_type || case when a.is_grantable then '*' else '' end as who
            from aclexplode(d.defaclacl) a left join pg_roles g on g.oid = a.grantee) x), '') as line
      from pg_default_acl d join pg_roles r on r.oid = d.defaclrole left join pg_namespace n on n.oid = d.defaclnamespace
    union
    select 'schema|' || n.nspname || '|' || case when a.grantee = 0 then 'public' else coalesce(g.rolname, a.grantee::text) end || '|' || a.privilege_type || case when a.is_grantable then '*' else '' end
      from pg_namespace n cross join lateral aclexplode(coalesce(n.nspacl, acldefault('n', n.nspowner))) a left join pg_roles g on g.oid = a.grantee
     where n.nspname in ($RIGHTS_SCHEMAS)
    union
    select 'policy|' || p.schemaname || '|' || p.tablename || '|' || p.policyname || '|' || p.permissive || '|' || p.cmd || '|' || array_to_string(p.roles, ',')
        || '|' || translate(coalesce(p.qual, '-'), e'\\n', ' ') || '|' || translate(coalesce(p.with_check, '-'), e'\\n', ' ')
      from pg_policies p where p.schemaname in ($RIGHTS_SCHEMAS)
  ) rights order by line"
# Foreign keys from the backed-up schemas into a table outside them. Today there is one: public.users.id -> auth.users.id.
# The dump does not hold those tables' rows, so in a new database they are empty and the key could not be restored once
# an account exists. A restore brings tables and rows first, copies ONLY the key column(s) from the restored table into the
# outside table, and then restores the constraints. No other column of auth.users (phone, email) is read or copied.
# One line per key: schema.table.constraint|outside table (columns)|restored table (columns)|the statement, which returns the rows added.
FK_SQL="select n.nspname || '.' || r.relname || '.' || c.conname
    || '|' || fn.nspname || '.' || f.relname || ' (' || k.refcols || ')'
    || '|' || n.nspname || '.' || r.relname || ' (' || k.cols || ')'
    || '|' || format('with added as (insert into %I.%I (%s) select distinct %s from %I.%I where %s on conflict do nothing returning 1) select count(*) from added',
                     fn.nspname, f.relname, k.refcols, k.cols, n.nspname, r.relname, k.notnull)
  from pg_constraint c
  join pg_class r on r.oid = c.conrelid join pg_namespace n on n.oid = r.relnamespace
  join pg_class f on f.oid = c.confrelid join pg_namespace fn on fn.oid = f.relnamespace
  cross join lateral (
    select string_agg(quote_ident(fa.attname), ', ' order by u.ord) as refcols,
           string_agg(quote_ident(a.attname), ', ' order by u.ord) as cols,
           string_agg(quote_ident(a.attname) || ' is not null', ' and ' order by u.ord) as notnull
    from unnest(c.conkey, c.confkey) with ordinality u(att, fatt, ord)
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = u.att
    join pg_attribute fa on fa.attrelid = c.confrelid and fa.attnum = u.fatt) k
  where c.contype = 'f' and c.conparentid = 0
    and n.nspname in ($SCHEMA_LIST) and fn.nspname not in ($SCHEMA_LIST)
  order by 1"

# ---- One snapshot for the dump and the counts, so they describe exactly the same moment. ----
# One psql session that stays open: it opens a repeatable-read transaction and exports its snapshot.
SW=""; SR=""; SNAPID=""
snap_open() {
  coproc SNAPC { $PG_PREFIX psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres -d "$DB"; }
  SR=${SNAPC[0]}; SW=${SNAPC[1]}
  printf "begin isolation level repeatable read;\nselect 'SNAP=' || pg_export_snapshot();\n" >&"$SW"
  local line
  while read -r -t 30 -u "$SR" line; do case "$line" in SNAP=*) SNAPID=${line#SNAP=}; return 0 ;; esac; done
  return 1
}
snap_query() { # snap_query "<one statement, no trailing semicolon>": its rows, read inside the open snapshot
  printf '%s;\nselect %s;\n' "$(tr '\n' ' ' <<<"$1")" "'END'" >&"$SW"
  local line out=""
  while read -r -t 300 -u "$SR" line; do [ "$line" = END ] && { printf '%s' "$out"; return 0; }; out+="${out:+$'\n'}$line"; done
  return 1
}
snap_close() { if [ -n "$SW" ]; then { printf 'commit;\n' >&"$SW"; } 2>/dev/null || true; eval "exec $SW>&-"; SW=""; fi; }

# ---- A new database, prepared the way Supabase prepares one (no migration, no data) ----
# Realtime policies are left out: they come from our migrations and call functions that are not there yet.
without_realtime_policies() {
  awk '
    /^-- Name: .*; Type: POLICY; Schema: realtime;/ || /^-- Name: POLICY .*; Type: COMMENT; Schema: realtime;/ { skip = 1; next }
    /^-- (Name|Data for Name): / || /^-- PostgreSQL database dump complete/ || /^\\unrestrict / { skip = 0 }
    !skip
  '
}
prepare_database() { # prepare_database <db>: safe to run on an empty database that already has some of it
  local db=$1 log
  if [ "$PREP" = supabase ]; then
    pg_admin -d "$db" <"$HERE/drill-scratch.sql" >/dev/null || { echo "could not prepare $db (extensions, vault)" >&2; return 1; }
  fi
  if [ "$PREP" != none ] && [ -z "$(pg_admin -d "$db" -c "select 1 from pg_namespace where nspname = 'auth'")" ]; then
    # Any error in the copy stops it (ON_ERROR_STOP, pipefail): a half-copied auth schema must not look like a prepared database.
    log=$(mktemp)
    $PG_PREFIX pg_dump -U "$ADMIN_USER" -d postgres --schema-only --no-publications --no-subscriptions -n auth -n realtime -n storage \
      | without_realtime_policies | pg_admin -d "$db" >/dev/null 2>"$log" \
      || { head -3 "$log" | sed 's/^/      /' >&2; rm -f "$log"; echo "could not copy the managed schemas into $db" >&2; return 1; }
    rm -f "$log"
  fi
  # Realtime keeps one partition a day; staging's database has a catch-all one (apps/api/scripts/test-db.sh). Same here.
  if [ "$PREP" = supabase ] && [ "$(pg_admin -d "$db" -c "select 1 from pg_class where oid = to_regclass('realtime.messages') and relkind = 'p'")" = 1 ]; then
    pg_admin -d "$db" -c "set client_min_messages = warning" -c "create table if not exists realtime.messages_default partition of realtime.messages default" >/dev/null \
      || { echo "could not prepare realtime.messages in $db" >&2; return 1; }
  fi
}

# ---- The connection pg_restore builds tables and indexes on ----
# A parallel build of a vector (HNSW) index reserves maintenance_work_mem (64 MB) in shared memory, and the database
# container has 64 MB of it in all: "could not resize shared memory segment". So every restore builds its indexes with
# one process. Only the restore's own connection is set; the server's settings are not changed.
RESTORE_OPTIONS='-c max_parallel_maintenance_workers=0'
restore_conn() { printf "dbname=%s options='%s'" "$1" "$RESTORE_OPTIONS"; }   # restore_conn <db>: for pg_restore -d

# ---- One backup file: decrypt it into a folder and check every part. ----
# A backup is <name>.backup.gpg (a tar, encrypted) with <name>.backup.gpg.sha256 beside it.
# check_backup <file> <empty folder>: returns 1 with the reason on stderr. Needs the key and pg_restore.
check_backup() {
  local f=$1 out=$2 err
  [ -s "$f" ] || { echo "the file is missing or empty" >&2; return 1; }
  [ -f "$f.sha256" ] || { echo "the checksum file beside it is missing" >&2; return 1; }
  [ "$(sha256sum "$f" | cut -d' ' -f1)" = "$(cut -d' ' -f1 "$f.sha256")" ] \
    || { echo "the file does not match its checksum: damaged or cut short" >&2; return 1; }
  if ! decrypt_file "$f" 2>"$WORKDIR/gpg.err" >"$out/bundle.tar"; then
    echo "it does not decrypt (wrong key, damaged or cut short): $(head -1 "$WORKDIR/gpg.err")" >&2; rm -f "$out/bundle.tar"; return 1
  fi
  tar -xf "$out/bundle.tar" -C "$out" 2>/dev/null || { echo "the archive inside is damaged" >&2; return 1; }
  rm -f "$out/bundle.tar"
  [ -f "$out/SHA256SUMS" ] && [ -f "$out/manifest.tsv" ] && [ -f "$out/counts.tsv" ] && [ -s "$out/rights.tsv" ] && [ -s "$out/db.dump" ] \
    || { echo "a part is missing from the backup" >&2; return 1; }
  err=$( (cd "$out" && sha256sum --check --quiet --strict SHA256SUMS) 2>&1) || { echo "a part is damaged: $(head -1 <<<"$err")" >&2; return 1; }
  [ "$(cd "$out" && find . -type f ! -name SHA256SUMS | wc -l)" = "$(wc -l <"$out/SHA256SUMS")" ] || { echo "a file inside is not on the backup's own list" >&2; return 1; }
  # Read the whole dump (needs no database). --list is not enough: it only reads the table of contents at the start.
  $PG_PREFIX pg_restore -f /dev/null <"$out/db.dump" >/dev/null 2>&1 || { echo "the database dump inside cannot be read to the end" >&2; return 1; }
  [ -s "$out/counts.tsv" ] || { echo "it holds no row counts" >&2; return 1; }
}
# The deletion list, opened into $WORKDIR/list, $WORKDIR/entries (accounts) and $WORKDIR/guests. Fails on a file that does not decrypt or lost lines.
read_deletion_list() {
  decrypt_file "$DELETION_FILE" >"$WORKDIR/list" 2>/dev/null || return 1
  [ "$(head -1 "$WORKDIR/list")" = "#plansy-deletion-list v1" ] || return 1
  awk -F'\t' '!/^#/ && $1 != "guest"' "$WORKDIR/list" >"$WORKDIR/entries"
  awk -F'\t' '$1 == "guest"' "$WORKDIR/list" >"$WORKDIR/guests"
  [ "$(tail -1 "$WORKDIR/list")" = "#end $(cat "$WORKDIR/entries" "$WORKDIR/guests" | wc -l)" ]
}
manifest() { awk -F'\t' -v k="$2" '$1 == k {print $2}' "$1/manifest.tsv"; }   # manifest <folder> <key>

backup_files() { { ls -1 "$NIGHTLY"/plansy-*.backup.gpg 2>/dev/null || true; } | awk -F/ '{n=$NF; sub(/\.backup\.gpg$/, "", n); print substr(n, length(n) - 15) "\t" $0}' | sort -r | cut -f2-; }   # newest first
newest_backup() { backup_files | sed -n 1p; }   # sed reads it all: head would break the pipe under pipefail
# The UTC time in a backup's name, as seconds since 1970.
backup_time() {
  local n=${1##*/}; n=${n%.backup.gpg}; n=${n##*-}
  [[ "$n" =~ ^([0-9]{4})([0-9]{2})([0-9]{2})T([0-9]{2})([0-9]{2})([0-9]{2})Z$ ]] || return 1
  date -u -d "${BASH_REMATCH[1]}-${BASH_REMATCH[2]}-${BASH_REMATCH[3]} ${BASH_REMATCH[4]}:${BASH_REMATCH[5]}:${BASH_REMATCH[6]}" +%s
}
