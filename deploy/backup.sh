#!/bin/bash
# Daily backup of the Guard Patrol database (incident photos / voice notes are inside it).
# Cron (root, server clock is UTC → 02:45 IST): 15 21 * * * /bin/bash /root/projects/guardpatrol/backup.sh >> /var/log/guardpatrol-backup.log 2>&1
# Keeps 14 daily copies in /root/backups/guardpatrol. Off-server copy: pull-backup.sh on the office PC.
set -euo pipefail
umask 077
APP=/root/projects/guardpatrol
OUT=/root/backups/guardpatrol
KEEP_DAYS=14
mkdir -p "$OUT"
URI=$(grep -m1 '^MONGO_URI=' "$APP/api/.env" | cut -d= -f2-)
STAMP=$(date +%Y%m%d-%H%M)
F="$OUT/gp-$STAMP.archive.gz"
mongodump --quiet --uri="$URI" --archive="$F.part" --gzip
mv "$F.part" "$F"
# secrets needed to read face templates and log users in after a restore (root-only file)
cp "$APP/api/.env" "$OUT/env-$STAMP"
find "$OUT" -maxdepth 1 \( -name 'gp-*.archive.gz' -o -name 'env-*' \) -mtime +$KEEP_DAYS -delete
ln -sfn "$F" "$OUT/latest.archive.gz"
echo "$(date -Is) ok $(du -h "$F" | cut -f1) $F"
