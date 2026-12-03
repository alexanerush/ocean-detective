# Ocean Detective — Deployment

## 1. Overview

Ocean Detective is a containerized web application for marine
debris detection through multispectral satellite image analysis.

The application was deployed in production mode and made
accessible to external users through a public HTTPS tunnel.

## 2. Deployment Architecture

The deployment consists of the following components:

- React and TypeScript frontend
- Node.js, Express and TypeScript REST API
- PostgreSQL database with Sequelize ORM
- Python machine learning worker
- RabbitMQ message broker
- Redis cache
- Nginx reverse proxy
- Cloudflare HTTPS Tunnel
- Prometheus monitoring
- Grafana dashboards
- Loki centralized logging
- Grafana Alloy log collection
- Alertmanager and notification webhook

The frontend is served as a production build through Nginx.
API requests are forwarded to the backend using a same-origin
reverse proxy configuration.

## 3. Request Flow

External Client
    -> Cloudflare HTTPS Tunnel
    -> Nginx Gateway
    -> Frontend / REST API
    -> PostgreSQL / Redis / RabbitMQ
    -> Python ML Worker

## 4. Production Configuration

The backend runs with NODE_ENV=production.

The CORS origin is configured to match the public HTTPS address.
Authentication cookies use HttpOnly, Secure and SameSite settings.

Infrastructure services are not directly exposed through the
public gateway. Internal metrics and selected private result
paths are blocked by Nginx.

Sensitive configuration is supplied through environment variables.
Local environment files and credentials must not be committed.

## 5. Deployment Instructions

Prerequisites:

- Docker and Docker Compose
- Node.js and npm
- Cloudflared
- Local environment configuration
- Required trained ML model files
- Required database migrations

Build the frontend:

    cd frontend
    npm ci
    VITE_API_URL=/api npm run build
    cd ..

Start the application:

    ./compose-production.sh up -d --wait

Start the HTTPS tunnel:

    cloudflared tunnel --protocol http2 \
      --edge-ip-version 4 \
      --url http://127.0.0.1:8081

Update PUBLIC_ORIGIN in .env.docker to match
the newly assigned public HTTPS address.

Apply the updated configuration:

    ./compose-production.sh up -d --wait api
    ./compose-production.sh up -d --force-recreate gateway

Local gateway:

    http://127.0.0.1:8081

Public API documentation:

    <PUBLIC_URL>/api/docs/

Public health endpoint:

    <PUBLIC_URL>/api/health

## 6. Verification Results

Public deployment was successfully verified on December 4, 2026,
using the following temporary HTTPS address:

https://thoughts-edwards-patches-carlo.trycloudflare.com

| Verification | Result |
|---|---|
| Public frontend | HTTP 200 |
| Public REST API | Healthy |
| PostgreSQL connectivity | Connected |
| Swagger documentation | HTTP 200 |
| Internal metrics endpoint | HTTP 404 |
| Private analysis JSON path | HTTP 404 |
| Private multiclass result path | HTTP 404 |
| Public integration tests | 15/15 passed |
| Backend unit tests | 156/156 passed |
| Business logic line coverage | 99.33% |
| Business logic branch coverage | 96.61% |
| Business logic function coverage | 97.43% |
| Frontend production dependency audit | 0 vulnerabilities |
| Backend production dependency audit | 0 vulnerabilities |

## 7. Public Integration Testing

The following checks passed through the public HTTPS endpoint:

1. API and PostgreSQL connectivity.
2. Registration and authentication.
3. Real multispectral GeoTIFF upload.
4. Distributed ML inference.
5. Consistent repeated analysis retrieval.
6. Inference artifact and pixel consistency.
7. RGB image availability.
8. Segmentation image availability.
9. Overlay image availability.
10. Confidence image availability.
11. GeoTIFF mask availability.
12. GeoTIFF confidence map availability.
13. Confidence values visualization availability.
14. Unauthenticated access rejection.
15. Cross-user access rejection.

Inference correlation ID:

    8039de6b-e594-4470-a2b6-ce65bc705db9

## 8. CI and Container Registry

A GitHub Actions workflow has been prepared for backend
quality checks and container image publication.

The workflow includes TypeScript validation, ESLint,
unit testing, coverage checks, OpenAPI validation,
production dependency auditing and application builds.

Remote workflow execution and automatic production deployment
require separate verification.

## 9. Deployment Limitations

The current deployment uses a locally hosted Docker environment
with a temporary Cloudflare Quick Tunnel.

The public address may change when the tunnel is restarted.
Availability depends on the host computer, Docker runtime,
network connectivity and the Cloudflare tunnel process.

This configuration provides a verified public demonstration
without paid hosting, but does not guarantee continuous
availability or a production service-level agreement.

A permanent deployment would require persistent hosting,
a stable public endpoint and automated release management.

The integration tests create test accounts and analysis records.

## 10. Conclusion

The application was successfully deployed and tested through
a public HTTPS endpoint.

The verified deployment demonstrates frontend and backend
integration, database connectivity, distributed machine
learning inference, artifact retrieval and user-level
access control.
