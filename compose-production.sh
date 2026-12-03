#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

exec docker compose \
  --env-file .env.docker \
  -f compose.yaml \
  -f compose.worker.yaml \
  -f compose.api.yaml \
  -f compose.observability.yaml \
  -f compose.production.yaml \
  "$@"
