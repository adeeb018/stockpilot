import axios from "axios";

export interface ParsedApiError {
  status?: number;
  code?: string;
  message: string;
  details?: Record<string, unknown>;
}

interface ValidationErrorItem {
  loc?: Array<string | number>;
  msg?: string;
  type?: string;
}

/**
 * Normalizes FastAPI HTTPException, Pydantic 422 validation errors,
 * and AppError payloads into a single structured shape.
 */
export function parseApiError(error: unknown, fallback = "An unexpected error occurred"): ParsedApiError {
  if (!axios.isAxiosError(error)) {
    if (error instanceof Error) {
      return { message: error.message || fallback };
    }
    return { message: fallback };
  }

  const status = error.response?.status;
  const data = error.response?.data as Record<string, unknown> | undefined;

  if (!error.response) {
    return {
      code: "NETWORK_ERROR",
      message: "Unable to reach the StockPilot API server. Verify the backend is running.",
    };
  }

  // AppError shape: { error: { code, message, details } }
  if (data && typeof data.error === "object" && data.error !== null) {
    const errObj = data.error as Record<string, unknown>;
    return {
      status,
      code: typeof errObj.code === "string" ? errObj.code : undefined,
      message: typeof errObj.message === "string" ? errObj.message : fallback,
      details:
        typeof errObj.details === "object" && errObj.details !== null
          ? (errObj.details as Record<string, unknown>)
          : undefined,
    };
  }

  // FastAPI HTTPException / Validation shape: { detail: ... }
  const detail = data?.detail;
  if (typeof detail === "string") {
    return { status, message: detail };
  }

  if (Array.isArray(detail)) {
    const messages = (detail as ValidationErrorItem[])
      .map((item) => {
        const loc = Array.isArray(item.loc)
          ? item.loc.filter((part) => part !== "body").join(".")
          : "";
        return loc ? `${loc}: ${item.msg ?? "Invalid value"}` : (item.msg ?? "Validation error");
      })
      .filter(Boolean);
    return {
      status,
      code: "VALIDATION_ERROR",
      message: messages.join(" • ") || "Request validation failed",
    };
  }

  if (typeof detail === "object" && detail !== null) {
    const obj = detail as Record<string, unknown>;
    return {
      status,
      code: typeof obj.code === "string" ? obj.code : undefined,
      message: typeof obj.message === "string" ? obj.message : fallback,
    };
  }

  return {
    status,
    message: error.message || fallback,
  };
}

export function isPermissionDeniedError(error: unknown): boolean {
  const parsed = parseApiError(error);
  return parsed.status === 403 || parsed.code === "PERMISSION_DENIED";
}

