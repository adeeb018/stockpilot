# StockPilot — Multi-Tenant Inventory Management Backend

StockPilot is a multi-tenant inventory management backend built with **FastAPI, Python, PostgreSQL, and SQLAlchemy 2.x**.

The project focuses on building a reliable backend for inventory operations across multiple organizations, with particular attention to tenant isolation, authentication, authorization, database transactions, and concurrent stock updates.

The long-term goal is to evolve StockPilot into an AI-assisted inventory management platform with natural-language analytics and secure AI-powered data querying.

## Technology Stack

| Category               | Technology             |
| ---------------------- | ---------------------- |
| Backend                | Python, FastAPI        |
| Database               | PostgreSQL 17          |
| ORM                    | SQLAlchemy 2.x (Async) |
| Migrations             | Alembic                |
| Authentication         | JWT                    |
| Password Hashing       | Argon2                 |
| Cache / Infrastructure | Redis                  |
| Validation             | Pydantic               |
| Testing                | Pytest                 |
| Containerization       | Docker, Docker Compose |

## Architecture

StockPilot follows a layered backend architecture:

```text
Client
  |
  v
FastAPI Routes
  |
  v
Authentication & Authorization
  |
  v
Service Layer
  |
  v
SQLAlchemy Async ORM
  |
  v
PostgreSQL
```

Responsibilities are separated across API routes, authentication and authorization dependencies, business services, database models, and schemas.

## Implemented Features

### 1. Database Foundation

Designed a relational database schema supporting multiple organizations and inventory operations.

Implemented models include:

- Organizations and users
- Organization memberships
- Roles and permissions
- Products and categories
- Warehouses and warehouse locations
- Inventory balances
- Inventory movements
- Stock reservations
- Orders and order items
- Authentication sessions

**Database design considerations:**

- UUID-based primary keys.
- Composite foreign keys for same-organization relationships.
- Organization-scoped product SKU uniqueness.
- Organization-scoped warehouse code uniqueness.
- Database check constraints for inventory quantities.
- Indexes for frequently queried relationships and filters.
- Alembic migrations for schema management.

### 2. Authentication and Multi-Tenant Authorization

Implemented JWT-based authentication with database-backed session management.

**Features:**

- User and organization registration.
- Organization membership management.
- Argon2 password hashing.
- Short-lived access tokens.
- Refresh token rotation.
- Refresh token reuse detection.
- Session revocation and logout.
- Authentication context resolution.
- Role-based access control (RBAC).
- Permission-based API authorization.

Protected requests validate more than the JWT signature. They also check the associated session, user, organization, and membership status.

**Authentication endpoints:**

| Method | Endpoint                | Description                         |
| ------ | ----------------------- | ----------------------------------- |
| POST   | `/api/v1/auth/register` | Register a user and organization    |
| POST   | `/api/v1/auth/login`    | Authenticate and obtain tokens      |
| POST   | `/api/v1/auth/refresh`  | Refresh access tokens               |
| POST   | `/api/v1/auth/logout`   | Revoke the current session          |
| GET    | `/api/v1/auth/me`       | Retrieve authenticated user context |

### 3. Product Catalog API

Implemented organization-scoped product management.

**Features:**

- Create products.
- Retrieve individual products.
- List products with pagination.
- Search by product name and SKU.
- Filter by active status.
- Update product information.
- Validate category ownership.
- Enforce SKU uniqueness within an organization.

### 4. Warehouse Management API

Implemented organization-scoped warehouse management.

**Features:**

- Create warehouses.
- Retrieve individual warehouses.
- List warehouses with pagination.
- Search warehouses.
- Update warehouse information.
- Enforce warehouse code uniqueness within an organization.

### 5. Inventory Management API

Implemented inventory balance management and inventory movement tracking.

**Endpoints:**

| Method | Endpoint                        | Description                         |
| ------ | ------------------------------- | ----------------------------------- |
| POST   | `/api/v1/inventory/adjustments` | Adjust stock quantities             |
| GET    | `/api/v1/inventory/balances`    | Retrieve inventory balances         |
| GET    | `/api/v1/inventory/movements`   | Retrieve inventory movement history |

**Important implementation details:**

- Atomic inventory balance updates.
- PostgreSQL `INSERT ... ON CONFLICT DO NOTHING` for safe balance initialization.
- Conditional stock updates to prevent negative available inventory.
- Organization-scoped inventory queries.
- Append-only inventory movement history by application convention.
- Inventory updates and movement records committed within the same database transaction.

### 6. Stock Reservation Management

Implemented stock reservation creation and manual release.

**Reservation workflow:**

1. Validate the order and its status.
2. Lock relevant order and inventory records.
3. Check available inventory.
4. Reserve stock by increasing `quantity_reserved`.
5. Create a stock reservation record.
6. Release reserved stock when a reservation is manually released.

Reservations do not immediately reduce physical stock. They reduce the quantity available for other orders.

**Reservation lifecycle:**

```text
ACTIVE
  |
  +------> RELEASED
  |
  +------> EXPIRED
  |
  +------> FULFILLED
```

Reservation expiration processing and order fulfillment logic have also been developed as part of the current implementation.

### 7. Order Fulfillment

Developed the full-order fulfillment service.

**Fulfillment workflow:**

- Validate that the order is confirmed.
- Verify active reservations cover all order items.
- Lock inventory balances.
- Reduce physical stock.
- Reduce reserved quantities.
- Mark reservations as fulfilled.
- Create outbound inventory movement records.
- Update the order status to fulfilled.

The operation is designed to execute within a single database transaction, ensuring that a failure during fulfillment rolls back all related inventory and order updates.

## Multi-Tenant Data Isolation

Tenant isolation is a core design consideration throughout StockPilot.

The current implementation uses multiple layers of protection:

**Application-level isolation**

- Organization context is derived from the authenticated user.
- API requests do not trust client-provided organization IDs for authorization.
- Database queries are scoped to the authenticated organization.

**Database-level isolation**

- Composite foreign keys enforce same-organization relationships.
- Unique constraints enforce organization-scoped business identifiers.
- Check constraints protect important inventory invariants.

**PostgreSQL Row-Level Security (RLS)** is planned as an additional defense-in-depth layer.

RLS has intentionally been deferred until transaction-scoped tenant context and connection-pool handling are properly implemented.

## Engineering Principles

StockPilot is being developed with a focus on practical backend engineering:

- Transactional consistency.
- Concurrent inventory updates.
- Row-level locking with `SELECT ... FOR UPDATE`.
- PostgreSQL `SKIP LOCKED` for concurrent background processing.
- Tenant isolation.
- Role-based authorization.
- Database constraints as a second line of defense.
- Atomic updates across inventory balances and movement records.
- Separation of API, service, and database responsibilities.

## Local Development Setup

### Prerequisites

- Python 3.11+
- Docker and Docker Compose
- Git

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd StockPilot
```

### 2. Start infrastructure services

```bash
docker compose up -d
```

This starts the PostgreSQL and Redis development services.

### 3. Set up the Python environment

```bash
cd backend

python3 -m venv .venv

source .venv/bin/activate

pip install -e ".[dev]"
```

### 4. Configure environment variables

```bash
cp .env.example .env
```

Configure your local environment variables, including the database connection string.

Example:

```env
DATABASE_URL=postgresql+asyncpg://stockpilot:stockpilot@localhost:5432/stockpilot
```

Use the credentials and configuration defined in your Docker Compose setup.

### 5. Apply database migrations

```bash
alembic upgrade head
```

### 6. Run the application

```bash
uvicorn app.main:app --reload
```

### 7. Access API documentation

Once the application is running:

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

### 8. Run tests

```bash
pytest
```

## Project Roadmap

The project is being developed incrementally.

- [x] Database schema and migrations
- [x] FastAPI application foundation
- [x] Authentication and session management
- [x] Multi-tenant authorization
- [x] Product catalog API
- [x] Warehouse management API
- [x] Inventory adjustments and balance APIs
- [x] Inventory movement history
- [x] Stock reservation creation
- [x] Manual reservation release
- [x] Reservation expiration service implementation
- [x] Order fulfillment service implementation
- [ ] Complete and verify reservation expiration and fulfillment workflows
- [ ] Complete Order Management API
- [ ] Order cancellation and reservation release integration
- [ ] PostgreSQL Row-Level Security
- [ ] Automated background worker scheduling
- [ ] Inventory analytics and reporting
- [ ] AI-powered inventory analytics
- [ ] Production deployment and observability

## Future AI Integration

A major objective is to introduce AI-assisted inventory analytics.

Planned capabilities include:

- Natural-language inventory queries.
- Stock movement analysis.
- Low-stock and replenishment insights.
- Demand forecasting.
- AI-generated SQL for analytical queries.

AI-generated SQL will use a separate read-only database role and a tenant-safe execution path. Generated queries must not bypass organization-level data isolation.

## Design Notes

- Application authorization and database constraints are both required.
- Composite foreign keys prevent cross-organization references for key relationships.
- PostgreSQL RLS requires carefully designed transaction-scoped tenant context and connection-pool handling.
- Inventory balance changes and inventory ledger inserts must be committed in the same transaction.
- `inventory_movements` is an append-only audit ledger by application convention. Database permissions or triggers should enforce immutability before production.
- Background workers must safely handle concurrent processing and retries.
- AI-generated SQL must use a restricted, read-only database role.

---

**StockPilot is an ongoing backend engineering project focused on building a reliable, secure, and scalable multi-tenant inventory management platform.**
