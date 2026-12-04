#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../../.."
az login --identity --allow-no-subscriptions -o none
TMP=$(mktemp .env.cloud.XXXXXX)
trap 'rm -f "$TMP"' EXIT
printf '%s\n' 'DB_HOST=pg-ocean-24awpj42egjcu.postgres.database.azure.com' 'PUBLIC_ORIGIN=https://ocean-detective-24awpj42egjcu.swedencentral.cloudapp.azure.com' 'RABBITMQ_USER=ocean_worker' > "$TMP"
for pair in DB_PASSWORD:postgres-app-password JWT_SECRET:jwt-secret RABBITMQ_PASSWORD:rabbitmq-password REDIS_PASSWORD:redis-password GRAFANA_ADMIN_PASSWORD:grafana-admin-password; do
  key=${pair%%:*}; name=${pair#*:}
  value=$(az keyvault secret show --vault-name kv-ocean-24awpj42egjcu --name "$name" --query value -o tsv)
  [[ "$value" =~ ^Aa9![a-f0-9]{64}$ ]] || { echo "Unexpected secret format: $name"; exit 1; }
  printf '%s=%s\n' "$key" "$value" >> "$TMP"
  unset value
done
mv "$TMP" .env.cloud
echo 'Application secrets retrieved (values hidden)'
