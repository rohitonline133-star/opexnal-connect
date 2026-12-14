# Opexnal polyglot services

The existing TypeScript/Node.js API and PostgreSQL database remain the system of
record. New language runtimes are introduced as isolated services behind explicit
HTTP/event contracts; they must not connect directly to production tables without
a reviewed data-access contract.

## Initial foundations

- `go-edge/`: Go HTTP health endpoint and graceful shutdown foundation.
- `rust-core/`: dependency-free validation primitives with unit tests.
- `python-worker/`: bounded event-envelope parser. It does not consume a queue yet.

## Integration rules

1. Keep TypeScript/Node.js as the current API gateway and source of truth.
2. Add Go/Rust/Python workloads only behind versioned contracts and health checks.
3. Use PostgreSQL transactions and durable idempotency keys for monetization events.
4. Do not enable payment capture, creator credits, refunds or payouts from starter
   code. Those flows require provider verification, reconciliation and integration tests.
5. Add Redis/NATS/Kafka only after selecting and provisioning the actual service.
6. Kotlin/Swift, Java, C/C++, C#, Elixir/Erlang and other runtimes are added only
   when a concrete workload and deployment target are defined. Empty placeholder
   services are not counted as implemented features.

## Local checks

- Go: `cd services/go-edge && go test ./...`
- Rust: `cd services/rust-core && cargo test`
- Python: `python -m unittest discover -s services/python-worker` (tests to be added
  before production queue integration)

These starter services are not wired into the production API or Render deployment.
