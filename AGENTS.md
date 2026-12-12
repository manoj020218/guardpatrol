# AGENTS.md — permanent instructions for every development session

1. Start each session by reading `PROGRESS.md`, then `TASKS.md`; open other files only as needed.
2. Requirements: `Guard Patrolling system.txt` (brief) + `PROJECT_SPEC.md`. Order: `PROJECT_PLAN.md`. Tech: `ARCHITECTURE.md`.
3. Owner overrides of the brief: **Capacitor + React** (not React Native), **MongoDB** (not PostgreSQL), billing through the iotsoft.in platform, **90-day trial**, 15-day grace.
4. Screens must match the approved `ui-kit`. Change a screen only after the owner/client approves the kit change.
5. Reuse before writing: EdgeFolio face + location + offline queue, Nurse Call alarm service, HotelQR/QRunlock labels, FireGuard bridge + marketing/demo pattern (see PROJECT_PLAN §2).
6. Every database query is tenant-scoped. Never return face templates from normal APIs. Never keep raw face photos unless the agency turns it on.
7. Never hard-code prices, credentials, tenant ids or production URLs; use env. Never print secrets.
8. SOS, check-in, scanning and reading data must never be blocked by subscription state.
9. Deploying to the VPS, publishing to Play, or anything public: owner confirms first.
10. Do not claim a feature works until its test passes; record results in `TEST_STATUS.md`.
11. Update `PROGRESS.md` after each finished task group; record the exact next action before a session ends.
12. Small patches, no unneeded dependencies, concise output.
