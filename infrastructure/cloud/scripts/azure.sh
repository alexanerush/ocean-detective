#!/usr/bin/env bash
set -e

docker run --rm \
  -v "$HOME/.azure-ocean-new:/root/.azure" \
  -v "$PWD:/workspace:ro" \
  -w /workspace \
  mcr.microsoft.com/azure-cli:latest \
  az "$@"
