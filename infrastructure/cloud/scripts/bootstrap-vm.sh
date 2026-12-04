#!/usr/bin/env bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

echo "=== SYSTEM PACKAGES ==="

sudo apt-get update -qq

sudo apt-get install -y \
  ca-certificates curl gnupg git \
  unzip jq rsync caddy \
  postgresql-client

echo "=== DOCKER INSTALLATION ==="

sudo install -m 0755 -d /etc/apt/keyrings

sudo curl -fsSL \
  https://download.docker.com/linux/ubuntu/gpg \
  -o /etc/apt/keyrings/docker.asc

sudo chmod a+r /etc/apt/keyrings/docker.asc

echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null

sudo apt-get update -qq

sudo apt-get install -y \
  docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin

sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"

echo "=== AZURE CLI INSTALLATION ==="

if ! command -v az >/dev/null 2>&1; then
  curl -fsSL https://aka.ms/InstallAzureCLIDeb \
    | sudo bash
fi

echo "=== MANAGED IDENTITY AUTHENTICATION ==="

az login --identity \
  --allow-no-subscriptions \
  --output none

echo "=== APPLICATION DIRECTORIES ==="

sudo mkdir -p /opt/ocean-detective

sudo chown "$USER:$USER" /opt/ocean-detective


mkdir -p \
  /opt/ocean-detective/private-uploads \
  /opt/ocean-detective/private-analyses \
  /opt/ocean-detective/ml/models

chmod 700 \
  /opt/ocean-detective/private-uploads \
  /opt/ocean-detective/private-analyses

echo "=== INSTALLED VERSIONS ==="

sudo docker version --format '{{.Server.Version}}'
sudo docker compose version
caddy version
psql --version
az version

echo "=== SERVICE STATUS ==="

systemctl is-active docker
systemctl is-active caddy

echo "=== DOCKER RUNTIME TEST ==="

sudo docker run --rm hello-world

echo "=== SERVER BOOTSTRAP COMPLETED ==="
