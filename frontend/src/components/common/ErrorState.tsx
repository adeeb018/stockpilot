import { AlertTriangle, Lock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isPermissionDeniedError, parseApiError } from "@/utils/errors";
import { cn } from "@/utils/cn";

export interface ErrorStateProps {
  error: unknown;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  error,
  title = "Unable to load data",
  onRetry,
  className,
}: ErrorStateProps) {
  const parsed = parseApiError(error);
  const isForbidden = isPermissionDeniedError(error);

  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center",
        isForbidden
          ? "border-amber-200 bg-amber-50/70 text-amber-900"
          : "border-rose-200 bg-rose-50/70 text-rose-900",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {isForbidden ? (
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
        ) : (
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
        )}
        <div>
          <h3 className="text-sm font-semibold">
            {isForbidden ? "Permission required" : title}
          </h3>
          <p className="mt-0.5 text-xs opacity-90">{parsed.message}</p>
          {parsed.code && (
            <p className="mt-1 font-mono text-[11px] opacity-75">Code: {parsed.code}</p>
          )}
        </div>
      </div>
      {onRetry && !isForbidden && (
        <Button variant="outline" size="sm" onClick={onRetry} className="shrink-0 bg-white">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}

export function PermissionNotice({
  permission,
  feature,
}: {
  permission: string;
  feature: string;
}) {
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-950"
    >
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <div className="text-xs leading-relaxed">
        <p className="font-semibold">
          {feature} requires the <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">{permission}</code> permission
        </p>
        <p className="mt-0.5 text-amber-800">
          Your current account role does not include <code className="font-mono">{permission}</code>.
          Note that newly registered Owner accounts in StockPilot are seeded without{" "}
          <code className="font-mono">analytics.read</code> by default; the backend returns{" "}
          <code className="font-mono">403 PERMISSION_DENIED</code> until granted.
        </p>
      </div>
    </div>
  );
}

