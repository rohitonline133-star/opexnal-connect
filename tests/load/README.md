# Opexnal API load-test starter

This is a small, safe smoke-test harness for the liveness/readiness endpoints. It is **not** a 20-billion-account benchmark and does not model authenticated feed, messaging, writes, media uploads, hot users, or cross-region traffic.

## Requirements

- Install k6 from the official k6 documentation for your operating system.
- Run Opexnal API against a disposable local database.
- Apply migrations and verify `/health/ready` returns HTTP 200 before starting.

## Local smoke test

```sh
k6 run tests/load/api-health.js
```

The default target is `http://127.0.0.1:4000`, at 5 requests/second for 1 minute.

## Controlled staging test

Only test infrastructure you own or have explicit approval to test. Start with a low rate and increase gradually:

```sh
BASE_URL=https://your-staging-host.example \
ALLOW_NONLOCAL_LOAD_TEST=true \
RATE=20 DURATION=2m PREALLOCATED_VUS=20 MAX_VUS=100 \
k6 run tests/load/api-health.js
```

Do not run high-volume tests against production or a third-party service without a written capacity window and rollback/monitoring plan. Do not jump directly to large rates. Monitor API CPU/memory, PostgreSQL active connections and latency, queue age, network egress, and error rates.

## What this test proves

It checks that the API liveness and readiness endpoints remain responsive under the configured probe load and that readiness includes a live PostgreSQL check. It does not prove that the social app can handle a given number of users. A real capacity program must include representative authenticated read/write workloads, media delivery, concurrency, soak testing, and region/database failure drills.
