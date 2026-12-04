# Ocean Detective — Cloud Infrastructure

## 1. Deployment Overview

Ocean Detective is deployed as a containerized full-stack
application on Microsoft Azure in Sweden Central.

- Public application:
  https://ocean-detective-24awpj42egjcu.swedencentral.cloudapp.azure.com
- Repository:
  https://github.com/alexanerush/ocean-detective
- Deployment branch: cloud-milestone
- Deployment date: December 4, 2026

## 2. Architecture

Internet traffic enters through HTTPS using Caddy.
Nginx serves the React frontend and proxies API requests
to the Node.js backend.

The backend connects to Azure Database for PostgreSQL,
RabbitMQ, Redis and the Python ML inference worker.

Azure Blob Storage provides private model storage.
Azure Key Vault stores application credentials.

The application runs as 11 Docker Compose services.

## 3. Azure Resources

| Resource | Purpose |
|---|---|
| Azure Virtual Machine B2as_v2 | Application hosting |
| Azure PostgreSQL Flexible Server | Managed relational database |
| Azure Blob Storage | Private ML model storage |
| Azure Key Vault | Secure credential management |
| Virtual Network | Network isolation |
| Network Security Group | Inbound traffic restrictions |
| Static Public IP | Stable public endpoint |
| Managed Identity | Passwordless Azure resource access |
| Azure Monitor | Platform resource metrics |

## 4. Infrastructure as Code

Azure resources are defined using Bicep templates:

- infrastructure/cloud/bicep/main.bicep
- infrastructure/cloud/bicep/postgres.bicep

Application orchestration is defined in compose.cloud.yaml.

Deployment and initialization scripts are located in
infrastructure/cloud/scripts/.

## 5. Reproduction Procedure

1. Authenticate to the intended Azure subscription.
2. Configure the target region and SSH access.
3. Execute deploy-infrastructure.sh.
4. Bootstrap the virtual machine using bootstrap-vm.sh.
5. Initialize Key Vault secrets using init-secrets.sh.
6. Provision PostgreSQL using deploy-postgres.sh.
7. Initialize database roles and migrations using
   init-database.sh.
8. Configure scoped managed identity permissions.
9. Upload the required ML model to private Blob Storage.
10. Download the model using fetch-model.sh.
11. Deploy the application using deploy-application.sh.
12. Configure GitHub environment variables, federated
    identity and deployment permissions.
13. Verify public HTTPS and application health.

Resource identifiers and subscription-specific settings
must be adjusted for a new Azure environment.

The trained model and required research dataset are
external prerequisites and are not committed to Git.

## 6. Security

- Public application access uses HTTPS.
- SSH access is restricted by network security rules.
- Database access is restricted to the application VM.
- PostgreSQL connections use certificate-validated TLS.
- Application secrets are retrieved from Azure Key Vault.
- Managed identities and scoped RBAC permissions are used.
- GitHub Actions authenticates through Azure OIDC.
- Monitoring interfaces are bound to loopback addresses.
- Public access to /metrics returns HTTP 404.
- Private uploads and analysis artifacts are excluded
  from Git.
- Application credentials are not committed to Git.

The deployment identity has VM Run Command permissions,
which provide privileged execution on the target VM.
Deployment access is therefore restricted through the
GitHub production environment.

## 7. Continuous Integration and Deployment

The cloud pipeline is defined in:

.github/workflows/cloud-cd.yml

The pipeline performs:

1. Backend quality checks.
2. Automated tests and dependency auditing.
3. Frontend production build.
4. Production deployment approval.
5. Azure OIDC authentication.
6. Deployment of the exact Git commit.
7. Container recreation and application health checks.
8. Deployment success marker verification.
9. Public HTTPS verification.

The release script includes rollback logic for failed
application deployments.

A successful deployment was verified on December 4, 2026.

Deployed commit:
4e00b51a1dc91ffb31a093d52b64015c1943cd05

The rollback implementation has not been independently
tested through an intentional failed production release.

## 8. Monitoring and Logging

The observability stack includes:

- Azure Monitor platform metrics
- Prometheus
- Grafana
- Loki
- Grafana Alloy
- Alertmanager
- Internal notification webhook

Prometheus monitors API availability, request metrics,
memory consumption and error rates.

Loki and Alloy provide centralized application logging
within the deployed environment.

Azure Monitor provides native VM resource metrics.
Application logs are retained in the self-hosted Loki
service rather than Azure Log Analytics.

## 9. Fault Tolerance and Validation

| Test | Observed result |
|---|---|
| Backend automated tests | 156 passed |
| Distributed integration tests | 15 passed |
| Automatic API crash recovery | 13 seconds |
| VM reboot and recovery verification | 78 seconds |
| Containers running after reboot | 11 of 11 |
| Frontend after reboot | HTTP 200 |
| Swagger after reboot | HTTP 200 |
| Public metrics endpoint | HTTP 404 |
| PostgreSQL connectivity | Connected |
| Prometheus targets | 2 of 2 up |
| Loki readiness | HTTP 200 |
| Alert firing notification | HTTP 200 |
| Alert resolved notification | HTTP 200 |

The API outage test confirmed the complete alert lifecycle:
firing, notification delivery, service restoration and
resolved notification.

The observed firing-to-resolved interval was 30 seconds.

Docker restart policies and enabled Docker/Caddy services
support automatic recovery following VM restart.

The deployment uses a single application VM and does not
provide multi-zone high availability or zero-downtime
deployments.

## 10. Resource Efficiency

Observed VM resource utilization:

- RAM: 1.2 GiB used out of 7.7 GiB
- Disk utilization: 21%
- Latest observed five-minute CPU average: 19.64%

These measurements are operational snapshots, not
maximum-load benchmarks.

The deployment uses a small burstable VM, burstable
managed PostgreSQL and locally redundant storage.

Estimated infrastructure cost is approximately USD 103
per 30 days, including a planning reserve. Actual billing
depends on usage and Azure pricing.

Azure trial credits and subscription expiration must be
checked before and throughout the evaluation period.

After evaluation, required data should be backed up and
unnecessary cloud resources removed to avoid ongoing costs.

## 11. Requirements Traceability

| Requirement | Implementation | Verification |
|---|---|---|
| Public cloud deployment | Azure VM and HTTPS | Public application URL |
| Managed cloud services | PostgreSQL, Blob, Key Vault | Azure resource inventory |
| Reproducible configuration | Bicep and Bash scripts | infrastructure/cloud |
| Container orchestration | Docker Compose | compose.cloud.yaml |
| Secure secrets | Key Vault and Managed Identity | Scoped Azure RBAC |
| CI/CD | GitHub Actions and OIDC | Actions run history |
| Monitoring | Azure Monitor and Prometheus | Metrics and targets |
| Centralized logging | Alloy and Loki | Log queries |
| Fault tolerance | Restart policies | Crash and reboot tests |
| Alerting | Alertmanager and webhook | Firing/resolved evidence |
| Cost optimization | Burstable resources | Utilization and cost review |

## 12. Known Limitations

- Single-VM architecture.
- Brief service interruption during container replacement.
- Production rollback logic implemented but not independently
  exercised.
- Full ML integration tests were completed before the final
  VM reboot; post-reboot checks verified service availability.
- Azure-native platform monitoring is implemented, while
  application logging is self-hosted.
- External model and dataset files are required for a
  complete reproduction.
