#!/usr/bin/env bash
set -euo pipefail

STORAGE="ocean24awpj42egjcu"
APP_DIR="${APP_DIR:-/opt/ocean-detective}"
MODEL="random_forest_multispectral.joblib"

az login --identity \
  --allow-no-subscriptions \
  --output none

mkdir -p "$APP_DIR/ml/models"

TEMP=$(mktemp "$APP_DIR/ml/models/.model.XXXXXX")

trap 'rm -f "$TEMP"' EXIT

echo "=== DOWNLOADING MODEL USING MANAGED IDENTITY ==="

az storage blob download \
  --account-name "$STORAGE" \
  --container-name models \
  --name "$MODEL" \
  --file "$TEMP" \
  --auth-mode login \
  --overwrite true \
  --output none

test -s "$TEMP"

chmod 644 "$TEMP"

mv "$TEMP" "$APP_DIR/ml/models/$MODEL"

echo "=== MODEL FILE ==="

ls -lh "$APP_DIR/ml/models/$MODEL"

echo "=== MODEL SHA256 ==="

sha256sum "$APP_DIR/ml/models/$MODEL"

echo "=== CLOUD MODEL READY ==="
