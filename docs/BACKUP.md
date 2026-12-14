# Backup and recovery

Everything is in the MongoDB database `guardpatrol` — including incident photos / voice notes and face
templates (encrypted with `FACE_KEY`). One dump = all data. The `.env` is copied next to each dump because
without `FACE_KEY` the face templates cannot be read and without `JWT_SECRET` every session ends.

| | |
|---|---|
| Daily backup | `/root/projects/guardpatrol/backup.sh` (repo: `deploy/backup.sh`), root cron `15 21 * * *` (02:45 IST) |
| Where | `/root/backups/guardpatrol/gp-YYYYMMDD-HHMM.archive.gz` + `env-YYYYMMDD-HHMM`; `latest.archive.gz` link; 14 days kept |
| Log | `/var/log/guardpatrol-backup.log` |
| Off-server copy | office PC: `bash /d/gpdeploy/pull-backup.sh` → `D:\gpdeploy\backups` (30 kept). Run it weekly (or add a Windows scheduled task) |
| Most data you can lose | 24 h (one day between dumps) |

## Restore drill (do it monthly and after big changes)
```bash
bash /root/projects/guardpatrol/restore-drill.sh            # or: restore-drill.sh /root/backups/guardpatrol/gp-….archive.gz
```
It starts a **fresh, separate** mongod on 127.0.0.1:27099 in a temp folder, restores the dump there, prints
document counts per collection next to the live counts, checks an admin user with a password hash exists,
then stops it and deletes the folder. The live database is only read. Last result: `TEST_STATUS.md`.

## Full restore (real loss)
1. Stop the API: `pm2 stop guardpatrol-api`.
2. Put back the `.env` that belongs to the dump if the server is new: `cp env-YYYYMMDD-HHMM /root/projects/guardpatrol/api/.env`.
3. Restore (replaces the collections in the dump):
   ```bash
   URI=$(grep -m1 '^MONGO_URI=' /root/projects/guardpatrol/api/.env | cut -d= -f2-)
   mongorestore --uri="$URI" --archive=/root/backups/guardpatrol/gp-YYYYMMDD-HHMM.archive.gz --gzip --drop
   ```
   On a new server create the `guardpatrol` database user first (same password as in `MONGO_URI`).
4. `pm2 start guardpatrol-api`, check `https://guardpatrol.iotsoft.in/api/health`, log in, open Reports for the last day.
5. Phones keep their unsent scans / incidents and upload them again; repeats are recognised (clientId), so
   data made after the backup comes back as far as the phones still hold it.
