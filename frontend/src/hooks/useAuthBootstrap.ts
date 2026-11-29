import { useEffect } from "react";
import { authApi } from "@/api/auth.api";
import { refreshAccessToken } from "@/api/axios";
import { useAuthStore } from "@/store/auth.store";

/**
 * Restores an active browser session on initial load using the sessionStorage
 * refresh token without ever storing access tokens in browser storage.
 */
export function useAuthBootstrap(): void {
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const accessToken = useAuthStore((state) => state.accessToken);
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const setBootstrapping = useAuthStore((state) => state.setBootstrapping);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      if (!refreshToken && !accessToken) {
        setBootstrapping(false);
        return;
      }

      if (accessToken && user) {
        setBootstrapping(false);
        return;
      }

      setBootstrapping(true);
      try {
        if (!accessToken) {
          const newAccess = await refreshAccessToken();
          if (!newAccess) {
            if (!cancelled) clearAuth();
            return;
          }
        }
        const profile = await authApi.me();
        if (!cancelled) {
          setUser(profile);
          setBootstrapping(false);
        }
      } catch {
        if (!cancelled) {
          clearAuth();
        }
      }
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [accessToken, clearAuth, refreshToken, setBootstrapping, setUser, user]);
}

