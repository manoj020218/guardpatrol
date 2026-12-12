# Tasks

Legend: [ ] pending · [~] in progress · [x] done. Milestone details: PROJECT_PLAN.md §5.

## M0 Approval
- [x] UI kit v0.1 (ui-kit/, private preview link published)
- [x] Trial set to 90 days in kit
- [x] Plan + persistent files
- [x] Client approved kit (12 Dec)
- [x] Owner decisions: domain, Play id, 10 guards / 2 sites, WhatsApp fallback, editable emergency numbers
- [x] Emergency numbers editable per site (kit), all guard text in Hindi + HINDI_STRINGS.md
- [ ] Owner checks HINDI_STRINGS.md

## M1 Foundation
- [ ] pnpm workspace; move kit components to packages/ui, status/i18n/types to packages/shared
- [ ] server skeleton: env config, Mongo, tenant plugin, zod, errors, audit, rate limit, tests (vitest + mongodb-memory-server)
- [ ] auth: users, roles/permissions, JWT + refresh, device sessions, OTP hook
- [ ] bridge provision + subscription state + gate + GET /subscription + usage reporter
- [ ] billing platform: product guardpatrol, signup, usage ingest, superadmin routes
- [ ] web: shell, login, role routing, subscription page + banners
- [ ] tenant isolation test suite

## M2 Guards and attendance
- [ ] guards CRUD + Excel import + limits; device binding
- [ ] mobile app skeleton (Capacitor 7), login, i18n, offline store
- [ ] face enrol (cap-face-liveness) + approval + encrypted template
- [ ] check-in/out face + GPS + manual fallback
- [ ] shifts, assignments, attendance rules, monthly grid, corrections, payroll Excel

## M3 Core patrol
- [ ] sites + map + emergency numbers (tenant defaults, per-site edit); checkpoints + tokens + replace/revoke + label PDF
- [ ] routes; schedule engine (Agenda) incl. overnight + random rounds
- [ ] guard home / round / live QR scan / 4 result screens
- [ ] missed / late / partial job + alerts

## M4 Reliability and fraud
- [ ] idempotent sync; offline round end to end
- [ ] reason-code engine + review queue
- [ ] mock location (Kotlin), time check, new device flow, random face check

## M5 Security operations
- [ ] incidents + media + lifecycle
- [ ] SOS fast path + supervisor alarm service + escalation + WhatsApp/SMS fallback
- [ ] notifications, escalation rules, handover

## M6 Commercial
- [ ] live dashboard + sockets; supervisor web; client portal
- [ ] 15 reports (PDF/Excel/CSV) + scheduled email
- [ ] branding; super admin plans editor

## M7 Production
- [ ] mandatory test list; battery; permissions; restart/reboot
- [ ] backups + restore drill; docs; signing key + AAB + Play listing

## M8 Marketing
- [ ] marketing/index.html + legal pages + signup form
- [ ] web demo mode (simulator + guard phone panel + presenter controls) → marketing/demo
- [ ] datasheet + guard user guide PDFs; deploy script (owner runs)
