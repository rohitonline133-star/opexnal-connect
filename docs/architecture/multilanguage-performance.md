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

## Current limitations

This document records an architecture policy, not completed runtime integrations. No Python, Rust, Go, C++, or Kotlin service is added by this change. The source audit and benchmark suite remain to be completed.