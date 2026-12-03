# Distributed Backend Architecture

## Components

- Node.js / Express / TypeScript API
- Independent Python ML inference worker
- PostgreSQL 17
- RabbitMQ 4
- Redis 7
- Docker and Docker Compose

## Inter-service Communication

The API publishes inference requests to a durable RabbitMQ
queue. The Python worker processes multispectral satellite
images and returns the execution result through RPC messaging.

The API validates inference artifacts and persists analysis
results using PostgreSQL transactions.

## Caching

Completed analysis responses are cached in Redis with a
300-second TTL. Cache keys are scoped to individual users.
Ownership is verified before cached responses are returned.

Redis failures fall back to database-backed responses.

## Distributed Tracing

HTTP correlation identifiers are propagated through
AsyncLocalStorage and RabbitMQ message properties.

Both the API and ML worker produce structured JSON logs
containing the same correlation identifier.

## Verified Results

- 5 running Docker containers
- 156 passing unit tests
- 15 passing distributed integration checks
- 99.33% business-service line coverage
- 96.61% business-service branch coverage
- Successful real multispectral GeoTIFF inference
- Verified RabbitMQ request and response delivery
- Verified Redis cache miss and cache hit
- Verified cross-service correlation identifier
- All eight inference artifacts accessible
- Unauthenticated access rejected
- Cross-user access rejected

## Reproduction

Run from the repository root:

    docker compose --env-file .env.docker \
      -f compose.yaml \
      -f compose.worker.yaml \
      -f compose.api.yaml up -d --build --wait

    node backend/tests/integration/distributed-smoke.cjs

The environment requires local model artifacts, sample
satellite imagery, configured secrets and database migrations.

## Current Limitations

The HTTP API waits for the RabbitMQ RPC response.
Fully asynchronous HTTP job submission is not implemented.

The services use shared local artifact storage.
Production object storage is not implemented.

Cache reads retain database-backed ownership verification.

Durable job recovery and idempotent retry handling require
additional implementation.

Public deployment and centralized observability are
subsequent development milestones.
