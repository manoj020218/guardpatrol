# Load test — 2026-12-14T10:11 (Asia/Kolkata round time 15:41)
Machine: 4 × Intel(R) Core(TM) i3-7100 CPU @ 3.90GHz, 16 GB RAM (4 GB free at start). MongoDB 7 + API + load generator all on this one PC.

Seed: 50 active agencies through the API (100 sites, 400 checkpoints, 500 guards on duty) in 499 s
Seed: background data written in 48 s → totals 100 agencies, 1000 sites, 10000 guards, 56200 rounds, 216000 scans (7 days history for all 1000 sites)
Database operations per request: {"insert":1,"query":13.3,"update":0.4,"getmore":0.5,"command":2.5}
CPU during phase: API 117% of one core (48.3 ms per request), MongoDB 58%, load generator 14% — machine has 4 logical cores

## A. patrol scans: 500 guards × 4 checkpoints (concurrency 100)
2000 requests in 82.6 s = **24 req/s**; latency ms {"n":2000,"p50":4300,"p95":6426,"p99":7186,"max":7876}; results {"ok":2000}

## Dashboard while scanning
1100 requests; latency ms {"n":1100,"p50":2634,"p95":3712,"p99":5084,"max":5465}; results {"200":1100}
Database operations per request: {"insert":1,"query":8}
CPU during phase: API 107% of one core (25.6 ms per request), MongoDB 47%, load generator 20% — machine has 4 logical cores

## B. burst: 500 scans sent at once (concurrency 500)
500 requests in 12.0 s = **42 req/s**; latency ms {"n":500,"p50":11162,"p95":11840,"p99":12008,"max":12025}; results {"ok":500}
Database operations per request: {"query":4.1,"update":0.1}
CPU during phase: API 107% of one core (11.8 ms per request), MongoDB 52%, load generator 22% — machine has 4 logical cores

## C. duplicate uploads (offline replay) (concurrency 100)
2000 requests in 21.9 s = **91 req/s**; latency ms {"n":2000,"p50":1094,"p95":1215,"p99":1279,"max":1404}; results {"ok":2000}
Report site_patrol (json), 7 days, 2 sites: 200 in 220 ms
Report site_patrol (pdf), 7 days, 2 sites: 200 in 343 ms
Report checkpoint (xlsx), 7 days, 2 sites: 200 in 521 ms
Report client_compliance (pdf), 7 days, 2 sites: 200 in 110 ms

Checks: 100 of 100 live rounds completed / in progress; 4500 live scan records (expected 4500: A 2000 + B 500 + first upload before C 2000; the C repeats added none)
API still healthy after the run: yes. Total run 743 s.

These are measurements of one run on a developer PC, not a guaranteed capacity. Production (dedicated server, MongoDB on its own disk) will differ.

## Baseline: what one database call costs on this PC (`npx tsx load/bench-query.ts`)
| | wall | CPU in the API process |
|---|---|---|
| Mongoose findById (lean) | 2.8 ms | 2.9 ms |
| Mongoose create | 2.5 ms | 2.8 ms |
| raw MongoDB driver findOne | 1.7 ms | 1.5 ms |

A scan makes ~11 database calls, so ~30 ms of API CPU per scan here is simply this PC's cost per call
(a typical Linux server does one call in ~0.1–0.3 ms). The profile showed no hot spot in our own code.

## What this means (2026-12-14)
- **Correct under load**: 4,500 scans + 2,000 repeats + 1,100 dashboard reads, 0 errors, no lost scan, no
  duplicate record (repeats answered from the first record), all 100 live rounds counted, API healthy after.
- **Speed on this PC**: one API process tops out at ~25–40 scans/s (one CPU core busy); a burst of 500
  at once is answered within 12 s; dashboards 2–5 s while saturated. Reports on design-size data < 1 s.
- **Need at the design target** (estimate): 10,000 guards × hourly rounds × ~5 points ≈ 14 scans/s
  average; if every round starts on the hour and is walked in 10 min ≈ 80 scans/s at peak. On this PC
  that peak would queue for a few seconds (phones retry; nothing is lost). The production server must be
  measured: run `bench-query.ts` there before go-live; if one call costs < 0.5 ms CPU, one process
  covers the peak with room to spare.
- **If more is needed**: fewer calls per scan (cache agency settings / site for a few seconds), then
  several API processes — which first needs the shared wake-up channel (see docs/KNOWN_LIMITATIONS.md).
