# Test status

| Date | Area | Result |
|---|---|---|
| 2026-12-12 | ui-kit: typecheck + build (from packages) | pass |
| 2026-12-12 | shared: subscription rules (7 tests) | pass |
| 2026-12-12 | server: 27 tests — tenant plugin (7), bridge (4), auth (7), isolation (4), subscription gate + limits (4), usage reporter (1) | pass |
| 2026-12-12 | server: production bundle (tsup) builds and starts | pass |
| 2026-12-12 | web: typecheck + build | pass |
| 2026-12-12 | web in Chrome vs local API: login, overview, add guard, subscription page, expired banner + 402 on add, supervisor forced password change | pass |

Spec coverage (PROJECT_SPEC.md): A1 ✔ A2 ✔ A3 ✔ (bridge side; billing side pending) A4 ✔ A5 ✔ (users route; later management routes reuse the same gate) A6 ✔ A7 ✔ B1 ✔.
Not yet tested: real billing platform calling the bridge; deployment.
