#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../../.."

az() {
  ./infrastructure/cloud/scripts/azure.sh "$@"
}

RG="rg-ocean-detective"
LOCATION="swedencentral"
VM_SIZE="Standard_B2as_v2"

test "$(az account show --query id -o tsv)" \
  = "a6d0ac4a-5420-407b-92ed-87147296e528"

echo "=== VM RETAIL PRICE ESTIMATE ==="

python3 - <<'PY'
import urllib.request
import urllib.parse
import json

query = {
    "$filter": (
        "armRegionName eq 'swedencentral' "
        "and armSkuName eq 'Standard_B2as_v2' "
        "and priceType eq 'Consumption'"
    )
}

url = (
    "https://prices.azure.com/api/retail/prices?"
    + urllib.parse.urlencode(query)
)

try:
    with urllib.request.urlopen(url, timeout=30) as r:
        data = json.load(r)

    found = False

    for item in data.get("Items", []):
        product = item.get("productName", "")
        meter = item.get("meterName", "")
        if (
            "Virtual Machines" in product
            and "Windows" not in product
            and "Spot" not in meter
            and "Low Priority" not in meter
            and item.get("unitOfMeasure") == "1 Hour"
        ):
            price = item["retailPrice"]
            print("VM hourly:", price, item["currencyCode"])
            print("VM 30 days:", round(price * 720, 2))
            found = True

    if not found:
        print("No matching price found; check Azure pricing calculator.")
except Exception as e:
    print("Pricing lookup unavailable:", e)
PY

echo "=== SSH SOURCE ADDRESS ==="

SSH_IP="$(curl -4fsS --max-time 15 https://api.ipify.org)"

python3 - "$SSH_IP" <<'PY'
import ipaddress
import sys
ipaddress.IPv4Address(sys.argv[1])
PY

SSH_KEY="$(cat "$HOME/.ssh/ocean_azure.pub")"

echo "=== RESOURCE GROUP ==="

if [ "$(az group exists --name "$RG")" = "true" ]; then
  echo "Using existing resource group: $RG"
  az group show --name "$RG" -o table
else
  az group create \
    --name "$RG" \
    --location "$LOCATION" \
    --tags project=OceanDetective environment=diploma \
    -o table
fi

PARAMS=(
  "location=$LOCATION"
  "vmSize=$VM_SIZE"
  "sshPublicKey=$SSH_KEY"
  "sshSourceCidr=$SSH_IP/32"
)

echo "=== AZURE TEMPLATE VALIDATION ==="

az deployment group validate \
  --resource-group "$RG" \
  --template-file infrastructure/cloud/bicep/main.bicep \
  --parameters "${PARAMS[@]}" \
  -o none

echo "=== INFRASTRUCTURE PREVIEW ==="

az deployment group what-if \
  --resource-group "$RG" \
  --template-file infrastructure/cloud/bicep/main.bicep \
  --parameters "${PARAMS[@]}" \
  --no-pretty-print

echo
echo "VM, disk, public IP, storage and vault may consume Azure credit."
echo "The price estimate above covers only VM compute."
echo "Confirm the total estimated cost before proceeding."
echo

read -r -p "Type DEPLOY to create resources: " CONFIRM

if [ "$CONFIRM" != "DEPLOY" ]; then
  echo "Deployment cancelled."
  exit 0
fi

echo "=== DEPLOYING AZURE INFRASTRUCTURE ==="

az deployment group create \
  --name ocean-infrastructure \
  --resource-group "$RG" \
  --template-file infrastructure/cloud/bicep/main.bicep \
  --parameters "${PARAMS[@]}" \
  --query properties.outputs \
  -o json

echo "=== DEPLOYED RESOURCES ==="

az resource list \
  --resource-group "$RG" \
  --query "[].{Name:name,Type:type,Location:location}" \
  -o table

echo "=== CLOUD INFRASTRUCTURE DEPLOYED ==="
