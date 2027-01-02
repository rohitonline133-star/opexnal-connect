# Opexnal global-scale architecture and readiness

## Goal and honest capacity statement

Opexnal must not impose an arbitrary registered-account ceiling in product logic. The long-term design target is 20 billion registered accounts, with capacity added by horizontal expansion and regional cells. This document is an architecture target, not a claim that the current application can serve 20 billion accounts or concurrent sessions. Capacity must be demonstrated by workload-specific load tests, failure tests, and production telemetry.

Registered accounts, monthly active users, peak concurrent users, requests per second, and media egress are separate capacity dimensions. Infrastructure sizing must use measured traffic profiles for each.

## Current source-level blockers

The current first-party backend is a single Express process with a single configured PostgreSQL pool. The following are explicit scale blockers until replaced or bounded:

1. WebSocket delivery uses a process-local `Map` (`socketsByUser`). A message sent through one API instance cannot reach a user connected to another instance.
2. Media uploads use local filesystem storage (`MEDIA_STORAGE_DIR`). Local or ephemeral disks are not a shared, regionally replicated media store.
3. PostgreSQL is configured as one connection endpoint. A single database instance is a failure and throughput bottleneck; increasing API replicas alone can overload it.
4. The API process keeps rate-limit fallback state in memory when PostgreSQL is absent. That fallback is development-only and is not a distributed production control.
5. The transactional outbox publisher and consumer need separately deployed, monitored workers and idempotent consumers before event delivery can be treated as production-grade.
6. The current Render Blueprint uses a free web service, a small connection pool, and a temporary media directory. It is a development/deployment starting point, not global production infrastructure.
7. There is no verified multi-region deployment, regional failover exercise, global traffic test, or 20-billion-account benchmark in this repository evidence.

Do not remove these constraints from documentation or mark them complete until implementation and operational tests prove otherwise.

## Target architecture

### 1. Regional cells

Deploy independent application cells in multiple geographic regions. Each cell contains stateless API instances, background workers, regional caches, and regional observability. Global traffic management routes requests to healthy regions. A cell must be able to fail without taking every region offline.

Keep user-facing services stateless. Do not store authoritative sessions, rate limits, socket registries, or job state only in process memory.

### 2. Account and relational data

Keep PostgreSQL as Opexnal's relational source of truth, but do not scale a single PostgreSQL node vertically forever. Introduce a shard directory and a tested routing layer. Partition high-volume entities by a stable account or tenant key (initially user ID), with explicit ownership rules for cross-user relationships.

Use separate workload paths for:
- account identity and security-critical writes;
- social graph and content metadata;
- messaging and conversation history;
- analytics and search projections.

Use read replicas for read scaling where consistency permits. Use shard-level connection budgets and a pooler. Cross-region replicas are not a substitute for a write-routing and conflict strategy. Define data residency, recovery point objective (RPO), recovery time objective (RTO), and retention before choosing synchronous or asynchronous replication.

### 3. Media and large objects

Move photo/video bytes out of API-local disks into durable object storage with versioning, lifecycle policies, integrity checks, encryption, regional replication, and CDN delivery. Keep metadata and ownership records in PostgreSQL. Uploads should use short-lived signed upload/download permissions; API servers should not proxy all media bytes.

### 4. Events, messaging, and real-time delivery

Continue using a transactional outbox for events written with relational transactions. Publish to a durable broker with bounded retries, dead-letter handling, idempotency keys, and replay controls. Use a shared real-time fanout layer so WebSocket connections on any API instance can receive events. Treat broker notifications as delivery hints; the database/outbox remains the durable source.

### 5. Caching and load shedding

Use regional cache clusters for hot reads and ephemeral coordination. Define explicit TTLs and invalidation rules. Apply bounded queues, request deadlines, circuit breakers, backpressure, per-user/per-IP abuse controls, and graceful degradation. Never silently drop durable writes to protect latency.

### 6. Reliability and security

- Multi-zone placement and tested regional failover.
- Independent backup copies with periodic restore drills.
- Least-privilege database roles and private network paths.
- Encryption in transit and at rest; managed secret rotation.
- Audit trails for privileged actions and security events.
- SLOs and alerts for availability, latency, saturation, errors, queue age, replica lag, and storage pressure.
- Staged rollouts, canaries, automatic rollback criteria, and schema expand/contract migrations.

## Capacity verification gates

No stage is complete from configuration alone. Each stage requires:
1. Representative workload model: read/write mix, payload sizes, hot-key distribution, media ratio, and regional distribution.
2. Load tests at expected peak and burst traffic, with headroom.
3. Soak tests for connection leaks, memory growth, queue backlog, and storage.
4. Failure injection for an API instance, worker, cache node, database primary, and full region.
5. Data correctness checks: no lost committed writes, duplicate side effects, unauthorized cross-account reads, or unrecoverable migrations.
6. Restore and failover drills with measured RPO/RTO.
7. Published test results tied to an exact commit and infrastructure configuration.

Scale in measured steps (for example 1k, 10k, 100k, 1M, 10M accounts and onward), recalculating from observed concurrency and media consumption. Do not infer 20B capacity from a smaller test.

## First implementation batch

This batch adds separate liveness and readiness probes and makes readiness fail while an instance is draining. Orchestrators need this distinction to stop routing new traffic to an instance that is shutting down while allowing liveness to remain independent of a database outage.

Still blocked: distributed WebSocket fanout, durable shared media storage, shard routing, global deployment, operational backup/restore, and realistic load/failure tests.
