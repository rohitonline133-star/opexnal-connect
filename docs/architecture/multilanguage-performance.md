# Opexnal Multi-Language and Performance Architecture

Status: Proposed; implementation must be justified by repository evidence and benchmarks.
Date: 2026-12-12

## Current verified baseline

The default branch currently uses React 19, TypeScript, TanStack Start, Vite/Nitro, and a Node.js/Express backend. PostgreSQL access is provided through `pg`; Supabase JS is also a dependency. The deployment Dockerfile uses Node 22 Alpine. Capacitor packages are present for Android and iOS.

No Python, Rust, Go, or C++ runtime/service is established by the root package manifest or Dockerfile. Do not describe those languages as already implemented. Kotlin/native Android implementation must be verified in the Android source before being counted as present.

## Decision principle

Keep the existing TypeScript/Node.js application as the default. Introduce another language only when all of the following are true:

1. A measured bottleneck or concrete platform requirement exists.
2. A small prototype demonstrates a material improvement over a simpler TypeScript solution.
3. The operational cost, deployment footprint, security boundary, and maintenance burden are documented.
4. The new module has a narrow interface, tests, observability, and a rollback path.
5. The feature can be deployed without blocking the existing application.

Do not split code into microservices merely to increase the number of languages.

## Language ownership (conditional)

| Language | Appropriate responsibility | Entry condition |
| --- | --- | --- |
| TypeScript | Web UI, app-facing APIs, ordinary business logic | Existing default |
| SQL | PostgreSQL schema, migrations, indexes, query tuning | Existing database work |
| Python | Offline/async AI workflows, data jobs, model integration | Python ecosystem materially helps |
| Rust | Isolated security-sensitive or CPU-intensive components | Measured safety/performance need and maintained interface |
| Go | Independently scalable workers or network services | Concurrency/operations benefit is demonstrated |
| C++ | Specialized native media codecs or high-throughput image/video kernels | Profiling proves a native implementation is needed |
| Kotlin | Android-only platform integrations | Android source/build inspection confirms a native requirement |
| Other | A specific integration or proven technical advantage | ADR and benchmark required |

Rust and C++ must not duplicate responsibilities by default. Prefer a maintained library or managed media service over custom native media code unless profiling proves otherwise.

## Performance and reliability gates

Before/after measurements must cover the affected user journey and include:
- p50/p95/p99 request latency where applicable
- throughput under representative concurrency
- CPU and peak memory
- bundle size and startup impact for client-facing changes
- media processing time and output size for media changes
- database query count, query plans, and connection-pool saturation where applicable
- error rate and recovery behavior

Record hardware/runtime, dataset, load profile, sample count, and commands so results are reproducible. Never claim a speedup without measured results.

## Security and operations requirements

- Validate input at every service boundary; use authenticated, authorized service-to-service calls.
- Keep secrets in deployment secret storage/environment variables, never in source.
- Apply least privilege to database roles and service credentials.
- Set request, upload, memory, CPU, and execution limits.
- Use bounded queues, timeouts, retries with backoff, and idempotency where appropriate.
- Emit structured logs, metrics, traces, and actionable alerts without logging credentials or personal secrets.
- Document health checks, deploy/rollback, backup/restore, and data ownership.
- Do not expose internal services or PostgreSQL directly to the public internet.
- Do not promise that any architecture is unhackable or 100% secure.

## Delivery sequence

1. Audit all source directories, Android Gradle configuration, migrations, tests, CI workflows, deployment configuration, and current integrations.
2. Establish reproducible baseline build, test, bundle, and runtime measurements.
3. Rank bottlenecks by user impact and operational risk.
4. Propose one narrowly scoped change with an Architecture Decision Record (ADR).
5. Prototype and benchmark against the existing implementation.
6. Add only the winning implementation, tests, monitoring, documentation, and rollback path.
7. Run all repository quality checks and review the complete diff.
8. Open a pull request; merge only after required checks pass.

## Repository audit findings (2026-12-12)

The following findings were verified from the tracked default-branch files. They are engineering gaps to address in separate, narrowly scoped changes; this architecture-policy PR does not silently change production behavior.

| Area | Verified state | Consequence / next action |
| --- | --- | --- |
| API runtime | Node.js 22 / Express; PostgreSQL via `pg` | Keep as the primary API until profiling shows a concrete reason to split it. |
| Rate limiting | `backend/server.js` uses an in-process `Map`; source comment explicitly says to use shared storage for multi-instance production | Per-process counters do not coordinate across replicas or survive restarts. Add a shared limiter only after choosing and configuring a supported shared store; do not pretend local limits are globally enforced. |
| Media storage | Uploads are written to local `MEDIA_STORAGE_DIR`; README says the volume needs backup and has not been load-tested | Production requires durable object storage, lifecycle/deletion rules, backup/restore tests, and media load tests. |
| Authentication | Server-side sessions and revocation exist; access JWTs expire after one hour | Refresh-token rotation is not implemented. Design and test it as a separate security change before relying on long-lived mobile sessions. |
| Signup verification | Email OTP is implemented with a short expiry and attempt limits | SMS/phone OTP is not implemented; do not label phone verification as available. |
| Account recovery | Recovery intake/ticket tracking exists, but README says ownership verification, notification, and restoration workflow are incomplete | Requires a staffed/authorized review process and abuse controls before describing recovery as end-to-end. |
| Android project | Tracked `android/` tree contains generated Capacitor web assets and plugin scaffolding, but no tracked Gradle wrapper, `settings.gradle`, or `app/build.gradle` source project | Native Android build/release reproducibility cannot be verified from this checkout. Recreate/restore the native project via the approved Capacitor workflow and verify the complete Gradle project before claiming a signed release. |
| Media processing | `sharp` is a root dependency, but the audited API source does not call it | Do not add C++ for image/video processing until a real processing path is profiled and a native bottleneck is demonstrated. |
| AI integration | Existing AI client and AI routes are TypeScript-based | Python is optional, not a prerequisite. Keep the current integration unless a model/runtime dependency requires Python. |
| Deployment | Backend README documents a separate API host and says the web deployment needs its server-only API origin configured | Verify actual host configuration and live health checks before claiming production API connectivity. Repository access cannot inspect deployment secrets or prove a live database connection. |

### CI validation of this documentation PR

GitHub Actions run `48954244578` completed successfully on commit `41d24492c71f9ce09ba7876db8539c0acd0a435f`. Its steps passed: dependency installation, backend syntax check, production build, TypeScript check, changed-file lint, unit/security tests, Android Capacitor web-asset sync, and tracked-file byte scan. The Android asset sync step is not a native Gradle build or signed APK/AAB validation.

### Work still required before production readiness

- Configure and test a shared rate-limit store for multi-instance deployment.
- Move media to durable object storage and test upload/download/deletion, backup, and restore.
- Design refresh-token rotation and complete account-recovery operations.
- Decide whether SMS OTP is a real product requirement and integrate a legitimate provider if needed.
- Restore/verify a reproducible Android Gradle project and signed release workflow.
- Run API integration tests against a disposable PostgreSQL instance, plus load tests and observability checks.
- Verify the actual deployed API origin, database connectivity, email delivery, and health endpoint using authorized deployment access.

This document records architecture policy and audit findings, not completed runtime integrations. No Python, Rust, Go, C++, or Kotlin service is added by this change. No production deployment, database migration, Android native build, or live service configuration is changed by this PR.