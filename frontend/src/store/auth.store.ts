import { create } from "zustand";
import type { TokenResponse, UserResponse } from "@/types/api";

const REFRESH_TOKEN_SESSION_KEY = "stockpilot.refresh_token";
const SAVED_ORGS_STORAGE_KEY = "stockpilot.saved_organizations";

export interface SavedOrganization {
  organizationId: string;
  name?: string;
  slug?: string;
  email?: string;
}

function readSessionRefreshToken(): string | null {
  try {
    return window.sessionStorage.getItem(REFRESH_TOKEN_SESSION_KEY);
  } catch {
    return null;
  }
}

function writeSessionRefreshToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(REFRESH_TOKEN_SESSION_KEY, token);
    } else {
      window.sessionStorage.removeItem(REFRESH_TOKEN_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function readSavedOrganizations(): SavedOrganization[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ORGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedOrganizations(orgs: SavedOrganization[]): void {
  try {
    window.localStorage.setItem(SAVED_ORGS_STORAGE_KEY, JSON.stringify(orgs));
  } catch {
    // Ignore storage errors
  }
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserResponse | null;
  isBootstrapping: boolean;
  savedOrganizations: SavedOrganization[];

  setTokens: (tokens: TokenResponse) => void;
  setUser: (user: UserResponse | null) => void;
  setBootstrapping: (value: boolean) => void;
  rememberOrganization: (org: SavedOrganization) => void;
  clearAuth: () => void;
  hasPermission: (permission: string) => boolean;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  refreshToken: readSessionRefreshToken(),
  user: null,
  isBootstrapping: Boolean(readSessionRefreshToken()),
  savedOrganizations: readSavedOrganizations(),

  setTokens: (tokens) => {
    writeSessionRefreshToken(tokens.refresh_token);
    set({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
    });
  },

  setUser: (user) => set({ user }),

  setBootstrapping: (value) => set({ isBootstrapping: value }),

  rememberOrganization: (org) => {
    const existing = get().savedOrganizations.filter(
      (item) => item.organizationId !== org.organizationId,
    );
    const merged: SavedOrganization = {
      ...get().savedOrganizations.find((item) => item.organizationId === org.organizationId),
      ...org,
    };
    const next = [merged, ...existing].slice(0, 10);
    writeSavedOrganizations(next);
    set({ savedOrganizations: next });
  },

  clearAuth: () => {
    writeSessionRefreshToken(null);
    set({
      accessToken: null,
      refreshToken: null,
      user: null,
      isBootstrapping: false,
    });
  },

  hasPermission: (permission) => {
    const user = get().user;
    if (!user) return false;
    return user.permissions.includes(permission);
  },
}));

