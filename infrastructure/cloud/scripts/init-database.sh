#!/usr/bin/env bash
set -euo pipefail

VAULT="kv-ocean-24awpj42egjcu"

export PGHOST="pg-ocean-24awpj42egjcu.postgres.database.azure.com"
export PGPORT=5432
export PGDATABASE=ocean_detective
export PGUSER=ocean_admin
export PGSSLMODE=verify-full
export PGSSLROOTCERT=/etc/ssl/certs/ca-certificates.crt

az login --identity \
  --allow-no-subscriptions \
  --output none

export PGPASSWORD=$(az keyvault secret show \
  --vault-name "$VAULT" \
  --name postgres-admin-password \
  --query value -o tsv)

export APP_PASSWORD=$(az keyvault secret show \
  --vault-name "$VAULT" \
  --name postgres-app-password \
  --query value -o tsv)

trap 'unset PGPASSWORD APP_PASSWORD' EXIT

echo "=== POSTGRESQL TLS CONNECTION ==="

psql -X -v ON_ERROR_STOP=1 <<'SQL'
SELECT current_database(), current_user, version();

SELECT ssl, version, cipher
FROM pg_stat_ssl
WHERE pid = pg_backend_pid();
SQL

echo "=== DATABASE ROLES ==="

psql -X -v ON_ERROR_STOP=1 <<'SQL'
\getenv app_password APP_PASSWORD

SELECT 'CREATE ROLE ocean_app LOGIN'
WHERE NOT EXISTS (
  SELECT 1 FROM pg_roles WHERE rolname = 'ocean_app'
)
\gexec

ALTER ROLE ocean_app
  WITH LOGIN PASSWORD :'app_password'
  NOCREATEDB NOCREATEROLE;

SELECT 'CREATE ROLE ocean_read NOLOGIN'
WHERE NOT EXISTS (
  SELECT 1 FROM pg_roles WHERE rolname = 'ocean_read'
)
\gexec

GRANT CONNECT ON DATABASE ocean_detective TO ocean_app;

SELECT rolname, rolcanlogin, rolsuper,
       rolcreatedb, rolcreaterole
FROM pg_roles
WHERE rolname IN ('ocean_admin', 'ocean_app', 'ocean_read');
SQL

echo "=== APPLICATION ROLE CONNECTION ==="

PGUSER=ocean_app PGPASSWORD="$APP_PASSWORD" \
  psql -X -v ON_ERROR_STOP=1 \
  -c 'SELECT current_user, current_database();'

echo "=== DATABASE INITIALIZATION COMPLETED ==="
