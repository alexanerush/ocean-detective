#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
HOST=oceanadmin@9.223.33.160
KEY="$HOME/.ssh/ocean_azure"
SSH="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes -o ServerAliveInterval=30"
(cd frontend && npm ci && VITE_API_URL=/api npm run build)
# Only explicit application directories; never sync local secrets or user uploads.
rsync -az -e "$SSH" --exclude='node_modules' --exclude='coverage' --exclude='.env*' --exclude='._*' --exclude='.DS_Store' backend/ "$HOST:/opt/ocean-detective/backend/"
rsync -az -e "$SSH" --exclude='models/' --exclude='__pycache__/' --exclude='.env*' --exclude='venv/' --exclude='.venv/' ml/ "$HOST:/opt/ocean-detective/ml/"
rsync -az -e "$SSH" --exclude='.env*' infrastructure/ "$HOST:/opt/ocean-detective/infrastructure/"
$SSH "$HOST" 'mkdir -p /opt/ocean-detective/frontend/dist /opt/ocean-detective/data /opt/ocean-detective/results'
rsync -az -e "$SSH" frontend/dist/ "$HOST:/opt/ocean-detective/frontend/dist/"
rsync -az -e "$SSH" data/S2_14-12-20_18QYF_0.tif "$HOST:/opt/ocean-detective/data/"
# Only public research/demo assets, not private analysis workspaces.
rsync -az -e "$SSH" --include='validation_*.png' --include='baseline_rf_results.json' --include='rgb_image.png' --include='class_mask.png' --include='confidence_mask.png' --include='marine_debris_overlay.png' --exclude='*' results/ "$HOST:/opt/ocean-detective/results/"
rsync -az -e "$SSH" compose.cloud.yaml .dockerignore "$HOST:/opt/ocean-detective/"
$SSH "$HOST" 'cd /opt/ocean-detective && bash infrastructure/cloud/scripts/start-cloud.sh'
