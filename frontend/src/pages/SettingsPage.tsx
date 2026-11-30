import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, CheckCircle2, Copy, Shield, Sparkles, Server, Users } from "lucide-react";
import { authApi } from "@/api/auth.api";
import { queryKeys } from "@/hooks/queryKeys";
import { useAuthStore } from "@/store/auth.store";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const savedOrganizations = useAuthStore((s) => s.savedOrganizations);

  const healthQuery = useQuery({
    queryKey: queryKeys.auth.health,
    queryFn: authApi.healthReady,
    retry: 1,
  });

  const orgMeta = savedOrganizations.find(
    (item) => item.organizationId === user?.organization_id,
  );

  const hasAnalyticsPermission = Boolean(user?.permissions.includes("analytics.read"));

  const handleCopyOrgId = async () => {
    if (!user?.organization_id) return;
    try {
      await navigator.clipboard.writeText(user.organization_id);
      toast.success("Copied", "Organization ID copied to clipboard");
    } catch {
      toast.info("Organization ID", user.organization_id);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings & Access"
        description="Authenticated user profile, tenant context, and role permissions resolved from /api/v1/auth/me."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* User & Tenant Profile */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Account &amp; Tenant Context
            </CardTitle>
            <CardDescription>
              Authoritative identity and organization scope enforced by PostgreSQL RLS.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Full Name</p>
                <p className="mt-0.5 font-medium text-slate-900">{user?.full_name}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Email</p>
                <p className="mt-0.5 font-medium text-slate-900">{user?.email}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Role</p>
                <div className="mt-1">
                  <Badge variant="indigo">{user?.role}</Badge>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Organization Name</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {orgMeta?.name ?? "Not cached locally"}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">Organization UUID</span>
                <Button variant="ghost" size="sm" onClick={() => void handleCopyOrgId()}>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </Button>
              </div>
              <code className="mt-1 block font-mono text-xs text-slate-800 break-all">
                {user?.organization_id}
              </code>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs font-medium text-slate-600">User UUID</span>
              <code className="mt-1 block font-mono text-xs text-slate-800 break-all">
                {user?.id}
              </code>
            </div>
          </CardContent>
        </Card>

        {/* Backend Health & Architecture Extensibility */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                Backend Connectivity
              </CardTitle>
              <CardDescription>
                Live readiness status from <code className="font-mono">/api/v1/health/ready</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2
                  className={`h-5 w-5 ${
                    healthQuery.data?.status === "ready" ? "text-emerald-600" : "text-slate-400"
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-medium text-slate-900">
                    {healthQuery.isLoading
                      ? "Checking API readiness…"
                      : healthQuery.isError
                        ? "Backend unreachable"
                        : `API ${healthQuery.data?.status ?? "unknown"}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    Database: {healthQuery.data?.database ?? "unknown"}
                  </p>
                </div>
              </div>
              <Badge variant={healthQuery.data?.status === "ready" ? "success" : "warning"}>
                {healthQuery.data?.status ?? "pending"}
              </Badge>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                AI Inventory Assistant
              </CardTitle>
              <CardDescription>
                Natural-language inventory querying powered by <code className="font-mono">/api/v1/ai/*</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-slate-600">
                Read-only conversational assistant with intent classification, query rewriting,
                and tenant-scoped low-stock analytics tools (requires{" "}
                <code className="font-mono">analytics.read</code>).
              </p>
              <Link
                to="/assistant"
                className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open AI Assistant →
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* RBAC Permissions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            Role Permissions ({user?.permissions.length ?? 0})
          </CardTitle>
          <CardDescription>
            Permission codes active on your current authenticated session.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!hasAnalyticsPermission && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              <strong>Note on analytics endpoints:</strong> Your role does not currently include{" "}
              <code className="font-mono">analytics.read</code>. Analytics endpoints under{" "}
              <code className="font-mono">/inventory/analytics/*</code> will return{" "}
              <code className="font-mono">403 PERMISSION_DENIED</code> until granted.
            </div>
          )}
          {(user?.permissions.includes("member.manage") ||
            user?.permissions.includes("role.manage")) && (
            <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5 text-xs text-slate-700">
                <Users className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                <span>
                  Manage organization members and custom RBAC roles.
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {user?.permissions.includes("member.manage") && (
                  <>
                    <Link
                      to="/members"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Team members →
                    </Link>
                    <Link
                      to="/invitations"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Invitations →
                    </Link>
                  </>
                )}
                {user?.permissions.includes("role.manage") && (
                  <Link
                    to="/roles"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Roles &amp; permissions →
                  </Link>
                )}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {user?.permissions.map((perm) => (
              <Badge key={perm} variant="default" className="font-mono text-[11px]">
                {perm}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

