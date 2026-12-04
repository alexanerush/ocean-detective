#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../../.."

az() {
  ./infrastructure/cloud/scripts/azure.sh "$@"
}

VAULT="kv-ocean-24awpj42egjcu"

for NAME in \
  postgres-admin-password \
  postgres-app-password \
  jwt-secret \
  rabbitmq-password \
  redis-password \
  grafana-admin-password
do
  if az keyvault secret show \
    --vault-name "$VAULT" \
    --name "$NAME" \
    --query id -o tsv >/dev/null 2>&1; then
    echo "EXISTS: $NAME"
    continue
  fi

  VALUE="Aa9!$(openssl rand -hex 32)"

  az keyvault secret set \
    --vault-name "$VAULT" \
    --name "$NAME" \
    --value "$VALUE" \
    --output none

  unset VALUE

  echo "CREATED: $NAME"
done

echo "=== SECRET METADATA ==="

az keyvault secret list \
  --vault-name "$VAULT" \
  --query "[].{Name:name,Enabled:attributes.enabled}" \
  -o table

echo "=== CLOUD SECRETS INITIALIZED ==="
