#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=app_password="$DB_PASSWORD" <<'SQL'
CREATE ROLE ocean_app LOGIN PASSWORD :'app_password';
CREATE ROLE ocean_read NOLOGIN;
SQL
