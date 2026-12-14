# Deploy

## Trial server (now): 154.61.69.200, shared with other IOTSoft projects

| What | Where |
|---|---|
| Marketing site | `/var/www/guardpatrol.iotsoft.in` → https://guardpatrol.iotsoft.in/ |
| Web app | `/var/www/guardpatrol-app` → https://guardpatrol.iotsoft.in/app/ |
| API | `/root/projects/guardpatrol/api` (one-file bundle `server.js` + `package.json` + `.env`), pm2 `guardpatrol-api`, 127.0.0.1:3030 |
| nginx | `/api/` → 127.0.0.1:3030, `proxy_read_timeout 90s` and `proxy_buffering off` (SOS / wake long-polls), certbot SSL |
| MongoDB | shared mongod, own database `guardpatrol` and own user `guardpatrol` (authSource guardpatrol) |
| Backups | `/root/projects/guardpatrol/backup.sh`, cron 21:15 UTC (02:45 IST) → `/root/backups/guardpatrol` (14 days); see `BACKUP.md` |
| Credentials | `D:\gpdeploy\CREDENTIALS.txt` (office PC) + server copy; never in git |

Redeploy from the office PC (Git Bash):

```bash
pnpm -r build
bash /d/gpdeploy/app.sh      # API + web; installs API deps only when package.json changed; prints health checks
bash /d/gpdeploy/site.sh     # marketing site
```
The scripts read the server password from `D:\plink_git.bat` and never print it. The API bundle must stay
one file: no dynamic `import()` in `server/src` (tsup would split it; app.sh copies all `dist/*.js` anyway).

### Server `.env` (API)
Created on the server with generated secrets: `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=3030`, `MONGO_URI`,
`JWT_SECRET`, `BRIDGE_SECRET` (same value as `GUARDPATROL_BRIDGE_SECRET` in billing), `FACE_KEY`,
`CORS_ORIGINS`, `WA_URL` (billing whatsapp-service), `SMTP_URL` + `MAIL_FROM` (Gmail iotsoft.in@gmail.com app password).
After changing it: `pm2 restart guardpatrol-api --update-env`.
**FACE_KEY must never change** — saved face templates can only be read with it (a new key = every guard re-enrols).

## Production move (later, owner decides)
1. New server: Node 20, pm2, nginx, certbot, MongoDB 7 (replica set of 1 is enough; enables point-in-time later).
2. Copy the API `.env` from the trial server (same FACE_KEY / JWT_SECRET / BRIDGE_SECRET).
3. Restore the latest backup (`BACKUP.md` → full restore), deploy with app.sh / site.sh pointed at the new host.
4. Move DNS of guardpatrol.iotsoft.in, run certbot, check `/api/health`, log in, run the restore drill there.
5. Billing platform: point the Guard Patrol bridge URL at the new host; check one provision + usage report.
