#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
./infrastructure/cloud/scripts/fetch-secrets.sh
test -s ml/models/random_forest_multispectral.joblib
printf '%s  %s\n' da45361e3da93aa2fb3e3332dd91101472e536101d1cf948425e00c1df26a982 ml/models/random_forest_multispectral.joblib | sha256sum -c -
sudo install -d -o 1000 -g 1000 -m 700 private-uploads private-analyses
sudo install -d -o 1000 -g 1000 -m 755 results
docker compose --env-file .env.cloud -f compose.cloud.yaml config --quiet
docker compose --progress plain --env-file .env.cloud -f compose.cloud.yaml up -d --build --wait --wait-timeout 240 </dev/null
curl -fsS http://127.0.0.1:8081/api/health
sudo caddy validate --config "$PWD/infrastructure/cloud/Caddyfile" --adapter caddyfile
sudo install -m 644 infrastructure/cloud/Caddyfile /etc/caddy/Caddyfile
sudo systemctl enable docker caddy
sudo systemctl reload caddy
