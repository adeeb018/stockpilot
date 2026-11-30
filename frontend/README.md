# StockPilot Frontend

Production multi-tenant inventory management SaaS frontend for **StockPilot**, built with React, TypeScript, Vite, and Tailwind CSS, integrated with the existing FastAPI backend.

## Technology Stack

- **Framework & Build:** React 19, TypeScript (strict), Vite 6
- **Styling & UI:** Tailwind CSS v4, shadcn/ui-style primitives (`class-variance-authority`, `clsx`, `tailwind-merge`), Lucide React
- **Routing:** React Router v7
- **Server & Client State:** TanStack Query v5, Zustand v5
- **Networking:** Axios (with centralized bearer auth & serialized token refresh)
- **Forms & Validation:** React Hook Form, Zod (`@hookform/resolvers`)
- **Data Visualization:** Recharts

## Prerequisites

- Node.js 20+ (verified with Node v22.22.0 / npm 10.9.4)
- Running StockPilot FastAPI backend + PostgreSQL (see `../backend/README.md` and `../README.md`)

## Local Development Setup

### 1. Install dependencies

```bash
cd frontend
npm install
```

### 2. Configure environment (optional)

Copy `.env.example` if you need to customize the API URL or dev proxy target:

```bash
cp .env.example .env
```

Available variables:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `/api/v1` | Base URL used by Axios (`src/api/axios.ts`). Keep `/api/v1` in dev to use the Vite proxy. |
| `VITE_BACKEND_PROXY_TARGET` | `http://127.0.0.1:8000` | Upstream FastAPI server for Vite's `/api` dev proxy (`vite.config.ts`). |

### 3. Run backend and frontend

Start the FastAPI backend from `../backend`:

```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Start the Vite dev server from `frontend`:

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173`.

> **Port conflict note:** If port `8000` is already in use on your machine, run uvicorn on another port (for example `8001`) and set `VITE_BACKEND_PROXY_TARGET`:
>
> ```bash
> # Terminal 1
> cd backend && .venv/bin/uvicorn app.main:app --reload --port 8001
>
> # Terminal 2
> cd frontend && VITE_BACKEND_PROXY_TARGET=http://127.0.0.1:8001 npm run dev
> ```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server on port `5173` |
| `npm run build` | Run TypeScript typechecking (`tsc -b`) and build production bundle (`vite build`) |
| `npm run preview` | Preview the built production bundle locally |

## Project Structure

```text
frontend/
├── .env.example
├── index.html
├── package.json
├── vite.config.ts
└── src/
    ├── api/               # Axios instance, refresh interceptor, typed API modules
    ├── components/
    │   ├── charts/        # Recharts visualizations (warehouse & movement charts)
    │   ├── common/        # StatCard, StatusBadge, EmptyState, ErrorState, Pagination, ErrorBoundary
    │   ├── layout/        # DashboardLayout, Sidebar, TopNav, ProtectedRoute
    │   └── ui/            # Reusable UI primitives (Button, Input, Card, Badge, Dialog, Table, Toast)
    ├── features/          # Feature-specific forms & modals (products, warehouses, inventory, orders, reservations)
    ├── hooks/             # React Query keys & session bootstrap hook
    ├── pages/             # Route-level pages (auth, dashboard, products, warehouses, inventory, orders, reservations, analytics, settings)
    ├── routes/            # AppRouter configuration
    ├── store/             # Zustand stores (auth state & session reservation history)
    ├── types/             # TypeScript interfaces aligned with backend Pydantic schemas
    └── utils/             # Error normalization, currency/number/date formatting, className helpers
```

## Authentication & Security Notes

- **Tenant-scoped authentication:** The StockPilot backend requires `organization_id` (UUID) alongside `email` and `password` on `POST /api/v1/auth/login`. Newly registered organizations via `/register` return `organization_id`, which is saved locally as non-sensitive convenience metadata to pre-fill future sign-ins.
- **Token handling:** `access_token` is held strictly in memory via Zustand (`src/store/auth.store.ts`), while `refresh_token` is stored in `sessionStorage` (never `localStorage`) so page reloads can restore sessions via `/api/v1/auth/refresh` and `/api/v1/auth/me`.
- **Refresh token rotation:** `src/api/axios.ts` deduplicates concurrent `401` responses through a single shared `inFlightRefresh` promise so simultaneous requests never trigger backend refresh-token reuse detection.
- **Dev CORS handling:** Because `backend/app/main.py` does not currently configure `CORSMiddleware`, local development routes `/api/*` requests through Vite's same-origin proxy (`vite.config.ts`). For production deployments on separate origins, configure `CORSMiddleware` on the FastAPI app or reverse-proxy `/api/v1` on the same origin.

## Implemented Features & Known Backend Scope

- **Overview (`/`):** KPI metrics, warehouse stock chart, movement summary chart, low-stock table, and recent ledger movements.
- **Products (`/products`, `/products/:productId`):** Search, active/inactive filter, pagination, create/edit modals, status toggle with confirmation, stock across warehouses, and product movements.
- **Warehouses (`/warehouses`, `/warehouses/:warehouseId`):** Search, status filter, pagination, create/edit modals, status toggle with confirmation, and per-warehouse inventory summary.
- **Inventory & Movements (`/inventory`, `/movements`):** Filterable balance list (`Available = On Hand - Reserved`), atomic stock adjustments, inter-warehouse stock transfers with confirmation dialogs, and append-only ledger history.
- **Orders & Reservations (`/orders`, `/orders/:orderId`, `/reservations`):** Draft order creation, confirm/cancel/fulfill lifecycle with confirmation dialogs, stock reservation creation, and manual reservation release.
- **Analytics (`/analytics`):** Inventory valuation, configurable low-stock threshold report, warehouse comparison chart, movement summary chart, and per-product warehouse stock breakdown.
- **AI Assistant (`/assistant`):** Persistent multi-turn conversations (`GET/POST /api/v1/ai/conversations`, `GET/POST /api/v1/ai/conversations/{id}/messages`, `POST /api/v1/ai/conversations/{id}/chat`) with intent/status badges and structured low-stock tool result tables.
- **Team Members, Invitations & Roles (`/members`, `/invitations`, `/roles`, `/accept-invitation`):** List organization members (`GET /api/v1/organizations/members`), invite new users by email (`POST /api/v1/organizations/members/invitations`, `resend`, `revoke`, and public `/accept-invitation?token=...` onboarding via `POST /api/v1/organizations/invitations/accept`), create custom RBAC roles and edit role permissions (`GET/POST /api/v1/organizations/roles`, `GET /api/v1/organizations/permissions`, `PUT /api/v1/organizations/roles/{role_id}/permissions`), add existing StockPilot users by email and selected role (`POST /api/v1/organizations/members`), and activate/deactivate memberships (`PATCH /api/v1/organizations/members/{member_id}/status`).
- **Settings (`/settings`):** Active user profile, organization UUID, RBAC permission list, and `/api/v1/health/ready` status.

### Current Backend Limitations Reflected in UI

1. **Invitation & reservation listing:** The backend does not yet expose `GET /organizations/members/invitations` or `GET /inventory/reservations` list endpoints. Invitations sent and reservations created/released during the current browser session are tracked in `sessionStorage`, and any known invitation or reservation UUID can be managed directly.
2. **`analytics.read` permission:** Newly registered Owner accounts receive `analytics.read`, `member.manage`, and `role.manage` in `DEFAULT_ADMIN_PERMISSIONS`; for older or restricted roles without `analytics.read`, `/api/v1/inventory/analytics/*` returns `403 PERMISSION_DENIED` and Overview falls back to operational endpoints.
3. **Categories, Org Switching & Notifications:** No `/categories`, `/organizations` switch, or notifications endpoints exist in the backend yet. Product category association accepts an optional category UUID, switching organizations prompts re-authentication, and the top-bar notifications icon is explicitly marked as a placeholder.

## Future AI Integration

The centralized API layer (`src/api/`), TanStack Query cache keys (`src/hooks/queryKeys.ts`), and modular `DashboardLayout` navigation are structured to support future tenant-safe AI insights and natural-language analytics endpoints without refactoring existing pages. No mock AI functionality is included.

