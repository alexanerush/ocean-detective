# Backend Observability

## Monitoring Stack

- Prometheus: application metrics and alert evaluation.
- Grafana: provisioned dashboards and data sources.
- Loki: centralized structured log storage and search.
- Grafana Alloy: Docker service log collection.
- Alertmanager: alert routing and webhook delivery.

## Application Metrics

- HTTP request count
- HTTP response status
- HTTP request duration
- Process CPU usage
- Resident memory
- Node.js heap usage
- Process uptime
- API availability

## Alert Rules

- OceanApiDown
- OceanHighMemory
- OceanHighErrorRate

## Verified Results

- 11 running Docker containers.
- Prometheus successfully scrapes the API.
- Grafana health endpoint returns a healthy database status.
- Loki readiness endpoint returns HTTP 200.
- Centralized API and ML worker logs are searchable.
- Structured logs contain correlation identifiers.
- Alertmanager test notification delivered via webhook.
- All three Prometheus alert rules report healthy status.
- All 15 distributed integration checks pass.

## Local Access

- API: http://localhost:3001
- Grafana: http://localhost:3002
- Prometheus: http://localhost:9090
- Loki: http://localhost:3100
- Alertmanager: http://localhost:9093

## Startup

    ./compose-all.sh up -d --build --wait

## Limitations

Metrics currently cover the Node.js API process.
External notification delivery requires configuration.
The Grafana dashboard requires visual verification.
The complete Prometheus-to-Alertmanager failure
notification lifecycle requires additional testing.
Docker socket access and monitoring endpoints must
be protected in production.
