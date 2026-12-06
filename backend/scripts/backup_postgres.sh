#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

: "${DATABASE_URL:?DATABASE_URL must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

if ! [[ "$BACKUP_RETENTION_DAYS" =~ ^[0-9]+$ ]] || (( BACKUP_RETENTION_DAYS < 1 || BACKUP_RETENTION_DAYS > 3650 )); then
  echo "BACKUP_RETENTION_DAYS must be an integer between 1 and 3650" >&2
  exit 2
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
base="$BACKUP_DIR/phishguard-$stamp"

if [[ -n "${AGE_RECIPIENT:-}" ]]; then
  command -v age >/dev/null || { echo "age is required when AGE_RECIPIENT is set" >&2; exit 2; }
  output="$base.dump.age"
  temp_output="$output.tmp"
  trap 'rm -f "$temp_output"' EXIT
  pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" | age -r "$AGE_RECIPIENT" -o "$temp_output"
  mv "$temp_output" "$output"
elif [[ "${ALLOW_UNENCRYPTED_BACKUP:-false}" == "true" ]]; then
  echo "WARNING: creating an unencrypted database backup; store only on encrypted storage." >&2
  output="$base.dump"
  temp_output="$output.tmp"
  trap 'rm -f "$temp_output"' EXIT
  pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" --file "$temp_output"
  mv "$temp_output" "$output"
else
  echo "Set AGE_RECIPIENT for encrypted backups, or explicitly set ALLOW_UNENCRYPTED_BACKUP=true." >&2
  exit 2
fi

trap - EXIT
chmod 600 "$output"
sha256sum "$output" > "$output.sha256"
chmod 600 "$output.sha256"
find "$BACKUP_DIR" -maxdepth 1 -type f \\( -name 'phishguard-*.dump' -o -name 'phishguard-*.dump.age' \\) -mtime "+$BACKUP_RETENTION_DAYS" -delete
find "$BACKUP_DIR" -maxdepth 1 -type f \\( -name 'phishguard-*.dump.sha256' -o -name 'phishguard-*.dump.age.sha256' \\) -mtime "+$BACKUP_RETENTION_DAYS" -delete

echo "Backup created: $output"
echo "Checksum created: $output.sha256"
