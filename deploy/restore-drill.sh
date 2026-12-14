#!/bin/bash
# Restore drill (spec G3): restore a backup into a FRESH, throw-away mongod on 127.0.0.1:27099,
# compare document counts with the live database, then remove it. The live database is only read.
# Usage: bash restore-drill.sh [backup.archive.gz]   (default: latest)
set -euo pipefail
umask 077
APP=/root/projects/guardpatrol
F=${1:-/root/backups/guardpatrol/latest.archive.gz}
F=$(readlink -f "$F")
D=$(mktemp -d /tmp/gp-drill.XXXX)
PORT=27099
cleanup() { mongosh --quiet --port $PORT --eval 'db.getSiblingDB("admin").shutdownServer()' >/dev/null 2>&1 || true; sleep 1; rm -rf "$D"; }
trap cleanup EXIT
echo "backup: $F ($(du -h "$F" | cut -f1), $(date -r "$F" -Is))"
mongod --dbpath "$D" --port $PORT --bind_ip 127.0.0.1 --fork --logpath "$D/mongod.log" >/dev/null
T0=$(date +%s)
mongorestore --quiet --port $PORT --archive="$F" --gzip
echo "restored in $(( $(date +%s) - T0 )) s"
URI=$(grep -m1 '^MONGO_URI=' "$APP/api/.env" | cut -d= -f2-)
COUNT='const d=db.getSiblingDB("guardpatrol"); d.getCollectionNames().sort().map(c=>c+" "+d.getCollection(c).countDocuments()).join("\n")'
mongosh --quiet --port $PORT --eval "$COUNT" > "$D/restored.txt"
mongosh --quiet "$URI" --eval "$COUNT" > "$D/live.txt"
echo "collection  restored  live-now"
join -a1 -a2 -e0 -o 0,1.2,2.2 "$D/restored.txt" "$D/live.txt" | column -t
N=$(wc -l < "$D/restored.txt")
[ "$N" -gt 0 ] || { echo "FAIL: nothing restored"; exit 1; }
# a login works against the restored copy: the demo admin exists with a password hash
mongosh --quiet --port $PORT --eval 'const u=db.getSiblingDB("guardpatrol").users.findOne({role:"agency_admin"},{passwordHash:1}); if(!u||!u.passwordHash) quit(2); print("admin user with password hash: yes")'
echo "DRILL OK: $N collections restored into a fresh database (live counts may be higher = data added since the backup)"
