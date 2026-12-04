#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
SHA=${1:?commit required}
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]]
cd /opt/ocean-detective
exec 9>/var/lock/ocean-deployment.lock
flock -n 9
ROOT=$PWD
WORK=$(mktemp -d /var/tmp/ocean-release.XXXXXX)
trap 'rm -rf "$WORK"' EXIT
export COMPOSE_PROGRESS=plain
dc() { docker compose --env-file .env.cloud -f compose.cloud.yaml "$@"; }
health() {
  curl -fsS --retry 12 --retry-delay 3 --retry-all-errors --max-time 10 http://127.0.0.1:8081/api/health | jq -e '.status == "ok" and .database == "connected"' >/dev/null || return 1
  curl -fsS --max-time 15 http://127.0.0.1:8081/ >/dev/null || return 1
  curl -fsS --max-time 20 https://ocean-detective-24awpj42egjcu.swedencentral.cloudapp.azure.com/api/health | jq -e '.status == "ok" and .database == "connected"' >/dev/null || return 1
}
health
# Public repository, exact commit; never download secrets or user data.
curl -fsSL --retry 3 --max-time 120 "https://codeload.github.com/alexanerush/ocean-detective/tar.gz/$SHA" -o "$WORK/source.tar.gz"
mkdir "$WORK/source"
tar -xzf "$WORK/source.tar.gz" --strip-components=1 -C "$WORK/source"
SRC=$WORK/source
# This delivery pipeline updates application code only, not infrastructure or schema.
for f in compose.cloud.yaml infrastructure/nginx/default.conf; do
  cmp "$ROOT/$f" "$SRC/$f" || { echo "Infrastructure drift: $f; deploy configuration separately"; exit 1; }
done
diff -qr "$ROOT/backend/migrations" "$SRC/backend/migrations" >/dev/null || { echo 'Database migration changes require separate deployment'; exit 1; }
# Verify the evaluated model before switching releases.
if [[ -f "$SRC/docs/ml/evidence/model.sha256" ]]; then
  (cd "$ROOT" && sha256sum -c "$SRC/docs/ml/evidence/model.sha256")
fi
# Build before touching the running services.
docker build -t "ocean-detective-api:sha-$SHA" -f "$SRC/backend/Dockerfile" "$SRC" >"$WORK/api-build.log" 2>&1 || { tail -30 "$WORK/api-build.log"; exit 1; }
docker build -t "ocean-detective-ml:sha-$SHA" -f "$SRC/ml/service/Dockerfile" "$SRC" >"$WORK/ml-build.log" 2>&1 || { tail -30 "$WORK/ml-build.log"; exit 1; }
docker run --rm -v "$SRC/frontend:/app" -w /app -e VITE_API_URL=/api node:22-bookworm-slim sh -c 'npm ci && npm run build' >"$WORK/frontend-build.log" 2>&1 || { tail -30 "$WORK/frontend-build.log"; exit 1; }
test -s "$SRC/frontend/dist/index.html"
API_OLD=$(docker inspect -f '{{.Image}}' "$(dc ps -q api)")
ML_OLD=$(docker inspect -f '{{.Image}}' "$(dc ps -q ml-worker)")
docker tag "$API_OLD" ocean-detective-api:rollback
docker tag "$ML_OLD" ocean-detective-ml:rollback
cp -a frontend/dist "$WORK/frontend-old"
rollback() {
  trap - ERR
  set +e
  echo 'DEPLOYMENT FAILED; restoring previous release'

  if docker tag "$API_OLD" ocean-detective-api:local &&
     docker tag "$ML_OLD" ocean-detective-ml:local &&
     rsync -a --delete "$WORK/frontend-old/" frontend/dist/ &&
     dc up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 ml-worker api gateway </dev/null &&
     health; then
    echo ROLLBACK_OK
  else
    echo ROLLBACK_FAILED
  fi

  exit 1
}
trap rollback ERR
docker tag "ocean-detective-api:sha-$SHA" ocean-detective-api:local
docker tag "ocean-detective-ml:sha-$SHA" ocean-detective-ml:local
rsync -a --delete "$SRC/frontend/dist/" frontend/dist/
dc up -d --no-build --no-deps --force-recreate --wait --wait-timeout 180 ml-worker api gateway </dev/null
health
printf '%s\n' "$SHA" > .deployed-commit.tmp
mv -f .deployed-commit.tmp .deployed-commit
trap - ERR
printf 'DEPLOY_OK:%s\n' "$SHA"
