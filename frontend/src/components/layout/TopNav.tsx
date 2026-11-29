import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  Menu,
  Search,
  Settings,
  User as UserIcon,
} from "lucide-react";
import { authApi } from "@/api/auth.api";
import { useAuthStore } from "@/store/auth.store";
import { toast } from "@/components/ui/toast";
import { shortId } from "@/utils/format";

interface TopNavProps {
  onOpenMobileNav: () => void;
}

export function TopNav({ onOpenMobileNav }: TopNavProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const savedOrganizations = useAuthStore((s) => s.savedOrganizations);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const [searchQuery, setSearchQuery] = useState("");
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [copiedOrgId, setCopiedOrgId] = useState(false);

  const orgRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (orgRef.current && !orgRef.current.contains(target)) setOrgMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(target)) setUserMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const currentOrgMeta = savedOrganizations.find(
    (org) => org.organizationId === user?.organization_id,
  );
  const orgDisplayName = currentOrgMeta?.name || "Organization";

  const handleCopyOrgId = async () => {
    if (!user?.organization_id) return;
    try {
      await navigator.clipboard.writeText(user.organization_id);
      setCopiedOrgId(true);
      setTimeout(() => setCopiedOrgId(false), 1800);
    } catch {
      toast.info("Organization ID", user.organization_id);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    navigate(`/products?search=${encodeURIComponent(trimmed)}`);
  };

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local session regardless if token already expired
    } finally {
      clearAuth();
      queryClient.clear();
      navigate("/login", { replace: true });
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Organization Context Badge & Popover */}
        <div ref={orgRef} className="relative">
          <button
            type="button"
            onClick={() => setOrgMenuOpen((prev) => !prev)}
            aria-expanded={orgMenuOpen}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
          >
            <Building2 className="h-3.5 w-3.5 text-indigo-600 shrink-0" aria-hidden="true" />
            <span className="max-w-[140px] truncate sm:max-w-[200px]">{orgDisplayName}</span>
            <span className="hidden font-mono text-[11px] text-slate-400 md:inline">
              ({shortId(user?.organization_id)})
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </button>

          {orgMenuOpen && (
            <div className="absolute left-0 mt-1.5 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg z-30">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Active Tenant Context
              </p>
              <div className="mt-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                <p className="text-xs font-semibold text-slate-900">{orgDisplayName}</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <code className="text-[11px] font-mono text-slate-600 break-all">
                    {user?.organization_id}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyOrgId()}
                    aria-label="Copy organization ID"
                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                  >
                    {copiedOrgId ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
                Tenant isolation is enforced server-side from your JWT &amp; PostgreSQL RLS.
                Switching organizations requires signing in with the target organization ID.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOrgMenuOpen(false);
                  void handleLogout();
                }}
                className="mt-2.5 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Sign in to another organization
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Global Product Search */}
        <search className="hidden md:block">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products or SKU…"
              aria-label="Search products by name or SKU"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="none"
              className="h-8 w-56 rounded-lg border border-slate-200 bg-slate-50/70 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-indigo-600 focus:bg-white focus:outline-none lg:w-64"
            />
          </form>
        </search>

        {/* Notifications Placeholder UI */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            aria-expanded={notifOpen}
            aria-label="Notifications (placeholder)"
            className="relative rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg z-30">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-900">Notifications</p>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                  Placeholder
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Real-time notifications are not connected yet because the backend does not
                currently expose a notifications endpoint.
              </p>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        <div ref={userRef} className="relative">
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            aria-expanded={userMenuOpen}
            className="flex items-center gap-2 rounded-lg border border-transparent px-2 py-1 text-left transition-colors hover:bg-slate-100"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
              {user?.full_name
                ? user.full_name
                    .split(" ")
                    .map((p) => p[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()
                : "SP"}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-medium text-slate-800 leading-tight max-w-[130px] truncate">
                {user?.full_name ?? "User"}
              </p>
              <p className="text-[11px] text-slate-500 leading-tight">{user?.role ?? "Member"}</p>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-30">
              <div className="border-b border-slate-100 px-3.5 py-2.5">
                <p className="text-xs font-semibold text-slate-900 truncate">{user?.full_name}</p>
                <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>
                <span className="mt-1 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                  Role: {user?.role}
                </span>
              </div>
              <div className="p-1">
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <UserIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Profile &amp; Permissions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate("/settings");
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <Settings className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    void handleLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

