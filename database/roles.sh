#!/bin/bash
# Create or update the application roles. Safe to re-run.
#
# Passwords come from the environment (set them in .env; docker-compose passes
# them to the postgres container). Nothing here has a built-in default, so a
# fresh database never ends up with a well-known password.
#
# First boot: called by init.sh.
# Existing volume (created before this script existed, or to rotate passwords):
#   docker compose exec postgres bash /docker-init-assets/roles.sh
set -euo pipefail

: "${SQL_READONLY_PASSWORD:?SQL_READONLY_PASSWORD must be set}"
: "${SQL_APP_PASSWORD:?SQL_APP_PASSWORD must be set}"
: "${SQL_PROVISIONER_PASSWORD:?SQL_PROVISIONER_PASSWORD must be set}"

# Passwords are passed as psql variables and quoted with format(%L), so a
# password containing quotes cannot break out of the SQL string.
psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}" --dbname postgres \
  -v ro_pw="$SQL_READONLY_PASSWORD" \
  -v app_pw="$SQL_APP_PASSWORD" \
  -v prov_pw="$SQL_PROVISIONER_PASSWORD" <<-'EOSQL'
    SELECT 'CREATE ROLE sql_readonly LOGIN'
    WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sql_readonly')\gexec
    SELECT 'CREATE ROLE sql_app LOGIN'
    WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sql_app')\gexec
    SELECT 'CREATE ROLE sql_provisioner LOGIN'
    WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sql_provisioner')\gexec

    SELECT format('ALTER ROLE sql_readonly WITH LOGIN PASSWORD %L', :'ro_pw')\gexec
    SELECT format('ALTER ROLE sql_app WITH LOGIN PASSWORD %L', :'app_pw')\gexec
    SELECT format('ALTER ROLE sql_provisioner WITH LOGIN PASSWORD %L', :'prov_pw')\gexec

    -- Practice queries: never superuser, always read-only, bounded runtime and
    -- connections even if a session-level SET is somehow bypassed.
    ALTER ROLE sql_readonly NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION
      CONNECTION LIMIT 20;
    ALTER ROLE sql_readonly SET default_transaction_read_only = on;
    ALTER ROLE sql_readonly SET statement_timeout = '15s';
    ALTER ROLE sql_readonly SET idle_in_transaction_session_timeout = '30s';

    ALTER ROLE sql_app NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;

    -- Creates/drops per-project databases and their owner roles. It is not a
    -- superuser, so even the provisioning connection cannot run
    -- COPY ... FROM PROGRAM or read server files. pg_signal_backend lets it
    -- end stray sessions on a project database before dropping it.
    ALTER ROLE sql_provisioner NOSUPERUSER CREATEDB CREATEROLE NOREPLICATION;
    GRANT pg_signal_backend TO sql_provisioner;
EOSQL

echo "Application roles are up to date."
