# StockPilot — Multi-Tenant Inventory Management Platform

StockPilot is a full-stack, multi-tenant inventory management SaaS platform built with **FastAPI, Python, PostgreSQL 17, SQLAlchemy 2.x (Async)** on the backend and **React, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand, and Recharts** on the frontend.

The project is engineered for strict tenant isolation (PostgreSQL Row-Level Security + composite foreign keys), transactional inventory consistency, role-based access control (RBAC), email-based team onboarding, and future AI-assisted inventory analytics.

---

## Repository Structure

```text
stockpilot/
├── backend/              # FastAPI async backend, Alembic migrations, services & pytest suite
├── frontend/             # React + TypeScript + Vite SaaS dashboard
├── docker-compose.yml    # PostgreSQL 17 and Redis local infrastructure
├── .gitignore
└── README.md
```

For component-specific setup details, see [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md).

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| **Backend** | Python 3.12+, FastAPI, SQLAlchemy 2.x (Async), Alembic, Pydantic v2 |
| **Database & Cache** | PostgreSQL 17 (with Row-Level Security), Redis 7 |
| **Authentication & Security** | JWT (short-lived access + rotating refresh tokens), Argon2 (`pwdlib`) |
| **Email Delivery** | Resend REST API (`httpx`) for team invitations |
| **Frontend** | React 19, TypeScript (strict), Vite 6, Tailwind CSS v4 |
| **Frontend State & Forms** | TanStack Query v5, Zustand v5, Axios, React Hook Form, Zod, Recharts, Lucide React |
| **Testing & Containers** | Pytest (`pytest-asyncio`), Docker, Docker Compose |

---

## Architecture

```text
React + TypeScript SPA (frontend/)
  |  Axios + Bearer JWT + Serialized Refresh Rotation
  v
FastAPI API Layer (backend/app/api/v1/)
  |  AuthContext + RBAC Permission Checks + Transaction-Scoped Tenant Context (RLS)
  v
Service Layer (backend/app/services/)
  |  Row-Level Locking (SELECT ... FOR UPDATE) & Atomic Ledger Writes
  v
SQLAlchemy Async ORM  --->  PostgreSQL 17 (RLS + Composite FKs + Check Constraints)
```

---

## Implemented Features

### 1. Multi-Tenant Foundation & PostgreSQL Row-Level Security (RLS)

- UUID primary keys across tenant-owned models (`organizations`, `organization_members`, `roles`, `auth_sessions`, `organization_invitations`, `categories`, `products`, `warehouses`, `warehouse_locations`, `inventory_balances`, `inventory_movements`, `stock_reservations`, `orders`, `order_items`).
- Composite foreign keys enforcing same-organization references and organization-scoped unique constraints (product SKU, warehouse code, order number, role name).
- PostgreSQL Row-Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`) with transaction-scoped `app.current_organization_id` managed via SQLAlchemy `after_begin` listeners (`backend/app/db/tenant_context.py`).

### 2. Authentication, Sessions, RBAC & Team Invitations

- **Authentication (`/api/v1/auth/*`):**
  - `POST /api/v1/auth/register` — Creates an organization, Owner role, default admin permissions, and initial owner user.
  - `POST /api/v1/auth/login` — Authenticates email/password within a specified `organization_id`.
  - `POST /api/v1/auth/refresh` — Rotates refresh tokens with `SELECT ... FOR UPDATE` session locking and reuse/replay detection.
  - `POST /api/v1/auth/logout` & `GET /api/v1/auth/me` — Revokes current session and returns active user/role/permission context.
- **Organization Members, Roles & Email Invitations (`/api/v1/organizations/*`):**
  - `GET/POST /api/v1/organizations/members`, `GET /members/{member_id}`, `PATCH /members/{member_id}/status` (`member.manage`).
  - `GET/POST /api/v1/organizations/roles`, `GET /roles/{role_id}`, `GET /permissions`, `PUT /roles/{role_id}/permissions` (`role.manage`).
  - `POST /api/v1/organizations/members/invitations`, `POST .../resend`, `POST .../revoke`, and public `POST /api/v1/organizations/invitations/accept` — Sends 24-hour Resend email links to `<frontend_base_url>/accept-invitation?token=...` with anti-escalation checks.

### 3. Product Catalog & Warehouse Management

- **Products (`/api/v1/products`):** Create, list (paginated with search and `is_active` filter), retrieve, and update products with organization-scoped SKU uniqueness.
- **Warehouses (`/api/v1/warehouses`):** Create, list (paginated with search and `is_active` filter), retrieve, and update warehouses with organization-scoped code uniqueness.

### 4. Inventory Management, Transfers & Audit Ledger

- `POST /api/v1/inventory/adjustments` — Atomic balance initialization (`INSERT ... ON CONFLICT DO NOTHING`), negative-available-stock guard, and append-only `inventory_movements` ledger entry.
- `POST /api/v1/inventory/transfers` — Deterministic lock-ordered inter-warehouse stock transfers writing paired `TRANSFER_OUT` and `TRANSFER_IN` movements.
- `GET /api/v1/inventory/balances` & `GET /api/v1/inventory/movements` — Filterable by warehouse and product.

### 5. Orders & Stock Reservations

- **Orders (`/api/v1/orders`):** Create `DRAFT` orders, list/search/filter orders, inspect order line items, `confirm` (`DRAFT` → `CONFIRMED`), `cancel` (atomically releases active reservations), and `fulfill` (verifies non-expired active reservations cover 100% of items, deducts on-hand & reserved balances, writes `FULFILLMENT` movements).
- **Reservations (`/api/v1/inventory/reservations`):** Create 30-minute expiring reservations for confirmed orders and manually release active reservations (`POST /reservations/{id}/release`); expiration service (`reservation_expiration_service.py`) handles expired reservations.

### 6. Inventory Analytics

- `GET /api/v1/inventory/analytics/valuation` — Total products, warehouses, on-hand/reserved/available quantities, and on-hand/available monetary valuation.
- `GET /api/v1/inventory/analytics/low-stock` — Active balances where available quantity is at or below configurable threshold.
- `GET /api/v1/inventory/analytics/warehouses` — Per-warehouse SKU and stock totals.
- `GET /api/v1/inventory/analytics/movements` — Movement counts, inbound/outbound quantities, and net delta grouped by `movement_type`.
- `GET /api/v1/inventory/analytics/products/{product_id}/stock` — Single-product stock distribution across warehouses.

### 7. AI Inventory Assistant (`/api/v1/ai/*`)

- `POST/GET /api/v1/ai/conversations` & `GET /api/v1/ai/conversations/{conversation_id}` — Organization- and user-scoped conversation management.
- `GET/POST /api/v1/ai/conversations/{conversation_id}/messages` — Persistent conversation message history.
- `POST /api/v1/ai/conversations/{conversation_id}/chat` — Runs `AIOrchestrator` (conversation memory, query rewriting, intent classification, entity extraction, allowlisted tool execution such as `LowStockTool`, and response generation).

### 8. SaaS Frontend (`frontend/`)

- Responsive Linear/Stripe/Vercel-inspired dashboard with collapsible sidebar and mobile navigation drawer.
- Strict in-memory access token + `sessionStorage` refresh token + single-flight refresh deduplication in `frontend/src/api/axios.ts`.
- Complete UI for Overview, Products, Warehouses, Inventory & Transfers, Stock Movements, Orders, Reservations, Analytics (Recharts), AI Assistant (`/assistant`), Team Members, Email Invitations, Custom Roles & Permissions, Public `/accept-invitation` onboarding, and Settings.

---

## Local Development Setup

### Prerequisites

- Python 3.12+
- Node.js 20+ (with npm)
- Docker and Docker Compose

### 1. Start PostgreSQL & Redis

```bash
docker compose up -d
```

PostgreSQL listens on port `5435` (`stockpilot`/`stockpilot`) and Redis on port `6379`.

### 2. Set up and run the Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

cp .env.example .env
# Set JWT_SECRET_KEY, DATABASE_URL, and optionally RESEND_API_KEY / FRONTEND_BASE_URL

alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

> **Note:** If port `8000` is occupied locally, run uvicorn on `--port 8001` and pass `VITE_BACKEND_PROXY_TARGET=http://127.0.0.1:8001` when starting the frontend.

- Swagger UI: `http://localhost:8000/docs`
- OpenAPI JSON: `http://localhost:8000/openapi.json`

Run backend tests:

```bash
cd backend
pytest
```

### 3. Set up and run the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` requests to the FastAPI backend (see `frontend/vite.config.ts` and `frontend/.env.example`).

Build production bundle & typecheck:

```bash
cd frontend
npm run build
```

---

## Project Roadmap

- [x] Database schema, composite constraints, and Alembic migrations
- [x] PostgreSQL Row-Level Security (RLS) with transaction-scoped tenant context
- [x] JWT authentication, session tracking, and refresh token rotation with reuse detection
- [x] Role-Based Access Control (RBAC), custom roles, member management, and Resend email invitations
- [x] Product catalog and warehouse management APIs
- [x] Atomic inventory adjustments, inter-warehouse transfers, and append-only movement ledger
- [x] Stock reservations, expiration service, order lifecycle (draft, confirm, cancel, fulfill)
- [x] Inventory analytics and reporting APIs
- [x] AI-powered inventory assistant conversations & low-stock tool integration (`/api/v1/ai/*`)
- [x] Production SaaS frontend (`frontend/`)
- [ ] Additional AI read-only tools (stock level, movement summary, valuation, warehouse summary, order status)
- [ ] `GET` listing endpoints for invitations, reservations, and product categories
- [ ] Automated background worker scheduling (e.g., periodic reservation expiration)
- [ ] Production deployment, CORS configuration, and observability
