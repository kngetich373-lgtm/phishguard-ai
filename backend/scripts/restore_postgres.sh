#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

BACKUP_FILE="${1:?Usage: restore_postgres.sh BACKUP_FILE}"
: "${RESTORE_DATABASE_URL:?RESTORE_DATABASE_URL must be set}"
: "${CONFIRM_RESTORE:?Set CONFIRM_RESTORE=YES after verifying the restore target}"
if [[ "$CONFIRM_RESTORE" != "YES" ]]; then
  echo "Restore cancelled: set CONFIRM_RESTORE=YES to acknowledge destructive replacement." >&2
  exit 2
fi
normalize_pg_url() {
  case "$1" in
    postgresql+asyncpg://*) printf 'postgresql://%s' "${1#postgresql+asyncpg://}" ;;
    postgresql://*) printf '%s' "$1" ;;
    postgres://*) printf 'postgresql://%s' "${1#postgres://}" ;;
    *) return 1 ;;
  esac
}
if [[ -n "${DATABASE_URL:-}" ]]; then
  source_normalized="$(normalize_pg_url "$DATABASE_URL")" || {
    echo "DATABASE_URL must be a PostgreSQL URL" >&2; exit 2;
  }
  restore_normalized="$(normalize_pg_url "$RESTORE_DATABASE_URL")" || {
    echo "RESTORE_DATABASE_URL must be a PostgreSQL URL" >&2; exit 2;
  }
  if [[ "$restore_normalized" == "$source_normalized" ]]; then
    echo "Refusing to restore onto DATABASE_URL; use an isolated recovery target." >&2
    exit 2
  fi
fi
[[ -f "$BACKUP_FILE" ]] || { echo "Backup file not found" >&2; exit 2; }
[[ -f "$BACKUP_FILE.sha256" ]] || { echo "Backup checksum file is required" >&2; exit 2; }
backup_dir="$(cd "$(dirname "$BACKUP_FILE")" && pwd)"
backup_name="$(basename "$BACKUP_FILE")"
(cd "$backup_dir" && sha256sum --check "$backup_name.sha256")

restore_args=(--no-owner --no-acl --exit-on-error --clean --if-exists --dbname="$RESTORE_DATABASE_URL")
if [[ "$BACKUP_FILE" == *.age ]]; then
  : "${AGE_IDENTITY:?AGE_IDENTITY must point to the private age identity file}"
  command -v age >/dev/null || { echo "age is required to decrypt this backup" >&2; exit 2; }
  age -d -i "$AGE_IDENTITY" "$BACKUP_FILE" | pg_restore "${restore_args[@]}" -
else
  pg_restore "${restore_args[@]}" "$BACKUP_FILE"
fi

echo "Restore completed. Run application smoke tests before promoting the recovered database."
