
#!/bin/bash
set -e

: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
: "${AI_DB_PASSWORD:?AI_DB_PASSWORD is required}"

psql \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=ON_ERROR_STOP=1 \
  --set=app_password="$APP_DB_PASSWORD" \
  --set=ai_password="$AI_DB_PASSWORD" <<'SQL'

CREATE ROLE stockpilot_app
    LOGIN
    PASSWORD :'app_password'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT
    NOBYPASSRLS;

CREATE ROLE stockpilot_ai_readonly
    LOGIN
    PASSWORD :'ai_password'
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOINHERIT
    NOBYPASSRLS;

GRANT CONNECT ON DATABASE stockpilot
TO stockpilot_app, stockpilot_ai_readonly;

GRANT USAGE ON SCHEMA public
TO stockpilot_app, stockpilot_ai_readonly;

-- Normal application permissions.
GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA public
TO stockpilot_app;

GRANT USAGE, SELECT, UPDATE
ON ALL SEQUENCES IN SCHEMA public
TO stockpilot_app;

-- AI access is deliberately restricted to approved analytical tables.
GRANT SELECT ON TABLE
    public.products,
    public.categories,
    public.warehouses,
    public.warehouse_locations,
    public.inventory_balances,
    public.inventory_movements,
    public.stock_reservations,
    public.orders,
    public.order_items
TO stockpilot_ai_readonly;

-- Future tables created by stockpilot_admin.
ALTER DEFAULT PRIVILEGES
FOR ROLE stockpilot_admin
IN SCHEMA public
GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLES TO stockpilot_app;

ALTER DEFAULT PRIVILEGES
FOR ROLE stockpilot_admin
IN SCHEMA public
GRANT USAGE, SELECT, UPDATE
ON SEQUENCES TO stockpilot_app;

SQL

echo "StockPilot database roles and grants created."
