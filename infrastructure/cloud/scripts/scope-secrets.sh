#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
az() { ./infrastructure/cloud/scripts/azure.sh "$@"; }
vault=$(az keyvault show --name kv-ocean-24awpj42egjcu --query id -o tsv)
principal=$(az vm show -g rg-ocean-detective -n vm-ocean-detective --query identity.principalId -o tsv)
for name in postgres-app-password jwt-secret rabbitmq-password redis-password grafana-admin-password; do
 az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal --role 'Key Vault Secrets User' --scope "$vault/secrets/$name" -o none
done
az role assignment delete --assignee "$principal" --role 'Key Vault Secrets User' --scope "$vault"
