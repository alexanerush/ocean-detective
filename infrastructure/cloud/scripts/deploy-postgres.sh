#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../../.."

az() {
  ./infrastructure/cloud/scripts/azure.sh "$@"
}

RG="rg-ocean-detective"
VAULT="kv-ocean-24awpj42egjcu"
LOCATION="swedencentral"
TEMPLATE="infrastructure/cloud/bicep/postgres.bicep"

echo "=== SUBSCRIPTION CHECK ==="

SUBSCRIPTION=$(az account show --query id -o tsv)

if [ "$SUBSCRIPTION" != "a6d0ac4a-5420-407b-92ed-87147296e528" ]; then
  echo "Unexpected Azure subscription."
  exit 1
fi

echo "=== VM PUBLIC IP ==="

VM_IP=$(az network public-ip show \
  --resource-group "$RG" \
  --name pip-ocean-detective \
  --query ipAddress -o tsv)

echo "$VM_IP"

echo "=== COST ESTIMATE ==="
echo "PostgreSQL B1ms compute: 14.33 USD / 30 days"
echo "32 GB storage: approximately 4.38 USD / month"
echo "Total baseline: approximately 18.71 USD / month"
echo "Additional backup or network charges may apply."

echo "=== SECURE DEPLOYMENT PARAMETERS ==="

VAULT_ID=$(az keyvault show \
  --name "$VAULT" \
  --query id -o tsv)

PARAM_FILE=$(mktemp "$PWD/.postgres-parameters.XXXXXX")
chmod 600 "$PARAM_FILE"

trap 'rm -f "$PARAM_FILE"' EXIT

python3 - "$PARAM_FILE" "$VAULT_ID" "$VM_IP" "$LOCATION" <<'PY'
import json
import sys

filename, vault_id, ip, location = sys.argv[1:]

parameters = {
    "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentParameters.json#",
    "contentVersion": "1.0.0.0",
    "parameters": {
        "location": {"value": location},
        "vmPublicIp": {"value": ip},
        "adminPassword": {
            "reference": {
                "keyVault": {"id": vault_id},
                "secretName": "postgres-admin-password"
            }
        }
    }
}

with open(filename, "w") as f:
    json.dump(parameters, f)
PY

PARAM_NAME=$(basename "$PARAM_FILE")

echo "=== ENABLE KEY VAULT TEMPLATE DEPLOYMENT ==="

az keyvault update \
  --name "$VAULT" \
  --enabled-for-template-deployment true \
  -o none

cleanup() {
  rm -f "$PARAM_FILE"
  az keyvault update \
    --name "$VAULT" \
    --enabled-for-template-deployment false \
    -o none
}

trap cleanup EXIT

echo "=== VALIDATION ==="

az deployment group validate \
  --resource-group "$RG" \
  --template-file "$TEMPLATE" \
  --parameters "@$PARAM_NAME" \
  -o none

echo "=== WHAT-IF ==="

az deployment group what-if \
  --resource-group "$RG" \
  --template-file "$TEMPLATE" \
  --parameters "@$PARAM_NAME" \
  --no-pretty-print

echo
read -r -p "Type DEPLOY to create PostgreSQL: " CONFIRM

if [ "$CONFIRM" != "DEPLOY" ]; then
  echo "Deployment cancelled."
  exit 0
fi

echo "=== POSTGRESQL DEPLOYMENT ==="

az deployment group create \
  --name ocean-postgres \
  --resource-group "$RG" \
  --template-file "$TEMPLATE" \
  --parameters "@$PARAM_NAME" \
  --query properties.outputs \
  -o json

echo "=== POSTGRESQL SERVER STATUS ==="

az postgres flexible-server list \
  --resource-group "$RG" \
  --query "[].{Name:name,State:state,Version:version,SKU:sku.name,FQDN:fullyQualifiedDomainName}" \
  -o table

echo "=== CLOUD-06D COMPLETED ==="
