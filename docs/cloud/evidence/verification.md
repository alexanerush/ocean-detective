# Cloud Deployment Verification

Date: December 4, 2026
Region: Sweden Central
Environment: cloud-production

## CI/CD

- Result: SUCCESS
- Deployed commit: 4e00b51a1dc91ffb31a093d52b64015c1943cd05
- Workflow duration: 6m 23s
- Quality checks: passed
- Deployment: passed
- Azure OIDC authentication: passed

Workflow:
https://github.com/alexanerush/ocean-detective/actions/runs/47333385205

## Integration Testing

- Backend automated tests: 156 passed
- Distributed integration checks: 15 passed
- Real multispectral GeoTIFF inference: passed
- Authentication and ownership isolation: passed
- Analysis artifact retrieval: passed

## Recovery Testing

- API process crash recovery: 13 seconds
- Azure VM restart and recovery verification: 78 seconds
- Running containers after restart: 11/11
- PostgreSQL connection: connected
- Frontend: HTTP 200
- Swagger: HTTP 200
- Public metrics endpoint: HTTP 404

## Monitoring

- Prometheus targets: 2/2 up
- Grafana database: OK
- Loki readiness: HTTP 200
- Alertmanager: OK
- Docker automatic startup: enabled
- Caddy automatic startup: enabled
- Azure Monitor CPU metrics: available

## Alert Lifecycle

Alert: OceanApiDown
Severity: critical

- Firing: 2026-12-04T12:54:36.328Z
- Firing webhook: HTTP 200
- Resolved: 2026-12-04T12:55:06.328Z
- Resolved webhook: HTTP 200
- Firing-to-resolved interval: 30 seconds
- Remaining active alerts after recovery: none

## Resource Utilization

- Total RAM: 7.7 GiB
- Used RAM: 1.2 GiB
- Available RAM: 6.5 GiB
- Disk utilization: 21%
- Observed CPU average: 19.636%

## Limitations

These results summarize observed terminal output.
They are not raw machine-generated test reports.

Production rollback was not independently tested.
Resource measurements are snapshots, not load benchmarks.
