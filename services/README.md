# Opexnal polyglot services

Opexnal uses a polyglot architecture, not duplicated copies of the entire app in
every language. The existing TypeScript/Node.js API and PostgreSQL database remain
the system of record. Each language package owns a bounded workload and communicates
through versioned contracts; production traffic is not routed to a service until its
deployment, authentication, observability and integration tests are complete.

## Implemented language packages in this branch

| Language | Package responsibility | Executable validation |
|---|---|---|
| TypeScript / JavaScript | Main web app, API gateway, existing business API and shared event-envelope validator (`backend/event-envelope.js`) | Existing npm typecheck and test suite, including `tests/event-envelope.test.ts` |
| Go | Edge HTTP health service with graceful shutdown | `go test -race ./...` |
| Rust | Bounded identifiers, pagination and minor-currency amount validation | `cargo test` |
| Python | Bounded JSON event-envelope parser / worker entry point | `python -m unittest` |
| Java | JVM event-envelope validation using ISO-8601 and typed payloads | Maven/JUnit |
| Kotlin | Android media upload policy validation | Gradle/Kotlin tests |
| Swift | iOS media upload policy validation | Swift Package Manager tests |
| C++ | Native media type, size and duration policy | CMake/CTest |
| C# | .NET media upload policy validation | dotnet test |
| Ruby | Integration/background-job media policy | Minitest |
| PHP | Server-side media policy helper | PHP assertions |\n| Hack | HHVM/Hack upload metadata policy helper | HHVM executable checks |
| Elixir | Functional media policy helper | ExUnit |
| Erlang | BEAM media policy helper | EUnit |
| Scala | JVM media policy helper | sbt compile + executable checks |
| Julia | Numerical/media policy helper | Julia Test |

## Shared contract and boundaries

- `contracts/event-envelope.schema.json` defines the versioned event envelope.
- All media policies currently use the API's 100 MiB upload ceiling, supported image
  and video MIME types, and a 10-minute maximum duration for video.
- These native/helper packages validate inputs; they do not bypass the Node API's
  authentication, database authorization, moderation or storage policy.
- Node.js and Python now validate the same versioned envelope field names and reject unknown fields; Java uses the same field model. These validators do not yet publish or consume durable events.
- The Python module is not yet connected to a durable queue.
- The Go endpoint is a health service, not yet the production API gateway.
- No language package is permitted to write directly to production PostgreSQL until
  a reviewed data-access contract is added.

## Production integration still required

1. Deploy the Python inbox receiver as a Render Web Service with its requirements installed and required secrets configured; run signature, stale-timestamp and duplicate-event end-to-end tests.
2. Provision a Render Background Worker for `npm run backend:outbox` and configure its HTTPS consumer URL plus independent webhook secret.
3. Add tracing, metrics, structured logs, resource limits, dead-letter replay tooling and operational alerts.
4. Wire additional service languages to bounded product flows behind feature flags and run end-to-end tests.
5. Deploy and verify on Render only after CI is green, secrets/resources exist, and the consumer endpoint is ready.

Hack's `services/hack-core` package adds a strict-mode HHVM helper for upload metadata policy; its CI job runs the executable checks in the official HHVM container. It is not a standalone production service.\n\nThese packages are real, testable language-specific utilities and service foundations.
They are not a claim that all app features have been rewritten in every language, nor
that every package is already running in production.
