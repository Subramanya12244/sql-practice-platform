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

    -- Database access. PostgreSQL lets every role (PUBLIC) connect to every
    -- database by default, so a per-project loader role could open the app
    -- database. Remove PUBLIC's CONNECT and grant it back only where needed.
    -- Databases that do not exist yet are skipped; init.sh runs this script
    -- again after creating them. Superusers are not affected.
    SELECT format('REVOKE CONNECT ON DATABASE %I FROM PUBLIC', datname)
    FROM pg_database
    WHERE datname IN ('northwind', 'sql_practice', 'postgres')
       OR datname LIKE 'sqlp\_%'\gexec
    SELECT 'GRANT CONNECT ON DATABASE northwind TO sql_readonly'
    WHERE EXISTS (SELECT FROM pg_database WHERE datname = 'northwind')\gexec
    SELECT 'GRANT CONNECT ON DATABASE sql_practice TO sql_app'
    WHERE EXISTS (SELECT FROM pg_database WHERE datname = 'sql_practice')\gexec
    -- The provisioner connects to "postgres" to create/drop project databases.
    GRANT CONNECT ON DATABASE postgres TO sql_provisioner;
    -- Project databases (default PROJECT_DB_PREFIX sqlp_): the editor reads
    -- them as sql_readonly; their owner role keeps its owner rights.
    SELECT format('GRANT CONNECT ON DATABASE %I TO sql_readonly', datname)
    FROM pg_database WHERE datname LIKE 'sqlp\_%'\gexec
EOSQL

echo "Application roles are up to date."
