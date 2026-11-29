# StockPilot integration tests

These tests exercise the existing async SQLAlchemy services against PostgreSQL.
They deliberately use a separate schema for each test, so they do not drop or
truncate the application's normal `public` schema.

## Requirements

- PostgreSQL 13+ (the project's Docker Compose uses PostgreSQL 17)
- Python 3.12+
- Project dependencies and development extras

## Setup

From `stockpilot/backend`:

```bash
cp .env.example .env
# Set DATABASE_URL to a PostgreSQL database dedicated to tests, for example:
# postgresql+asyncpg://stockpilot:stockpilot@localhost:5435/stockpilot
pip install -e ".[dev]"
```

For an explicit test database, set `STOCKPILOT_TEST_DATABASE_URL`. This takes
precedence over `DATABASE_URL`:

```bash
export STOCKPILOT_TEST_DATABASE_URL='postgresql+asyncpg://stockpilot:stockpilot@localhost:5435/stockpilot'
```

The test user needs permission to create and drop schemas in that database.
The fixture creates a unique `sp_test_<uuid>` schema per test, creates the
application tables in that schema, and drops only that schema afterward.

Run:

```bash
pytest -v
```

## Coverage included

- Existing health and password-hashing tests
- Authentication registration permission seeding, login, refresh rotation,
  refresh-token replay revocation, and organization membership checks
- Product and warehouse service CRUD, duplicate SKU handling, and tenant scoping
- Inventory adjustment, ledger consistency, reserved-stock protection, and
  concurrent adjustments
- Reservation creation, order-quantity limits, inactive warehouse rejection,
  release after warehouse deactivation, expiry, tenant isolation, and concurrent
  over-reservation protection
- Order creation/pricing/duplicate-line aggregation, confirmation, cancellation,
  tenant-scoped reads, fulfillment movement creation, expired reservation
  rejection, and transaction rollback when ledger insertion fails

The integration tests require a reachable PostgreSQL server. They are not
silently skipped when PostgreSQL is unavailable; configuration/connection
problems should fail clearly rather than produce a false-green test run.
