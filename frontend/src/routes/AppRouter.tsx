import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { AcceptInvitationPage } from "@/pages/auth/AcceptInvitationPage";
import { OverviewPage } from "@/pages/dashboard/OverviewPage";
import { ProductsPage } from "@/pages/products/ProductsPage";
import { ProductDetailPage } from "@/pages/products/ProductDetailPage";
import { WarehousesPage } from "@/pages/warehouses/WarehousesPage";
import { WarehouseDetailPage } from "@/pages/warehouses/WarehouseDetailPage";
import { InventoryPage } from "@/pages/inventory/InventoryPage";
import { MovementsPage } from "@/pages/inventory/MovementsPage";
import { OrdersPage } from "@/pages/orders/OrdersPage";
import { OrderDetailPage } from "@/pages/orders/OrderDetailPage";
import { ReservationsPage } from "@/pages/reservations/ReservationsPage";
import { AnalyticsPage } from "@/pages/analytics/AnalyticsPage";
import { AIAssistantPage } from "@/pages/ai/AIAssistantPage";
import { MembersPage } from "@/pages/members/MembersPage";
import { InvitationsPage } from "@/pages/members/InvitationsPage";
import { RolesPage } from "@/pages/members/RolesPage";
import { SettingsPage } from "@/pages/SettingsPage";

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-widest text-indigo-600">
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold text-slate-900">Page not found</h1>
      <p className="mt-1 text-sm text-slate-500">
        The requested route does not exist in StockPilot.
      </p>
      <Link
        to="/"
        className="mt-5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
      >
        Back to Overview
      </Link>
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/accept-invitation" element={<AcceptInvitationPage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/products/:productId" element={<ProductDetailPage />} />
            <Route path="/warehouses" element={<WarehousesPage />} />
            <Route path="/warehouses/:warehouseId" element={<WarehouseDetailPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/movements" element={<MovementsPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:orderId" element={<OrderDetailPage />} />
            <Route path="/reservations" element={<ReservationsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/assistant" element={<AIAssistantPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/invitations" element={<InvitationsPage />} />
            <Route path="/roles" element={<RolesPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

